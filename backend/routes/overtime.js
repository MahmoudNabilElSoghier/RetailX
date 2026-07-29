const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/overtime?employee_id=&status=
router.get('/', async (req, res) => {
    try {
        const { employee_id, status } = req.query;
        let sql = `SELECT o.*, e.first_name, e.last_name, e.employee_code
                   FROM overtime o
                   JOIN employees e ON o.employee_id = e.id
                   WHERE 1=1`;
        const params = [];
        let paramIndex = 1;
        if (employee_id) {
            sql += ` AND o.employee_id = $${paramIndex}`;
            params.push(employee_id);
            paramIndex++;
        }
        if (status) {
            sql += ` AND o.status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }
        sql += ' ORDER BY o.created_at DESC LIMIT 100';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching overtime records:', err);
        res.status(500).json({ error: 'Failed to fetch overtime records' });
    }
});

// POST /api/overtime
router.post('/', async (req, res) => {
    try {
        const { employee_id, date, current_month, total_hours } = req.body;
        if (!employee_id || !date || !current_month || !total_hours) {
            return res.status(400).json({ error: 'Missing fields' });
        }
        const insertResult = await query(
            `INSERT INTO overtime (employee_id, date, current_month, total_hours) 
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [employee_id, date, current_month, total_hours]
        );
        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating overtime record:', err);
        res.status(500).json({ error: 'Failed to create overtime record' });
    }
});

// PATCH /api/overtime/:id/approve
router.patch('/:id/approve', async (req, res) => {
    try {
        const { role } = req.body;
        const recordResult = await query('SELECT * FROM overtime WHERE id = $1', [req.params.id]);
        const record = recordResult.rows[0];
        if (!record) return res.status(404).json({ error: 'Record not found' });

        if (role === 'manager') {
            await query(
                'UPDATE overtime SET status = $1, manager_id = $2 WHERE id = $3',
                ['manager_approved', req.user.id, req.params.id]
            );
        } else if (role === 'hr') {
            await query(
                'UPDATE overtime SET status = $1, hr_id = $2 WHERE id = $3',
                ['hr_approved', req.user.id, req.params.id]
            );
        } else {
            return res.status(400).json({ error: 'Invalid role' });
        }
        res.json({ success: true });
    } catch (err) {
        console.error('Error approving overtime:', err);
        res.status(500).json({ error: 'Failed to approve overtime' });
    }
});

// PATCH /api/overtime/:id/reject
router.patch('/:id/reject', async (req, res) => {
    try {
        await query('UPDATE overtime SET status = $1 WHERE id = $2', ['rejected', req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error rejecting overtime:', err);
        res.status(500).json({ error: 'Failed to reject overtime' });
    }
});

module.exports = router;