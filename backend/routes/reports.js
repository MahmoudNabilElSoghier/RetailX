// routes/reports.js
const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');
const jspdf = require('jspdf');
require('jspdf-autotable');

const router = express.Router();
router.use(authenticate);

// GET /api/reports/:type
router.get('/:type', async (req, res) => {
    try {
        const db = query; // نستخدم query مباشرة
        const { type } = req.params;
        let result;

        switch (type) {
            case 'stock':
                result = await query('SELECT name, sku, quantity, price FROM products ORDER BY name');
                break;
            case 'lowstock':
                result = await query('SELECT name, quantity, reorderLevel FROM products WHERE quantity <= reorderLevel');
                break;
            case 'sales':
                result = await query('SELECT * FROM sales ORDER BY created_at DESC');
                break;
            case 'value':
                result = await query('SELECT name, quantity, price, (quantity * price) as totalValue FROM products');
                break;
            default:
                return res.status(400).json({ error: 'Unknown report type' });
        }
        res.json(result.rows);
    } catch (err) {
        console.error('Report error:', err);
        res.status(500).json({ error: 'Failed to generate report' });
    }
});

// GET /api/reports/attendance?month=YYYY-MM&format=pdf|csv
router.get('/attendance', async (req, res) => {
    try {
        const month = req.query.month || new Date().toISOString().slice(0, 7);
        const format = req.query.format || 'csv';

        // جلب جميع الموظفين النشطين
        const employeesResult = await query('SELECT id, first_name, last_name, employee_code FROM employees WHERE active = 1');
        const employees = employeesResult.rows;

        const [year, monthNum] = month.split('-').map(Number);
        const daysInMonth = new Date(year, monthNum, 0).getDate();

        // حساب الحضور لكل موظف
        const reportRows = [];
        for (const emp of employees) {
            const attendanceResult = await query(
                `SELECT punch_time, punch_type FROM attendance 
                 WHERE employee_id = $1 AND punch_time LIKE $2 
                 ORDER BY punch_time`,
                [emp.id, month + '%']
            );
            const attendance = attendanceResult.rows;
            const daysPresentSet = new Set();
            attendance.forEach(a => {
                const day = a.punch_time.split('T')[0];
                daysPresentSet.add(day);
            });
            const daysPresent = daysPresentSet.size;
            const daysAbsent = daysInMonth - daysPresent;
            reportRows.push({
                name: `${emp.first_name} ${emp.last_name}`,
                code: emp.employee_code,
                present: daysPresent,
                absent: daysAbsent
            });
        }

        // تصدير حسب التنسيق
        if (format === 'pdf') {
            const doc = new jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            doc.setFontSize(16);
            doc.text(`Attendance Report - ${month}`, 14, 20);
            const rows = reportRows.map(r => [r.name, r.code, r.present, r.absent]);
            doc.autoTable({
                head: [['Employee', 'Code', 'Present', 'Absent']],
                body: rows,
                startY: 30
            });
            const pdfBuffer = doc.output('arraybuffer');
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename=attendance_${month}.pdf`);
            res.send(Buffer.from(pdfBuffer));
        } else {
            // CSV with BOM for Excel
            let csv = '\uFEFFsep=;\nEmployee;Code;Present;Absent\n';
            reportRows.forEach(r => {
                csv += `"${r.name}";"${r.code}";${r.present};${r.absent}\n`;
            });
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename=attendance_${month}.csv`);
            res.send(csv);
        }
    } catch (err) {
        console.error('Attendance report error:', err);
        res.status(500).json({ error: 'Failed to generate attendance report' });
    }
});

// GET /api/reports/payroll?month=YYYY-MM&format=pdf|csv
router.get('/payroll', async (req, res) => {
    try {
        const month = req.query.month || new Date().toISOString().slice(0, 7);
        const format = req.query.format || 'csv';

        const result = await query(`
            SELECT p.*, e.first_name, e.last_name, e.employee_code
            FROM payroll p
            JOIN employees e ON p.employee_id = e.id
            WHERE p.month = $1
            ORDER BY e.first_name
        `, [month]);

        const rows = result.rows;
        const reportRows = rows.map(r => ({
            name: `${r.first_name} ${r.last_name}`,
            code: r.employee_code,
            basic: r.basic_salary,
            deductions: r.deductions,
            bonuses: r.bonuses,
            overtime: r.overtime_hours,
            net: r.net_salary
        }));

        if (format === 'pdf') {
            const doc = new jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            doc.setFontSize(16);
            doc.text(`Payroll Report - ${month}`, 14, 20);
            const tableRows = reportRows.map(r => [r.name, r.code, r.basic, r.deductions, r.bonuses, r.overtime, r.net]);
            doc.autoTable({
                head: [['Employee', 'Code', 'Basic', 'Deductions', 'Bonuses', 'Overtime', 'Net']],
                body: tableRows,
                startY: 30
            });
            const pdfBuffer = doc.output('arraybuffer');
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename=payroll_${month}.pdf`);
            res.send(Buffer.from(pdfBuffer));
        } else {
            let csv = '\uFEFFsep=;\nEmployee;Code;Basic;Deductions;Bonuses;Overtime;Net\n';
            reportRows.forEach(r => {
                csv += `"${r.name}";"${r.code}";${r.basic};${r.deductions};${r.bonuses};${r.overtime};${r.net}\n`;
            });
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename=payroll_${month}.csv`);
            res.send(csv);
        }
    } catch (err) {
        console.error('Payroll report error:', err);
        res.status(500).json({ error: 'Failed to generate payroll report' });
    }
});

module.exports = router;