const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/alerts?status=new&page=1&limit=15
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;
        const status = req.query.status || '';

        let where = '';
        const params = [];
        if (status === 'new') {
            where = "WHERE status = 'new'";
        }

        // العدد الإجمالي
        const totalResult = await query(`SELECT COUNT(*) as total FROM alerts ${where}`);
        const total = parseInt(totalResult.rows[0].total);

        // البيانات مع الترحيل
        const alertsResult = await query(
            `SELECT * FROM alerts ${where} ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
            [limit, offset]
        );
        const alerts = alertsResult.rows;

        res.json({ alerts, total, page, pages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('Error fetching alerts:', err);
        res.status(500).json({ error: 'Failed to fetch alerts' });
    }
});

// PATCH /api/alerts/:id/read
router.patch('/:id/read', async (req, res) => {
    try {
        await query('UPDATE alerts SET status = $1 WHERE id = $2', ['read', req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error marking alert as read:', err);
        res.status(500).json({ error: 'Failed to mark alert as read' });
    }
});

// PATCH /api/alerts/read-all (تعليم الكل كمقروء)
router.patch('/read-all', async (req, res) => {
    try {
        await query("UPDATE alerts SET status = 'read' WHERE status = 'new'");
        res.json({ success: true });
    } catch (err) {
        console.error('Error marking all alerts as read:', err);
        res.status(500).json({ error: 'Failed to mark all alerts as read' });
    }
});

module.exports = router;