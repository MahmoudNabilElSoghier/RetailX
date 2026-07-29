const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');
const { testConnection } = require('../services/zkService');

router.use(authenticate);

// GET /api/devices
router.get('/', async (req, res) => {
    try {
        const result = await query('SELECT * FROM devices ORDER BY id');
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching devices:', err);
        res.status(500).json({ error: 'Failed to fetch devices' });
    }
});

// POST /api/devices
router.post('/', async (req, res) => {
    try {
        const { name, ip_address, port = 4370, location } = req.body;
        if (!name || !ip_address) {
            return res.status(400).json({ error: 'Name and IP required' });
        }

        const insertResult = await query(
            `INSERT INTO devices (name, ip_address, port, location) 
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [name, ip_address, port, location || '']
        );
        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating device:', err);
        res.status(500).json({ error: 'Failed to create device' });
    }
});

// PUT /api/devices/:id
router.put('/:id', async (req, res) => {
    try {
        const { name, ip_address, port, location } = req.body;
        await query(
            'UPDATE devices SET name = $1, ip_address = $2, port = $3, location = $4 WHERE id = $5',
            [name, ip_address, port, location, req.params.id]
        );
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating device:', err);
        res.status(500).json({ error: 'Failed to update device' });
    }
});

// DELETE /api/devices/:id
router.delete('/:id', async (req, res) => {
    try {
        await query('DELETE FROM devices WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting device:', err);
        res.status(500).json({ error: 'Failed to delete device' });
    }
});

// POST /api/devices/test – اختبار الاتصال
router.post('/test', async (req, res) => {
    try {
        const { ip, port } = req.body;
        const result = await testConnection(ip, port);
        res.json(result);
    } catch (err) {
        console.error('Error testing connection:', err);
        res.status(500).json({ error: 'Failed to test connection' });
    }
});

module.exports = router;