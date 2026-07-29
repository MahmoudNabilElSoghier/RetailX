// backend/routes/supplierDocuments.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { query } = require('../db');
const { authenticate, requireRole } = require('../authMiddleware');

// إعداد multer
const storage = multer.diskStorage({
    destination: 'uploads/supplier_docs/',
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, unique);
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5 MB

router.use(authenticate);

// جلب كل مستندات مورد معين
router.get('/:supplierId', async (req, res) => {
    try {
        const result = await query(
            'SELECT * FROM supplier_documents WHERE supplier_id = $1 ORDER BY id DESC',
            [req.params.supplierId]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching supplier documents:', err);
        res.status(500).json({ error: 'Failed to fetch supplier documents' });
    }
});

// إضافة مستند جديد
router.post('/:supplierId', requireRole('administrator'), upload.single('file'), async (req, res) => {
    try {
        const { document_type, document_number, issue_date, expiry_date } = req.body;
        const supplierId = req.params.supplierId;
        if (!req.file) {
            return res.status(400).json({ error: 'File is required' });
        }

        const insertResult = await query(
            `INSERT INTO supplier_documents 
                (supplier_id, document_type, document_number, file_path, issue_date, expiry_date)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [
                supplierId,
                document_type,
                document_number || '',
                req.file.filename,
                issue_date,
                expiry_date
            ]
        );
        res.status(201).json({
            id: insertResult.rows[0].id,
            file_path: req.file.filename
        });
    } catch (err) {
        console.error('Error creating supplier document:', err);
        res.status(500).json({ error: 'Failed to create supplier document' });
    }
});

// حذف مستند
router.delete('/:docId', requireRole('administrator'), async (req, res) => {
    try {
        // جلب المستند للتأكد من وجوده والحصول على مسار الملف
        const docResult = await query('SELECT * FROM supplier_documents WHERE id = $1', [req.params.docId]);
        const doc = docResult.rows[0];
        if (!doc) {
            return res.status(404).json({ error: 'Document not found' });
        }

        // حذف الملف من القرص (إن وجد)
        if (doc.file_path) {
            const filePath = path.join(__dirname, '../uploads/supplier_docs/', doc.file_path);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }

        // حذف السجل من قاعدة البيانات
        await query('DELETE FROM supplier_documents WHERE id = $1', [req.params.docId]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting supplier document:', err);
        res.status(500).json({ error: 'Failed to delete supplier document' });
    }
});

module.exports = router;