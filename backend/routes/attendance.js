const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');
const { syncAllDevices } = require('../services/zkService');

router.use(authenticate);

// مزامنة كل الأجهزة (سحب البصمات وحفظها)
router.post('/sync', async (req, res) => {
    try {
        const count = await syncAllDevices();
        res.json({ success: true, synced: count });
    } catch (err) {
        console.error('Sync error:', err);
        res.status(500).json({ error: err.message });
    }
});

// عرض سجلات الحضور (مع فلترة)
router.get('/', async (req, res) => {
    try {
        const { from, to, employee_id } = req.query;
        let sql = `
            SELECT a.*, e.first_name, e.last_name, e.employee_code
            FROM attendance a
            JOIN employees e ON a.employee_id = e.id
            WHERE 1=1
        `;
        const params = [];
        let paramIndex = 1;
        if (from) {
            sql += ` AND a.punch_time >= $${paramIndex}`;
            params.push(from);
            paramIndex++;
        }
        if (to) {
            sql += ` AND a.punch_time <= $${paramIndex}`;
            params.push(to + 'T23:59:59');
            paramIndex++;
        }
        if (employee_id) {
            sql += ` AND a.employee_id = $${paramIndex}`;
            params.push(employee_id);
            paramIndex++;
        }
        sql += ' ORDER BY a.punch_time DESC LIMIT 2000';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching attendance:', err);
        res.status(500).json({ error: 'Failed to fetch attendance' });
    }
});

module.exports = router;