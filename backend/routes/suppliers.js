// backend/routes/suppliers.js
const express = require('express');
const { query, getPool } = require('../db');
const { authenticate, requireRole } = require('../authMiddleware');

const router = express.Router();
router.use(authenticate);

// GET /api/suppliers?page=1&limit=15
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;

        const totalResult = await query('SELECT COUNT(*) as total FROM suppliers');
        const total = parseInt(totalResult.rows[0].total);

        // ✅ استخدم productssuppliedlist (بحروف صغيرة)
        const suppliersResult = await query(
            `SELECT id, name, contact, email, phone, productssuppliedlist, leadTime, addedDate, 
                    address1, address2, website, payment_terms, supplier_code
             FROM suppliers 
             ORDER BY id DESC 
             LIMIT $1 OFFSET $2`,
            [limit, offset]
        );
        const suppliers = suppliersResult.rows.map(s => ({
            ...s,
            // هنا نستخدم الاسم الصحيح للعمود
            productsSuppliedList: JSON.parse(s.productssuppliedlist || '[]')
        }));
        // console.log('📦 Suppliers fetched:', suppliers);
        res.json({
            suppliers,
            total,
            page,
            pages: Math.ceil(total / limit)
        });
    } catch (err) {
        console.error('Error fetching suppliers:', err);
        res.status(500).json({ error: 'Failed to fetch suppliers' });
    }
});

// POST /api/suppliers
router.post('/', requireRole('administrator'), async (req, res) => {
    try {
        const { name, contact, email, phone, productsSuppliedList, leadTime, address1, address2, website, payment_terms } = req.body;
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email required' });
        }

        // توليد كود المورد تلقائياً
        const lastSupplierResult = await query('SELECT supplier_code FROM suppliers ORDER BY id DESC LIMIT 1');
        let nextNumber = 1;
        if (lastSupplierResult.rows.length > 0) {
            const lastCode = lastSupplierResult.rows[0].supplier_code;
            if (lastCode) {
                const matches = lastCode.match(/sup(\d+)/);
                if (matches) {
                    nextNumber = parseInt(matches[1], 10) + 1;
                }
            }
        }
        const code = 'sup' + String(nextNumber).padStart(6, '0');

        // إدراج المورد
        const insertResult = await query(
            `INSERT INTO suppliers 
                (name, contact, email, phone, productssuppliedlist, leadTime, addedDate, 
                 address1, address2, website, payment_terms, supplier_code)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING id`,
            [
                name,
                contact || '',
                email,
                phone || '',
                JSON.stringify(productsSuppliedList || []),
                leadTime || 5,
                new Date().toISOString(),
                address1 || '',
                address2 || '',
                website || '',
                payment_terms || '',
                code
            ]
        );
        const supplierId = insertResult.rows[0].id;

        // تسجيل النشاط
        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `New supplier: ${name}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.status(201).json({ id: supplierId, code });
    } catch (err) {
        console.error('Error creating supplier:', err);
        res.status(500).json({ error: 'Failed to create supplier' });
    }
});

// PUT /api/suppliers/:id
router.put('/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { name, contact, email, phone, productsSuppliedList, leadTime, address1, address2, website, payment_terms } = req.body;
        const supplierId = req.params.id;

        await query(
            `UPDATE suppliers SET 
                name = $1, contact = $2, email = $3, phone = $4, 
                productssuppliedlist = $5, leadTime = $6, 
                address1 = $7, address2 = $8, website = $9, payment_terms = $10
             WHERE id = $11`,
            [
                name,
                contact || '',
                email,
                phone || '',
                JSON.stringify(productsSuppliedList || []),
                leadTime || 5,
                address1 || '',
                address2 || '',
                website || '',
                payment_terms || '',
                supplierId
            ]
        );

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['product', `Supplier updated: ${name}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.json({ success: true });
    } catch (err) {
        console.error('Error updating supplier:', err);
        res.status(500).json({ error: 'Failed to update supplier' });
    }
});

// DELETE /api/suppliers/:id
// router.delete('/:id', requireRole('administrator'), async (req, res) => {
//     try {
//         const supplierId = req.params.id;

//         // حذف المورد
//         await query('DELETE FROM suppliers WHERE id = $1', [supplierId]);

//         // تسجيل النشاط
//         await query(
//             `INSERT INTO activity (type, message, time, user_id, user_name) 
//              VALUES ($1, $2, $3, $4, $5)`,
//             ['alert', 'Supplier deleted', new Date().toLocaleString(), req.user.id, req.user.name]
//         );

//         res.json({ success: true });
//     } catch (err) {
//         console.error('Error deleting supplier:', err);
//         res.status(500).json({ error: 'Failed to delete supplier' });
//     }
// });


// DELETE /api/suppliers/:id
router.delete('/:id', requireRole('administrator'), async (req, res) => {
    const client = await getPool().connect();
    try {
        const supplierId = req.params.id;

        // 1. نتأكد إن المورد موجود
        const supplierCheck = await client.query('SELECT name FROM suppliers WHERE id = $1', [supplierId]);
        if (supplierCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Supplier not found' });
        }

        // 2. نفحص إذا فيه منتجات تابعة
        const productsCheck = await client.query('SELECT COUNT(*) FROM products WHERE supplier_id = $1', [supplierId]);
        const count = parseInt(productsCheck.rows[0].count);

        if (count > 0) {
            // 3. نعرض رسالة واضحة بدل ما نخليها تروح على Error 500
            return res.status(400).json({ 
                error: `Cannot delete supplier. ${count} product(s) are still linked to this supplier. Please update or unlink them first.` 
            });
        }

        // 4. لو مفيش منتجات، نكمل الحذف
        await client.query('BEGIN');
        await client.query('DELETE FROM suppliers WHERE id = $1', [supplierId]);
        
        // تسجيل النشاط
        await client.query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['supplier', `Supplier deleted: ${supplierCheck.rows[0].name}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );
        
        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error deleting supplier:', err);
        res.status(500).json({ error: 'Failed to delete supplier' });
    } finally {
        client.release();
    }
});


module.exports = router;