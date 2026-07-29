const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/payroll?month=YYYY-MM
router.get('/', async (req, res) => {
    try {
        const month = req.query.month;
        let sql = `SELECT p.*, e.first_name, e.last_name, e.employee_code 
                   FROM payroll p 
                   JOIN employees e ON p.employee_id = e.id`;
        const params = [];
        if (month) {
            sql += ' WHERE p.month = $1';
            params.push(month);
        }
        sql += ' ORDER BY p.id';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching payroll:', err);
        res.status(500).json({ error: 'Failed to fetch payroll' });
    }
});

// POST /api/payroll/calculate – حساب مرتبات شهر معين
router.post('/calculate', async (req, res) => {
    try {
        const { month } = req.body; // YYYY-MM
        if (!month) return res.status(400).json({ error: 'month is required' });

        // جلب جميع الموظفين النشطين
        const employeesResult = await query('SELECT * FROM employees WHERE active = 1');
        const employees = employeesResult.rows;

        let created = 0;
        const [year, monthNum] = month.split('-').map(Number);
        const daysInMonth = new Date(year, monthNum, 0).getDate();

        for (const emp of employees) {
            // التحقق من عدم وجود راتب لهذا الشهر مسبقاً
            const existsResult = await query('SELECT id FROM payroll WHERE employee_id = $1 AND month = $2', [emp.id, month]);
            if (existsResult.rows.length > 0) continue;

            // جلب سجلات الحضور لهذا الموظف في هذا الشهر
            const attendanceResult = await query(
                `SELECT punch_time, punch_type FROM attendance
                 WHERE employee_id = $1 AND punch_time LIKE $2
                 ORDER BY punch_time`,
                [emp.id, month + '%']
            );
            const attendance = attendanceResult.rows;

            let totalMinutes = 0;
            let lastIn = null;
            const daysPresentSet = new Set();

            for (const a of attendance) {
                const time = new Date(a.punch_time);
                const day = time.toISOString().split('T')[0];
                if (a.punch_type == 0) { // دخول
                    lastIn = time;
                } else if (a.punch_type == 1 && lastIn && lastIn.toISOString().split('T')[0] === day) {
                    // خروج في نفس اليوم
                    totalMinutes += (time - lastIn) / 60000;
                    lastIn = null;
                    daysPresentSet.add(day);
                }
            }

            const daysPresent = daysPresentSet.size;
            const hoursWorked = totalMinutes / 60;
            let netSalary = 0;

            switch (emp.salary_type) {
                case 'monthly':
                    netSalary = (emp.basic_salary / daysInMonth) * daysPresent;
                    break;
                case 'weekly':
                    // افترض 6 أيام في الأسبوع
                    netSalary = (emp.basic_salary / 6) * Math.min(daysPresent, 6);
                    break;
                case 'daily':
                    netSalary = emp.basic_salary * daysPresent;
                    break;
                case 'hourly':
                    netSalary = emp.basic_salary * hoursWorked;
                    break;
                default:
                    netSalary = emp.basic_salary;
            }

            // إدراج سجل الراتب
            await query(
                `INSERT INTO payroll (employee_id, month, basic_salary, deductions, bonuses, overtime_hours, net_salary, status)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                    emp.id,
                    month,
                    emp.basic_salary,
                    0, // deductions
                    0, // bonuses
                    Math.round(hoursWorked * 100) / 100,
                    Math.round(netSalary * 100) / 100,
                    'pending'
                ]
            );
            created++;
        }

        res.json({ success: true, created });
    } catch (err) {
        console.error('Error calculating payroll:', err);
        res.status(500).json({ error: 'Failed to calculate payroll' });
    }
});

// PATCH /api/payroll/:id/status – تغيير الحالة
router.patch('/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        await query('UPDATE payroll SET status = $1 WHERE id = $2', [status, req.params.id]);
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating payroll status:', err);
        res.status(500).json({ error: 'Failed to update status' });
    }
});

// PUT /api/payroll/:id – تعديل يدوي
router.put('/:id', async (req, res) => {
    try {
        const { deductions, bonuses, overtime_hours, net_salary } = req.body;
        await query(
            'UPDATE payroll SET deductions = $1, bonuses = $2, overtime_hours = $3, net_salary = $4 WHERE id = $5',
            [deductions, bonuses, overtime_hours, net_salary, req.params.id]
        );
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating payroll:', err);
        res.status(500).json({ error: 'Failed to update payroll' });
    }
});

module.exports = router;