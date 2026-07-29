const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/customers?page=1&limit=15&search=
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;
        const search = req.query.search || '';

        let where = '';
        const params = [];
        let paramIndex = 1;
        if (search) {
            where = `WHERE name LIKE $${paramIndex} OR phone LIKE $${paramIndex + 1}`;
            params.push(`%${search}%`, `%${search}%`);
            paramIndex += 2;
        }

        // العدد الإجمالي
        const totalResult = await query(`SELECT COUNT(*) as total FROM customers ${where}`, params);
        const total = parseInt(totalResult.rows[0].total);

        // البيانات مع الترحيل
        const dataParams = [...params, limit, offset];
        const customersResult = await query(
            `SELECT * FROM customers ${where} ORDER BY name LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            dataParams
        );
        const customers = customersResult.rows;

        res.json({ customers, total, page, pages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('Error fetching customers:', err);
        res.status(500).json({ error: 'Failed to fetch customers' });
    }
});

// POST /api/customers
router.post('/', async (req, res) => {
    try {
        const { name, email, phone, address, notes } = req.body;
        if (!name) return res.status(400).json({ error: 'Customer name is required' });

        const insertResult = await query(
            `INSERT INTO customers (name, email, phone, address, notes) 
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [name, email || '', phone || '', address || '', notes || '']
        );
        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating customer:', err);
        res.status(500).json({ error: 'Failed to create customer' });
    }
});

// PUT /api/customers/:id
router.put('/:id', async (req, res) => {
    try {
        const { name, email, phone, address, notes } = req.body;
        await query(
            'UPDATE customers SET name = $1, email = $2, phone = $3, address = $4, notes = $5 WHERE id = $6',
            [name, email, phone, address, notes, req.params.id]
        );
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating customer:', err);
        res.status(500).json({ error: 'Failed to update customer' });
    }
});

// DELETE /api/customers/:id
router.delete('/:id', async (req, res) => {
    try {
        await query('DELETE FROM customers WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting customer:', err);
        res.status(500).json({ error: 'Failed to delete customer' });
    }
});

module.exports = router;