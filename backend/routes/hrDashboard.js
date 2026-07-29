const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

router.get('/stats', async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];

        // إجمالي الموظفين النشطين
        const totalEmployeesResult = await query('SELECT COUNT(*) as total FROM employees WHERE active = 1');
        const totalEmployees = parseInt(totalEmployeesResult.rows[0].total);

        // الطلبات المعلقة (pending + manager_approved)
        const pendingRequestsResult = await query(
            `SELECT COUNT(*) as total FROM requests WHERE status = 'pending' OR status = 'manager_approved'`
        );
        const pendingRequests = parseInt(pendingRequestsResult.rows[0].total);

        // الحضور اليومي (عدد الموظفين الذين سجلوا حضوراً اليوم)
        const todayAttResult = await query(
            `SELECT COUNT(DISTINCT employee_id) as total FROM attendance WHERE punch_time LIKE $1`,
            [today + '%']
        );
        const todayAttendance = parseInt(todayAttResult.rows[0].total);

        // العقود المنتهية (تاريخ الانتهاء <= اليوم)
        const expiringContractsResult = await query(
            `SELECT COUNT(*) as total FROM employees 
             WHERE active = 1 
               AND contract_end_date IS NOT NULL 
               AND contract_end_date != '' 
               AND contract_end_date <= $1`,
            [today]
        );
        const expiringContracts = parseInt(expiringContractsResult.rows[0].total);

        res.json({
            totalEmployees,
            pendingRequests,
            todayAttendance,
            expiringContracts,
            // يمكن إضافة المزيد من الإحصائيات هنا
        });
    } catch (err) {
        console.error('Error fetching HR dashboard stats:', err);
        res.status(500).json({ error: 'Failed to fetch dashboard stats' });
    }
});

module.exports = router;