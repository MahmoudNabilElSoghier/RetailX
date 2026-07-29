// backend/routes/sales.js
const express = require('express');
const { query, getPool } = require('../db');
const { authenticate, requireRole } = require('../authMiddleware');

const router = express.Router();
router.use(authenticate);

// GET /api/sales?page=1&limit=15&customer_id=
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;
        const customer_id = req.query.customer_id;

        let where = '';
        const params = [];
        let paramIndex = 1;
        if (customer_id) {
            where = `WHERE customer_id = $${paramIndex}`;
            params.push(customer_id);
            paramIndex++;
        }

        // جلب العدد الإجمالي
        const totalRow = await query(`SELECT COUNT(*) as total FROM sales ${where}`, params);
        const total = parseInt(totalRow.rows[0].total);

        // جلب البيانات مع الترحيل
        const dataParams = [...params, limit, offset];
        const salesResult = await query(
            `SELECT * FROM sales ${where} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            dataParams
        );
        const sales = salesResult.rows;

        res.json({ sales, total, page, pages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('Error fetching sales:', err);
        res.status(500).json({ error: 'Failed to fetch sales' });
    }
});

// POST /api/sales – بيع منتج واحد
router.post('/', requireRole('administrator', 'cashier', 'sales'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const { customer, productId, quantity, cashier } = req.body;
        if (!productId || !quantity) return res.status(400).json({ error: 'Product and quantity required' });

        // جلب المنتج
        const productResult = await client.query('SELECT * FROM products WHERE id = $1', [productId]);
        const product = productResult.rows[0];
        if (!product) return res.status(404).json({ error: 'Product not found' });
        if (product.quantity < quantity) {
            return res.status(400).json({ error: `Insufficient stock. Only ${product.quantity} available.` });
        }

        const total = product.price * quantity;
        const id = 'TXN-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);
        const date = new Date().toLocaleString();

        // بدء المعاملة
        await client.query('BEGIN');

        // تحديث المخزون
        await client.query('UPDATE products SET quantity = quantity - $1 WHERE id = $2', [quantity, productId]);

        // إدراج البيع
        await client.query(
            `INSERT INTO sales (id, date, customer, items, total, status, cashier, productId) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [id, date, customer || 'Walk-in Customer', quantity, total, 'Completed', cashier, productId]
        );

        // تسجيل نشاط
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['sale', `New sale: ${quantity}x ${product.name} for ${total}`, date, req.user.id, req.user.name]
        );

        // تسجيل حركة المخزون
        await client.query(
            `INSERT INTO stock_movements (product_id, type, quantity_change, reason, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [productId, 'sale', -quantity, `Sale: ${id}`, req.user.id, req.user.name]
        );

        // تحديث إجمالي مشتريات العميل إن وجد
        if (req.body.customer_id) {
            await client.query(
                'UPDATE customers SET total_purchases = total_purchases + $1 WHERE id = $2',
                [total, req.body.customer_id]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ id, total });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error creating sale:', err);
        res.status(500).json({ error: 'Failed to create sale' });
    } finally {
        client.release();
    }
});

// DELETE /api/sales/:id – حذف فاتورة واحدة (مع إرجاع المخزون)
router.delete('/:id', requireRole('administrator'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const saleId = req.params.id;

        // جلب الفاتورة
        const saleResult = await client.query('SELECT * FROM sales WHERE id = $1', [saleId]);
        const sale = saleResult.rows[0];
        if (!sale) {
            return res.status(404).json({ error: 'Sale not found' });
        }

        await client.query('BEGIN');

        // إرجاع الكمية للمنتج إن وجد
        if (sale.productId) {
            await client.query(
                'UPDATE products SET quantity = quantity + $1 WHERE id = $2',
                [sale.items, sale.productId]
            );
        }

        // حذف الفاتورة
        await client.query('DELETE FROM sales WHERE id = $1', [saleId]);

        // تسجيل نشاط
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['alert', `Sale ${saleId} deleted and stock restored`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error deleting sale:', err);
        res.status(500).json({ error: 'Failed to delete sale' });
    } finally {
        client.release();
    }
});

// POST /api/sales/multi – بيع متعدد المنتجات (معاملة)
router.post('/multi', requireRole('administrator', 'cashier', 'sales'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const { customer, items, discount, tax, paymentMethod, notes, cashier, saleDate, customer_id } = req.body;
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Items array required' });
        }

        let finalSaleDate;
        if (saleDate) {
            const parsed = new Date(saleDate);
            if (isNaN(parsed.getTime())) return res.status(400).json({ error: 'Invalid date format' });
            const nowUtc = new Date();
            if (parsed.getTime() > nowUtc.getTime() + 60000) {
                return res.status(400).json({ error: 'Future date is not allowed' });
            }
            finalSaleDate = parsed.toLocaleString();
        } else {
            finalSaleDate = new Date().toLocaleString();
        }

        const saleId = 'TXN-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);
        let subtotal = 0, totalItemsCount = 0;

        // التحقق من المخزون أولاً
        for (const item of items) {
            const productResult = await client.query('SELECT * FROM products WHERE id = $1', [item.productId]);
            const product = productResult.rows[0];
            if (!product) return res.status(404).json({ error: `Product ${item.productId} not found` });
            if (product.quantity < item.quantity) {
                return res.status(400).json({ error: `Insufficient stock for ${product.name}` });
            }
            // subtotal += product.price * item.quantity;
            const price = parseFloat(product.price) || 0;
            subtotal += price * item.quantity;  // استخدم price بدلاً من product.price
            totalItemsCount += item.quantity;
        }

        const discountAmount = (subtotal * (discount || 0)) / 100;
        const taxPercent = tax || 0;
        const taxAmount = (subtotal * taxPercent) / 100;
        const grandTotal = subtotal - discountAmount + taxAmount;

        // بدء المعاملة
        await client.query('BEGIN');

        // معالجة كل منتج
        for (const item of items) {
            const productResult = await client.query('SELECT price, quantity, total_cost, name FROM products WHERE id = $1', [item.productId]);
            const product = productResult.rows[0];
            // const itemTotal = product.price * item.quantity;

            const price = parseFloat(product.price) || 0;
            const itemTotal = price * item.quantity;

            // إدراج صف البيع (لكل منتج فاتورة منفصلة بنفس الـ baseId)
            await client.query(
                `INSERT INTO sales (id, date, customer, items, total, status, cashier, productId, category, discount_percent, tax_percent, customer_id) 
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [
                    saleId + '-' + item.productId,
                    finalSaleDate,
                    customer || 'Walk-in Customer',
                    item.quantity,
                    itemTotal,
                    'Completed',
                    cashier,
                    item.productId,
                    item.category || '',
                    discount || 0,
                    taxPercent,
                    customer_id || null
                ]
            );

            // تحديث المخزون باستخدام المتوسط المرجح للتكلفة
            const currentQty = product.quantity;
            const currentTotalCost = product.total_cost || 0;
            const avgCost = currentQty > 0 ? currentTotalCost / currentQty : 0;
            const newQty = currentQty - item.quantity;
            const newTotalCost = currentTotalCost - (avgCost * item.quantity);
            await client.query(
                'UPDATE products SET quantity = $1, total_cost = $2 WHERE id = $3',
                [newQty, newTotalCost, item.productId]
            );

            // تسجيل حركة المخزون
            await client.query(
                `INSERT INTO stock_movements (product_id, type, quantity_change, reason, user_id, user_name) 
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [item.productId, 'sale', -item.quantity, `Multi-sale: ${saleId}`, req.user.id, req.user.name]
            );
        }

        // تسجيل نشاط
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['sale', `Multi-sale ${saleId}: ${totalItemsCount} items, total ${grandTotal}`, finalSaleDate, req.user.id, req.user.name]
        );

        // تحديث إجمالي مشتريات العميل
        if (customer_id) {
            await client.query(
                'UPDATE customers SET total_purchases = total_purchases + $1 WHERE id = $2',
                [grandTotal, customer_id]
            );
        }

        await client.query('COMMIT');
        res.status(201).json({ id: saleId, total: grandTotal });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error in multi sale:', err);
        res.status(500).json({ error: 'Internal server error: ' + err.message });
    } finally {
        client.release();
    }
});

// DELETE /api/sales/group/:baseId – حذف جميع فواتير مجموعة (مع إرجاع المخزون)
router.delete('/group/:baseId', requireRole('administrator'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const baseId = req.params.baseId;

        // جلب جميع سجلات هذه الفاتورة
        const itemsResult = await client.query(
            'SELECT * FROM sales WHERE id LIKE $1',
            [baseId + '%']
        );
        const items = itemsResult.rows;
        if (items.length === 0) {
            return res.status(404).json({ error: 'Invoice not found' });
        }

        await client.query('BEGIN');

        for (const item of items) {
            // إرجاع المخزون
            if (item.productId) {
                await client.query(
                    'UPDATE products SET quantity = quantity + $1 WHERE id = $2',
                    [item.items, item.productId]
                );
            }
            // حذف الفاتورة
            await client.query('DELETE FROM sales WHERE id = $1', [item.id]);
        }

        // تسجيل نشاط
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['alert', `Invoice ${baseId} deleted and stock restored`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error deleting group:', err);
        res.status(500).json({ error: 'Failed to delete invoice group' });
    } finally {
        client.release();
    }
});

module.exports = router;