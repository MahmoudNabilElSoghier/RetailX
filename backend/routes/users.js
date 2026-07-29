// backend/routes/users.js
const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');
const bcrypt = require('bcryptjs');

// GET /api/users – قائمة المستخدمين (للأدمن فقط)
router.get('/', authenticate, async (req, res) => {
    try {
        if (req.user.role !== 'administrator') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;

        // العدد الإجمالي
        const totalResult = await query('SELECT COUNT(*) as total FROM users');
        const total = parseInt(totalResult.rows[0].total);

        // جلب المستخدمين مع الترحيل
        const usersResult = await query(
            `SELECT id, name, email, role, status, created_at, last_login, branch 
             FROM users 
             ORDER BY id DESC 
             LIMIT $1 OFFSET $2`,
            [limit, offset]
        );
        const users = usersResult.rows;

        res.json({
            users,
            total,
            page,
            pages: Math.ceil(total / limit)
        });
    } catch (err) {
        console.error('Error fetching users:', err);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// PATCH /api/users/:id/role – تغيير دور مستخدم
router.patch('/:id/role', authenticate, async (req, res) => {
    try {
        if (req.user.role !== 'administrator') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const { role } = req.body;
        const validRoles = ['user', 'viewer', 'sales', 'cashier', 'clerk', 'administrator'];
        if (!validRoles.includes(role)) {
            return res.status(400).json({ error: 'Invalid role' });
        }

        const userId = req.params.id;
        await query('UPDATE users SET role = $1 WHERE id = $2', [role, userId]);

        // تسجيل النشاط
        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['settings', `User ${userId} role changed to ${role}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.json({ message: 'Role updated' });
    } catch (err) {
        console.error('Error updating role:', err);
        res.status(500).json({ error: 'Failed to update role' });
    }
});

// PATCH /api/users/:id/status – تعطيل/تفعيل مستخدم
router.patch('/:id/status', authenticate, async (req, res) => {
    try {
        if (req.user.role !== 'administrator') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const { status } = req.body; // 'active' or 'disabled'
        if (!['active', 'disabled'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const userId = req.params.id;
        await query('UPDATE users SET status = $1 WHERE id = $2', [status, userId]);

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['settings', `User ${userId} status changed to ${status}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.json({ message: 'Status updated' });
    } catch (err) {
        console.error('Error updating status:', err);
        res.status(500).json({ error: 'Failed to update status' });
    }
});

// PATCH /api/users/:id/reset-password – إعادة تعيين كلمة المرور
router.patch('/:id/reset-password', authenticate, async (req, res) => {
    try {
        if (req.user.role !== 'administrator') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const tempPassword = 'reset123'; // يمكن توليدها عشوائياً
        const hashed = bcrypt.hashSync(tempPassword, 10);
        const userId = req.params.id;
        await query('UPDATE users SET password = $1 WHERE id = $2', [hashed, userId]);

        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['settings', `Password reset for user ${userId}`, new Date().toLocaleString(), req.user.id, req.user.name]
        );

        res.json({ message: 'Password reset successfully', tempPassword });
    } catch (err) {
        console.error('Error resetting password:', err);
        res.status(500).json({ error: 'Failed to reset password' });
    }
});

// PATCH /api/users/:id/branch – تحديث الفرع
router.patch('/:id/branch', authenticate, async (req, res) => {
    try {
        if (req.user.role !== 'administrator') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const { branch } = req.body;
        await query('UPDATE users SET branch = $1 WHERE id = $2', [branch, req.params.id]);
        res.json({ message: 'Branch updated' });
    } catch (err) {
        console.error('Error updating branch:', err);
        res.status(500).json({ error: 'Failed to update branch' });
    }
});

module.exports = router;