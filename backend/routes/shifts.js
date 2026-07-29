const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// بدء وردية جديدة
router.post('/start', async (req, res) => {
    try {
        const { branch, department } = req.body;
        const cashier_name = req.user.name;

        // 1. إنهاء أي وردية قديمة نشطة للمستخدم نفسه
        const endTime = new Date().toLocaleString();
        await query(
            "UPDATE shifts SET status = 'completed', end_time = $1 WHERE cashier_name = $2 AND status = 'active'",
            [endTime, cashier_name]
        );

        // 2. بدء الوردية الجديدة
        const start_time = new Date().toLocaleString();
        const insertResult = await query(
            `INSERT INTO shifts (cashier_name, branch, department, start_time, status) 
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [cashier_name, branch || 'Main Branch', department || 'General', start_time, 'active']
        );
        const shiftId = insertResult.rows[0].id;

        // 3. تسجيل نشاط
        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['shift', `${cashier_name} started a shift`, new Date().toLocaleString(), req.user.id, cashier_name]
        );

        res.json({ message: 'Shift started successfully', start_time, id: shiftId });
    } catch (err) {
        console.error('Error starting shift:', err);
        res.status(500).json({ error: 'Failed to start shift' });
    }
});

// إنهاء وردية
router.post('/end', async (req, res) => {
    try {
        const cashier_name = req.user.name;

        // جلب الوردية النشطة للمستخدم
        const activeShiftResult = await query(
            "SELECT * FROM shifts WHERE cashier_name = $1 AND status = 'active'",
            [cashier_name]
        );
        const activeShift = activeShiftResult.rows[0];
        if (!activeShift) {
            return res.status(400).json({ error: 'No active shift found.' });
        }

        const end_time = new Date().toLocaleString();
        await query(
            "UPDATE shifts SET end_time = $1, status = 'completed' WHERE id = $2",
            [end_time, activeShift.id]
        );

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['shift', `${cashier_name} ended a shift`, new Date().toLocaleString(), req.user.id, cashier_name]
        );

        res.json({ message: 'Shift ended successfully', end_time });
    } catch (err) {
        console.error('Error ending shift:', err);
        res.status(500).json({ error: 'Failed to end shift' });
    }
});

// جلب الورديات النشطة
router.get('/active', async (req, res) => {
    try {
        const result = await query("SELECT * FROM shifts WHERE status = 'active'");
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching active shifts:', err);
        res.status(500).json({ error: 'Failed to fetch active shifts' });
    }
});

// جلب وردية المستخدم الحالي
router.get('/my-shift', async (req, res) => {
    try {
        const result = await query(
            "SELECT * FROM shifts WHERE cashier_name = $1 AND status = 'active' ORDER BY start_time DESC LIMIT 1",
            [req.user.name]
        );
        res.json(result.rows[0] || null);
    } catch (err) {
        console.error('Error fetching my shift:', err);
        res.status(500).json({ error: 'Failed to fetch shift' });
    }
});

module.exports = router;