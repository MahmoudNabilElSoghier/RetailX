const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// إعداد multer لرفع المرفقات
const storage = multer.diskStorage({
    destination: 'uploads/requests/',
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
        cb(null, unique);
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// GET /api/requests?employee_id=&status=
router.get('/', async (req, res) => {
    try {
        const { employee_id, status } = req.query;
        let sql = `SELECT r.*, e.first_name, e.last_name, e.employee_code, rt.name as request_type_name, rt.is_paid
                   FROM requests r
                   JOIN employees e ON r.employee_id = e.id
                   LEFT JOIN request_types rt ON r.request_type_id = rt.id
                   WHERE 1=1`;
        const params = [];
        let paramIndex = 1;
        if (employee_id) {
            sql += ` AND r.employee_id = $${paramIndex}`;
            params.push(employee_id);
            paramIndex++;
        }
        if (status) {
            sql += ` AND r.status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }
        sql += ' ORDER BY r.created_at DESC LIMIT 200';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching requests:', err);
        res.status(500).json({ error: 'Failed to fetch requests' });
    }
});

// POST /api/requests – تقديم طلب جديد
router.post('/', upload.single('attachment'), async (req, res) => {
    try {
        const { employee_id, request_type_id, start_date, end_date, recurring, comment } = req.body;
        if (!employee_id || !request_type_id || !start_date || !end_date) {
            return res.status(400).json({ error: 'Missing fields' });
        }

        // حساب المدة
        const start = new Date(start_date);
        const end = new Date(end_date);
        const diffTime = Math.abs(end - start);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        const duration = `${diffDays} days`;

        // التحقق من رصيد الإجازات للمدفوعة
        const requestTypeResult = await query('SELECT * FROM request_types WHERE id = $1', [request_type_id]);
        const requestType = requestTypeResult.rows[0];
        if (requestType && requestType.is_paid) {
            const empResult = await query('SELECT vacation_balance FROM employees WHERE id = $1', [employee_id]);
            const emp = empResult.rows[0];
            if (emp && emp.vacation_balance < diffDays) {
                return res.status(400).json({ error: 'Insufficient vacation balance' });
            }
        }

        const attachment = req.file ? req.file.filename : null;
        const insertResult = await query(
            `INSERT INTO requests (employee_id, request_type_id, start_date, end_date, duration, recurring, comment, attachment)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [employee_id, request_type_id, start_date, end_date, duration, recurring ? 1 : 0, comment, attachment]
        );
        res.status(201).json({ id: insertResult.rows[0].id });
    } catch (err) {
        console.error('Error creating request:', err);
        res.status(500).json({ error: 'Failed to create request' });
    }
});

// PATCH /api/requests/:id/approve – موافقة (مدير أو HR)
router.patch('/:id/approve', async (req, res) => {
    try {
        const { role } = req.body;
        const requestId = req.params.id;

        // جلب الطلب
        const reqRecordResult = await query('SELECT * FROM requests WHERE id = $1', [requestId]);
        const reqRecord = reqRecordResult.rows[0];
        if (!reqRecord) return res.status(404).json({ error: 'Request not found' });

        if (role === 'manager') {
            // التحقق من أن المستخدم الحالي هو مدير (لديه سجل موظف نشط)
            const managerResult = await query('SELECT id FROM employees WHERE user_id = $1 AND active = 1', [req.user.id]);
            const manager = managerResult.rows[0];
            if (!manager) return res.status(403).json({ error: 'You are not a manager' });

            // التحقق من أن المدير هو المشرف على الموظف صاحب الطلب
            const employeeResult = await query('SELECT manager_id FROM employees WHERE id = $1', [reqRecord.employee_id]);
            const employee = employeeResult.rows[0];
            if (!employee || employee.manager_id !== manager.id) {
                return res.status(403).json({ error: 'You are not the manager of this employee' });
            }

            // تحديث الحالة إلى manager_approved
            await query('UPDATE requests SET status = $1, manager_id = $2 WHERE id = $3', 
                ['manager_approved', manager.id, requestId]);
        } 
        else if (role === 'hr') {
            // HR يوافق على الكل، مع خصم الرصيد إن كان الطلب مدفوعاً
            const requestTypeResult = await query('SELECT * FROM request_types WHERE id = $1', [reqRecord.request_type_id]);
            const requestType = requestTypeResult.rows[0];
            if (requestType && requestType.is_paid) {
                // استخراج عدد الأيام من الحقل duration (مثلاً "5 days")
                const daysMatch = reqRecord.duration.match(/(\d+)/);
                const days = daysMatch ? parseInt(daysMatch[0]) : 0;
                if (days > 0) {
                    let balanceType = 'annual';
                    if (requestType.name.includes('مرضية') || requestType.name.includes('Sick')) {
                        balanceType = 'sick';
                    } else if (requestType.name.includes('أذن') || requestType.name.includes('إذن')) {
                        balanceType = 'permission_hours';
                    }
                    await query(
                        `UPDATE employee_balances SET used_days = used_days + $1 
                         WHERE employee_id = $2 AND balance_type = $3`,
                        [days, reqRecord.employee_id, balanceType]
                    );
                }
            }
            // تحديث الحالة إلى hr_approved
            await query('UPDATE requests SET status = $1, hr_id = $2 WHERE id = $3', 
                ['hr_approved', req.user.id, requestId]);
        } else {
            return res.status(400).json({ error: 'Invalid role' });
        }

        res.json({ success: true });
    } catch (err) {
        console.error('Error approving request:', err);
        res.status(500).json({ error: 'Failed to approve request' });
    }
});

// PATCH /api/requests/:id/reject
router.patch('/:id/reject', async (req, res) => {
    try {
        await query('UPDATE requests SET status = $1 WHERE id = $2', ['rejected', req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error rejecting request:', err);
        res.status(500).json({ error: 'Failed to reject request' });
    }
});

// GET /api/requests/types – قائمة أنواع الطلبات
router.get('/types', async (req, res) => {
    try {
        const result = await query('SELECT * FROM request_types ORDER BY name');
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching request types:', err);
        res.status(500).json({ error: 'Failed to fetch request types' });
    }
});

module.exports = router;