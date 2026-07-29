const express = require('express');
const router = express.Router();
const { query } = require('../db'); // استخدمنا query بدلاً من getDB
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/employees/me – يجيب الموظف المرتبط بالمستخدم الحالي
router.get('/me', async (req, res) => {
    try {
        const userId = req.user.id;
        const result = await query('SELECT * FROM employees WHERE user_id = $1 AND active = 1', [userId]);
        const emp = result.rows[0];
        if (!emp) return res.status(404).json({ error: 'Employee record not found' });
        res.json(emp);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch employee record' });
    }
});

// GET /api/employees?page=1&limit=15
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;
        const manager_id = req.query.manager_id;

        let where = '';
        const params = [];
        if (manager_id) {
            where = ' WHERE manager_id = $1';
            params.push(manager_id);
        }

        // استعلام العدد الإجمالي
        const totalResult = await query(`SELECT COUNT(*) as total FROM employees ${where}`, params);
        const total = parseInt(totalResult.rows[0].total);

        // استعلام البيانات مع ترقيم العناصر النائبة بشكل صحيح
        const dataParams = [...params, limit, offset];
        // نعدل where لاستخدام $1, $2 حسب عدد المعاملات
        let dataQuery = `SELECT * FROM employees ${where} ORDER BY id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        const employeesResult = await query(dataQuery, dataParams);
        const employees = employeesResult.rows;

        res.json({ employees, total, page, pages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('Error fetching employees:', err);
        res.status(500).json({ error: 'Failed to fetch employees' });
    }
});

// GET /api/employees/:id/balances
router.get('/:id/balances', async (req, res) => {
    try {
        const result = await query('SELECT * FROM employee_balances WHERE employee_id = $1', [req.params.id]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch balances' });
    }
});

// POST /api/employees
router.post('/', async (req, res) => {
    try {
        const {
            user_id, employee_code, first_name, last_name, email, phone, address,
            department, position, hire_date, contract_type, contract_end_date, manager_id,
            basic_salary, salary_type, shift_type, fingerprint_id
        } = req.body;

        if (!employee_code || !first_name || !last_name) {
            return res.status(400).json({ error: 'employee_code, first_name, last_name are required' });
        }

        // التحقق من عدم وجود كود موظف مكرر
        const existing = await query('SELECT id FROM employees WHERE employee_code = $1', [employee_code]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Employee code already exists' });
        }

        // إدراج الموظف
        const insertResult = await query(
            `INSERT INTO employees 
                (user_id, employee_code, first_name, last_name, email, phone, address, 
                department, position, hire_date, contract_type, contract_end_date, manager_id, 
                basic_salary, salary_type, shift_type, fingerprint_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
             RETURNING id`,
            [
                user_id || null, employee_code, first_name, last_name, email || '', phone || '', address || '',
                department, position, hire_date, contract_type || 'permanent', contract_end_date || null, manager_id || null,
                basic_salary, salary_type || 'monthly', shift_type, fingerprint_id || null
            ]
        );
        const employeeId = insertResult.rows[0].id;

        // إدخال الأرصدة الافتراضية
        const balances = [
            { balance_type: 'annual', total_days: 21 },
            { balance_type: 'sick', total_days: 30 },
            { balance_type: 'permission_hours', total_days: 4 },
            { balance_type: 'overtime', total_days: 0 }
        ];
        for (const b of balances) {
            await query(
                'INSERT INTO employee_balances (employee_id, balance_type, total_days) VALUES ($1, $2, $3)',
                [employeeId, b.balance_type, b.total_days]
            );
        }

        res.status(201).json({ id: employeeId });
    } catch (err) {
        console.error('Error creating employee:', err);
        if (err.code === '23505') { // PostgreSQL unique violation
            return res.status(400).json({ error: 'Employee code already exists' });
        }
        res.status(500).json({ error: 'Failed to create employee' });
    }
});

// PUT /api/employees/:id
router.put('/:id', async (req, res) => {
    try {
        const {
            user_id, employee_code, first_name, last_name, email, phone, address,
            department, position, hire_date, contract_type, contract_end_date, manager_id,
            basic_salary, salary_type, shift_type, fingerprint_id, active
        } = req.body;

        // التأكد من وجود الموظف
        const empCheck = await query('SELECT id FROM employees WHERE id = $1', [req.params.id]);
        if (empCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Employee not found' });
        }

        // التحقق من عدم تكرار كود الموظف مع موظف آخر
        const existing = await query('SELECT id FROM employees WHERE employee_code = $1 AND id != $2', [employee_code, req.params.id]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'Employee code already in use by another employee' });
        }

        // تحديث الموظف
        await query(
            `UPDATE employees SET
                user_id = $1, employee_code = $2, first_name = $3, last_name = $4, email = $5, phone = $6, address = $7,
                department = $8, position = $9, hire_date = $10, contract_type = $11, contract_end_date = $12, manager_id = $13,
                basic_salary = $14, salary_type = $15, shift_type = $16, fingerprint_id = $17, active = $18
             WHERE id = $19`,
            [
                user_id || null, employee_code, first_name, last_name, email || '', phone || '', address || '',
                department, position, hire_date, contract_type || 'permanent', contract_end_date || null, manager_id || null,
                basic_salary, salary_type || 'monthly', shift_type, fingerprint_id || null, active ?? 1, req.params.id
            ]
        );

        // تحديث الأرصدة إن وجدت
        if (req.body.balances && Array.isArray(req.body.balances)) {
            // حذف الأرصدة القديمة
            await query('DELETE FROM employee_balances WHERE employee_id = $1', [req.params.id]);
            // إدخال الأرصدة الجديدة
            const insertBal = await query(
                'INSERT INTO employee_balances (employee_id, balance_type, total_days, used_days) VALUES ($1, $2, $3, $4)',
                // لكننا سنحتاج لتكرار العملية لكل بند، لذا نستخدم حلقة
            );
            for (const b of req.body.balances) {
                await query(
                    'INSERT INTO employee_balances (employee_id, balance_type, total_days, used_days) VALUES ($1, $2, $3, $4)',
                    [req.params.id, b.balance_type, b.total_days, b.used_days]
                );
            }
        }

        res.json({ success: true });
    } catch (err) {
        console.error('Error updating employee:', err);
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Employee code already exists' });
        }
        res.status(500).json({ error: 'Failed to update employee' });
    }
});

// DELETE /api/employees/:id (تعطيل بدلاً من حذف)
router.delete('/:id', async (req, res) => {
    try {
        await query('UPDATE employees SET active = 0 WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to deactivate employee' });
    }
});

module.exports = router;