const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// إعداد multer لرفع الملفات
const storage = multer.diskStorage({
    destination: 'uploads/employee_docs/',
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, unique);
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB

// GET /api/employee-documents/:employeeId
router.get('/:employeeId', async (req, res) => {
    try {
        const result = await query(
            'SELECT * FROM employee_documents WHERE employee_id = $1 ORDER BY created_at DESC',
            [req.params.employeeId]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching employee documents:', err);
        res.status(500).json({ error: 'Failed to fetch employee documents' });
    }
});

// POST /api/employee-documents/:employeeId
router.post('/:employeeId', upload.single('file'), async (req, res) => {
    try {
        const { document_type, document_number, issue_date, expiry_date } = req.body;
        const file_path = req.file ? req.file.filename : null;

        const insertResult = await query(
            `INSERT INTO employee_documents (employee_id, document_type, document_number, file_path, issue_date, expiry_date)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [req.params.employeeId, document_type, document_number, file_path, issue_date, expiry_date]
        );
        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating employee document:', err);
        res.status(500).json({ error: 'Failed to create employee document' });
    }
});

// DELETE /api/employee-documents/:docId
router.delete('/:docId', async (req, res) => {
    try {
        // جلب المستند للتأكد من وجوده والحصول على مسار الملف
        const docResult = await query('SELECT * FROM employee_documents WHERE id = $1', [req.params.docId]);
        const doc = docResult.rows[0];
        if (!doc) return res.status(404).json({ error: 'Document not found' });

        // حذف الملف من القرص (إن وجد)
        if (doc.file_path) {
            const filePath = path.join(__dirname, '../uploads/employee_docs/', doc.file_path);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }

        // حذف السجل من قاعدة البيانات
        await query('DELETE FROM employee_documents WHERE id = $1', [req.params.docId]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting employee document:', err);
        res.status(500).json({ error: 'Failed to delete employee document' });
    }
});

module.exports = router;