const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/stock-movements?product_id=&page=1&limit=15
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;
        const product_id = req.query.product_id;

        let where = '';
        const params = [];
        let paramIndex = 1;
        if (product_id) {
            where = `WHERE product_id = $${paramIndex}`;
            params.push(product_id);
            paramIndex++;
        }

        // العدد الإجمالي
        const totalResult = await query(`SELECT COUNT(*) as total FROM stock_movements ${where}`, params);
        const total = parseInt(totalResult.rows[0].total);

        // البيانات مع الترحيل
        const dataParams = [...params, limit, offset];
        const movementsResult = await query(
            `SELECT * FROM stock_movements ${where} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            dataParams
        );
        const movements = movementsResult.rows;

        res.json({ movements, total, page, pages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('Error fetching stock movements:', err);
        res.status(500).json({ error: 'Failed to fetch stock movements' });
    }
});

// POST /api/stock-movements (يدوي)
router.post('/', async (req, res) => {
    try {
        const { product_id, type, quantity_change, reason } = req.body;
        if (!product_id || !type || !quantity_change) {
            return res.status(400).json({ error: 'Missing fields' });
        }

        const insertResult = await query(
            `INSERT INTO stock_movements (product_id, type, quantity_change, reason, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [product_id, type, quantity_change, reason, req.user.id, req.user.name]
        );

        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating stock movement:', err);
        res.status(500).json({ error: 'Failed to create stock movement' });
    }
});

module.exports = router;