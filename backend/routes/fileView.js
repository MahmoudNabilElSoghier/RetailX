const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

// GET /files/:filename - Serve uploaded files (supplier_docs)
router.get('/:filename', (req, res) => {
    try {
        const filePath = path.join(__dirname, '..', 'uploads', 'supplier_docs', req.params.filename);
        console.log('Trying to serve:', filePath);

        if (!fs.existsSync(filePath)) {
            console.error('File does not exist:', filePath);
            return res.status(404).json({ error: 'File not found' });
        }

        // إرسال الملف مع تعيين نوع المحتوى تلقائياً
        res.sendFile(filePath);
    } catch (err) {
        console.error('Error serving file:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;