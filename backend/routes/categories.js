// backend/routes/categories.js
const express = require('express');
const { query } = require('../db');
const { authenticate, requireRole } = require('../authMiddleware');

const router = express.Router();
router.use(authenticate);

// GET /api/categories - جلب كل الفئات
router.get('/', async (req, res) => {
    try {
        const result = await query('SELECT id, name, description, created_at FROM categories ORDER BY name');
        res.json({ data: result.rows });
    } catch (err) {
        console.error('Error fetching categories:', err);
        res.status(500).json({ error: 'Failed to fetch categories' });
    }
});

// POST /api/categories - إضافة فئة جديدة (للأدمن فقط)
router.post('/', requireRole('administrator'), async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!name) return res.status(400).json({ error: 'Category name is required' });

        const result = await query(
            'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING id',
            [name.trim(), description || null]
        );
        res.status(201).json({ id: result.rows[0].id });
    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Category already exists' });
        }
        console.error('Error creating category:', err);
        res.status(500).json({ error: 'Failed to create category' });
    }
});

// DELETE /api/categories/:id - حذف فئة (للأدمن فقط)
router.delete('/:id', requireRole('administrator'), async (req, res) => {
    try {
        const { id } = req.params;

        // 1. نتأكد إن الفئة مش مربوطه بمنتجات
        const check = await query('SELECT COUNT(*) as count FROM products WHERE category_id = $1', [id]);
        if (parseInt(check.rows[0].count) > 0) {
            return res.status(400).json({
                error: `Cannot delete category. It is used by ${check.rows[0].count} product(s).`
            });
        }

        // 2. نحذف الفئة
        await query('DELETE FROM categories WHERE id = $1', [id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting category:', err);
        res.status(500).json({ error: 'Failed to delete category' });
    }
});

module.exports = router;