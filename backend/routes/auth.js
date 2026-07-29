// backend/routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../db'); // استخدمنا query بدلاً من getDB
const JWT_SECRET = process.env.JWT_SECRET || 'change_me_in_env';

// ========== REGISTER ==========
router.post('/register', async (req, res) => {
    try {
        let { name, email, password, role } = req.body;

        // تحويل الإيميل إلى حروف صغيرة
        if (email) email = email.toLowerCase().trim();

        // منع تعيين دور غير "user" ذاتياً
        if (role && role !== 'user') {
            return res.status(403).json({ error: 'Cannot self-assign role' });
        }
        role = 'user';

        // التحقق من الحقول المطلوبة
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Name, email and password required' });
        }

        // التأكد من أن الإيميل غير مسجل مسبقاً
        const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        // تجزئة كلمة المرور
        const hashedPassword = bcrypt.hashSync(password, 10);

        // إدخال المستخدم الجديد
        await query(
            'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
            [name, email, hashedPassword, role]
        );

        // تسجيل النشاط
        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['user', `New user registered: ${name}`, new Date().toLocaleString(), null, name]
        );

        res.status(201).json({ message: 'Account created successfully' });

    } catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ========== LOGIN ==========
router.post('/login', async (req, res) => {
    try {
        let { email, password } = req.body;

        // تحويل الإيميل إلى حروف صغيرة
        if (email) email = email.toLowerCase().trim();

        console.log('Login attempt:', email);  // للتشخيص فقط

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        const result = await query('SELECT * FROM users WHERE email = $1', [email]);
        const user = result.rows[0];

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const validPassword = bcrypt.compareSync(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // إنشاء JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role, name: user.name },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        // إرجاع التوكن وبيانات المستخدم (بدون كلمة المرور)
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

        // تسجيل النشاط (غير متزامن، لا ننتظر النتيجة)
        await query(
            `INSERT INTO activity (type, message, time, user_id, user_name) 
             VALUES ($1, $2, $3, $4, $5)`,
            ['login', `${user.name} logged in`, new Date().toLocaleString(), user.id, user.name]
        );

    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;