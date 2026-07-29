// backend/routes/products.js
const express = require('express');
const router = express.Router();
const { query, getPool } = require('../db');
const { authenticate, requireRole } = require('../authMiddleware');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const storage = multer.diskStorage({
    destination: 'uploads/',
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, unique);
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.use(authenticate);

// GET /api/products?page=&limit=&search=
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const search = req.query.search || '';
        const offset = (page - 1) * limit;

        let whereClause = '';
        let whereClauseForCount = '';
        const params = [];
        let paramIndex = 1;

        if (search) {
            whereClause = ` WHERE p.name LIKE $${paramIndex} OR p.sku LIKE $${paramIndex + 1} OR p.category LIKE $${paramIndex + 2}`;
            whereClauseForCount = ` WHERE name LIKE $${paramIndex} OR sku LIKE $${paramIndex + 1} OR category LIKE $${paramIndex + 2}`;
            params.push(`%${search}%`, `%${search}%`, `%${search}%`);
            paramIndex += 3;
        }

        const totalRow = await query(`SELECT COUNT(*) as total FROM products ${whereClauseForCount}`, params);
        const total = parseInt(totalRow.rows[0].total);

        const dataParams = [...params, limit, offset];
        const productsResult = await query(
            `SELECT p.*, s.supplier_code, l.name as location_name, t.name as template_name,
                    sz.name as size_name, c.name as color_name
            FROM products p
            LEFT JOIN suppliers s ON p.supplier_id = s.id
            LEFT JOIN locations l ON p.location_id = l.id
            LEFT JOIN product_templates t ON p.template_id = t.id
            LEFT JOIN sizes sz ON p.size_id = sz.id
            LEFT JOIN colors c ON p.color_id = c.id
            ${whereClause}
            ORDER BY p.id DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            dataParams
        );
        const products = productsResult.rows.map(p => ({
            ...p,
            reorderLevel: p.reorderlevel
        }));
        res.json({
            products,
            total,
            page,
            pages: Math.ceil(total / limit)
        });
    } catch (err) {
        console.error('❌ Error creating product:', err);
        if (err.code === '23505') {
            return res.status(400).json({ error: 'SKU already exists. Please use a unique SKU.' });
        }
        res.status(500).json({ error: 'Failed to create product: ' + err.message });
    }
});

// POST /api/products
router.post('/', requireRole('administrator'), upload.any(), async (req, res) => {
    try {
        const {
            sku, category, quantity, price,
            supplier_id, description, expiry_date, active,
            size_id, color_id, template_id, has_expiry
        } = req.body;

        if (!sku || !template_id) {
            return res.status(400).json({ error: 'SKU and Template are required' });
        }

        // جلب اسم القالب
        const templateResult = await query('SELECT name FROM product_templates WHERE id = $1', [template_id]);
        if (templateResult.rows.length === 0) {
            return res.status(400).json({ error: 'Invalid template' });
        }
        const productName = templateResult.rows[0].name;

        const qty = parseInt(quantity) || 0;
        const unitPrice = parseFloat(price) || 0;
        const totalCost = unitPrice * qty;
        const purchasePrice = parseFloat(req.body.purchase_price) || 0;

        const supplierId = (supplier_id && supplier_id !== '') ? parseInt(supplier_id) : null;
        const locationId = (req.body.location_id && req.body.location_id !== '') ? parseInt(req.body.location_id) : null;
        const sizeId = (size_id && size_id !== '') ? parseInt(size_id) : null;
        const colorId = (color_id && color_id !== '') ? parseInt(color_id) : null;
        const templateId = parseInt(template_id);

        const reorderLevelValue = Number(req.body.reorderLevel);
        const finalReorderLevel = isNaN(reorderLevelValue) ? 5 : Math.round(reorderLevelValue);
        const hasExpiry = parseInt(req.body.has_expiry) || 0;
        const imageFile = req.files && req.files.length > 0 ? req.files[0] : null;
        const image = imageFile ? imageFile.filename : null;
        const finalExpiryDate = hasExpiry ? (req.body.expiry_date || null) : null;
        const receivedDate = req.body.received_date || null;
        const isActive = (req.body.active !== undefined && req.body.active !== '') ? parseInt(req.body.active) : 1;

        const result = await query(
            `INSERT INTO products 
                (name, sku, category, quantity, reorderLevel, price, purchase_price,
                 supplier_id, location_id, size_id, color_id, template_id,
                 description, image, expiry_date, received_date, active, total_cost)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
             RETURNING id`,
            [
                productName,
                sku,
                category || '',
                qty,
                finalReorderLevel,
                unitPrice,
                purchasePrice,
                supplierId,
                locationId,
                sizeId,
                colorId,
                templateId,
                description || '',
                image,
                finalExpiryDate,
                receivedDate,
                isActive,
                totalCost
            ]
        );

        const newId = result.rows[0].id;

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `New product: ${productName}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.status(201).json({ id: newId, product_code: sku });
    } catch (err) {
        console.error('❌ Error creating product:', err);
        res.status(500).json({ error: 'Failed to create product: ' + err.message });
    }
});

// PATCH /api/products/:id/stock
router.patch('/:id/stock', requireRole('administrator', 'clerk'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const { quantity } = req.body;
        const productId = req.params.id;

        const productResult = await client.query('SELECT name, quantity FROM products WHERE id = $1', [productId]);
        const product = productResult.rows[0];
        if (!product) return res.status(404).json({ error: 'Product not found' });

        const oldQuantity = product.quantity;
        const newQuantity = parseInt(quantity);
        if (isNaN(newQuantity)) return res.status(400).json({ error: 'Invalid quantity' });

        await client.query('BEGIN');
        await client.query('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `Product stock updated: ${product.name}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        const diff = newQuantity - oldQuantity;
        if (diff !== 0) {
            await client.query(
                `INSERT INTO stock_movements (product_id, type, quantity_change, reason, user_id, user_name) 
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [productId, 'adjustment', diff, 'Manual stock update', req.user.id, req.user.name]
            );
        }

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error updating stock:', err);
        res.status(500).json({ error: 'Failed to update stock' });
    } finally {
        client.release();
    }
});

// DELETE /api/products/:id
router.delete('/:id', requireRole('administrator'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const productId = req.params.id;

        const productResult = await client.query('SELECT name FROM products WHERE id = $1', [productId]);
        const product = productResult.rows[0];
        if (!product) return res.status(404).json({ error: 'Product not found' });

        await client.query('BEGIN');

        // حذف المبيعات المرتبطة
        await client.query('DELETE FROM sales WHERE productId = $1', [productId]);

        // حذف حركات المخزون المرتبطة
        await client.query('DELETE FROM stock_movements WHERE product_id = $1', [productId]);

        // حذف المنتج
        await client.query('DELETE FROM products WHERE id = $1', [productId]);

        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `Product deleted: ${product.name}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error deleting product:', err);
        res.status(500).json({ error: 'Failed to delete product' });
    } finally {
        client.release();
    }
});

// PUT /api/products/:id
router.put('/:id', requireRole('administrator'), upload.single('image'), async (req, res) => {
    try {
        const productId = req.params.id;
        const productResult = await query('SELECT * FROM products WHERE id = $1', [productId]);
        const product = productResult.rows[0];
        if (!product) return res.status(404).json({ error: 'Product not found' });

        const {
            sku, category, quantity, reorderLevel, price, purchase_price,
            supplier_id, description, location_id, expiry_date, received_date, active,
            size_id, color_id, template_id, has_expiry
        } = req.body;

        // جلب اسم القالب إذا تم تغييره
        let productName = product.name;
        if (template_id && template_id !== product.template_id) {
            const templateResult = await query('SELECT name FROM product_templates WHERE id = $1', [template_id]);
            if (templateResult.rows.length > 0) {
                productName = templateResult.rows[0].name;
            }
        }

        const newQty = parseInt(quantity) || 0;
        const unitCost = parseFloat(req.body.unit_cost) || product.price;
        const newTotalCost = newQty * unitCost;

        const supplierId = (supplier_id && supplier_id !== '') ? parseInt(supplier_id) : null;
        const locationId = (location_id && location_id !== '') ? parseInt(location_id) : null;
        const sizeId = (size_id && size_id !== '') ? parseInt(size_id) : null;
        const colorId = (color_id && color_id !== '') ? parseInt(color_id) : null;
        const templateId = (template_id && template_id !== '') ? parseInt(template_id) : null;

        const reorderLevelValue = parseInt(req.body.reorderLevel);
        const finalReorderLevel = isNaN(reorderLevelValue) ? product.reorderLevel : reorderLevelValue;

        const image = req.file ? req.file.filename : (product.image || null);
        const finalHasExpiry = (has_expiry !== undefined) ? parseInt(has_expiry) : product.has_expiry;

        await query(
            `UPDATE products SET
                name = $1, sku = $2, category = $3, quantity = $4, reorderLevel = $5, price = $6,
                purchase_price = $7, supplier_id = $8, description = $9, location_id = $10,
                expiry_date = $11, received_date = $12, active = $13, total_cost = $14,
                image = $15, size_id = $16, color_id = $17, template_id = $18, has_expiry = $19
             WHERE id = $20`,
            [
                productName,
                sku || product.sku,
                category || product.category,
                newQty,
                finalReorderLevel,
                price || product.price,
                purchase_price || 0,
                supplierId !== undefined ? supplierId : product.supplier_id,
                description || product.description,
                locationId !== undefined ? locationId : product.location_id,
                (finalHasExpiry ? expiry_date : null) || null,
                received_date || product.received_date,
                active !== undefined ? parseInt(active) : product.active,
                newTotalCost,
                image,
                sizeId !== undefined ? sizeId : product.size_id,
                colorId !== undefined ? colorId : product.color_id,
                templateId !== undefined ? templateId : product.template_id,
                finalHasExpiry,
                productId
            ]
        );

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `Product updated: ${productName}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.json({ success: true });
    } catch (err) {
        console.error('Error updating product:', err);
        res.status(500).json({ error: 'Failed to update product' });
    }
});


// POST /api/products/import – استيراد المنتجات من CSV
router.post('/import', requireRole('administrator'), upload.single('file'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const file = req.file;
        if (!file) return res.status(400).json({ error: 'No CSV file provided' });

        const content = fs.readFileSync(file.path, 'utf-8');
        const lines = content.split('\n').filter(line => line.trim() !== '');
        if (lines.length < 2) {
            fs.unlinkSync(file.path);
            return res.status(400).json({ error: 'Empty or invalid CSV' });
        }

        // قراءة الهيدر
        const header = lines[0].toLowerCase().split(',').map(h => h.trim().replace(/"/g, ''));
        const nameIdx = header.indexOf('name');
        const skuIdx = header.indexOf('sku');
        if (nameIdx === -1 || skuIdx === -1) {
            fs.unlinkSync(file.path);
            return res.status(400).json({ error: 'CSV must contain Name and SKU columns' });
        }
        const categoryIdx = header.indexOf('category');
        const priceIdx = header.indexOf('price');
        const qtyIdx = header.indexOf('quantity');

        let imported = 0;

        await client.query('BEGIN');

        for (let i = 1; i < lines.length; i++) {
            // تحليل الصف يدوياً لتفادي مشاكل الأعمدة الفارغة
            const cols = [];
            let current = '';
            let inQuotes = false;
            for (const char of lines[i]) {
                if (char === '"') {
                    inQuotes = !inQuotes;
                    current += char;
                } else if (char === ',' && !inQuotes) {
                    cols.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
            cols.push(current.trim());

            const cleanCols = cols.map(c => c.replace(/^"|"$/g, '').trim());
            const name = cleanCols[nameIdx] || '';
            const sku = cleanCols[skuIdx] || '';
            if (!name || !sku) continue;

            // التحقق من عدم وجود SKU مكرر
            const existing = await client.query('SELECT id FROM products WHERE sku = $1', [sku]);
            if (existing.rows.length > 0) continue;

            const category = categoryIdx !== -1 ? cleanCols[categoryIdx] || '' : '';
            const price = priceIdx !== -1 ? parseFloat(cleanCols[priceIdx]) || 0 : 0;
            const qty = qtyIdx !== -1 ? parseInt(cleanCols[qtyIdx]) || 0 : 0;
            const totalCost = price * qty;

            await client.query(
                `INSERT INTO products (name, sku, category, price, quantity, total_cost) 
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [name, sku, category, price, qty, totalCost]
            );
            imported++;
        }

        await client.query('COMMIT');

        // حذف الملف بعد الاستيراد
        fs.unlinkSync(file.path);
        res.json({ message: `Imported ${imported} products successfully` });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error importing products:', err);
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: 'Failed to import products: ' + err.message });
    } finally {
        client.release();
    }
});

// GET /api/products/sizes
router.get('/sizes', async (req, res) => {
    const result = await query('SELECT id, name FROM sizes ORDER BY name');
    res.json({ data: result.rows });
});
// POST /api/products/sizes
router.post('/sizes', requireRole('administrator'), async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name is required' });
        const result = await query('INSERT INTO sizes (name) VALUES ($1) RETURNING id', [name]);
        res.status(201).json({ id: result.rows[0].id });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Size already exists' });
        res.status(500).json({ error: 'Failed to create size' });
    }
});
// DELETE /api/products/sizes/:id
router.delete('/sizes/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { id } = req.params;
        const check = await query('SELECT id FROM products WHERE size_id = $1 LIMIT 1', [id]);
        if (check.rows.length > 0) {
            return res.status(400).json({ error: 'Cannot delete size used by existing products' });
        }
        await query('DELETE FROM sizes WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting size:', err);
        res.status(500).json({ error: 'Failed to delete size' });
    }
});

// GET /api/products/colors
router.get('/colors', async (req, res) => {
    const result = await query('SELECT id, name FROM colors ORDER BY name');
    res.json({ data: result.rows });
});
// POST /api/products/colors
router.post('/colors', requireRole('administrator'), async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name is required' });
        const result = await query('INSERT INTO colors (name) VALUES ($1) RETURNING id', [name]);
        res.status(201).json({ id: result.rows[0].id });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Color already exists' });
        res.status(500).json({ error: 'Failed to create color' });
    }
});
// DELETE /api/products/colors/:id
router.delete('/colors/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { id } = req.params;
        const check = await query('SELECT id FROM products WHERE color_id = $1 LIMIT 1', [id]);
        if (check.rows.length > 0) {
            return res.status(400).json({ error: 'Cannot delete color used by existing products' });
        }
        await query('DELETE FROM colors WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting color:', err);
        res.status(500).json({ error: 'Failed to delete color' });
    }
});

// GET /api/product-templates
router.get('/product-templates', async (req, res) => {
    const result = await query('SELECT id, name FROM product_templates ORDER BY name');
    res.json({ data: result.rows });
});
// POST /api/product-templates
router.post('/product-templates', requireRole('administrator'), async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name is required' });
        const result = await query('INSERT INTO product_templates (name) VALUES ($1) RETURNING id', [name]);
        res.status(201).json({ id: result.rows[0].id });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Template already exists' });
        res.status(500).json({ error: 'Failed to create template' });
    }
});
// DELETE /api/products/product-templates/:id
router.delete('/product-templates/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { id } = req.params;
        // التحقق من وجود المنتجات المرتبطة بهذا القالب
        const check = await query('SELECT id FROM products WHERE template_id = $1 LIMIT 1', [id]);
        if (check.rows.length > 0) {
            return res.status(400).json({ error: 'Cannot delete template used by existing products' });
        }
        await query('DELETE FROM product_templates WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting template:', err);
        res.status(500).json({ error: 'Failed to delete template' });
    }
});

// GET /api/locations
router.get('/locations', async (req, res) => {
    const result = await query('SELECT id, name FROM locations ORDER BY name');
    res.json({ data: result.rows });
});
// POST /api/locations
router.post('/locations', requireRole('administrator'), async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name is required' });
        const result = await query('INSERT INTO locations (name) VALUES ($1) RETURNING id', [name]);
        res.status(201).json({ id: result.rows[0].id });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Location already exists' });
        res.status(500).json({ error: 'Failed to create location' });
    }
});
// DELETE /api/products/locations/:id
router.delete('/locations/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { id } = req.params;
        const check = await query('SELECT id FROM products WHERE location_id = $1 LIMIT 1', [id]);
        if (check.rows.length > 0) {
            return res.status(400).json({ error: 'Cannot delete location used by existing products' });
        }
        await query('DELETE FROM locations WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting location:', err);
        res.status(500).json({ error: 'Failed to delete location' });
    }
});

module.exports = router;