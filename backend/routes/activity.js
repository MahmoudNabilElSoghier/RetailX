// routes/activity.js
const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
    try {
        const result = await query('SELECT * FROM activity ORDER BY id DESC LIMIT $1', [20]);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching activity:', err);
        res.status(500).json({ error: 'Failed to fetch activity' });
    }
});

module.exports = router;