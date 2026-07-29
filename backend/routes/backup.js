// routes/backup.js
const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
    try {
        // جلب جميع البيانات من الجداول المطلوبة
        const productsResult = await query('SELECT * FROM products');
        const salesResult = await query('SELECT * FROM sales');
        const suppliersResult = await query('SELECT * FROM suppliers');
        const usersResult = await query('SELECT id, name, email, role, created_at FROM users');

        const backup = {
            products: productsResult.rows,
            sales: salesResult.rows,
            suppliers: suppliersResult.rows,
            users: usersResult.rows,
            date: new Date().toISOString()
        };

        res.json(backup);
    } catch (err) {
        console.error('Error creating backup:', err);
        res.status(500).json({ error: 'Failed to create backup' });
    }
});

module.exports = router;