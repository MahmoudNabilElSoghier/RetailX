// server.js - Main entry point
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initDB } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// تحميل الـ cron (لا يحتاج انتظار)
require('./cron/attendanceSync');

// Middleware
app.use(cors());
app.use(express.json());

// تقديم الملفات الثابتة
app.use('/uploads', express.static('uploads'));
app.use(express.static('../frontend'));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/suppliers', require('./routes/suppliers'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/activity', require('./routes/activity'));
app.use('/api/backup', require('./routes/backup'));
app.use('/api/users', require('./routes/users'));
app.use('/api/supplier-documents', require('./routes/supplierDocuments'));
app.use('/api/employee-documents', require('./routes/employeeDocuments'));
app.use('/files', require('./routes/fileView'));
app.use('/api/shifts', require('./routes/shifts'));
app.use('/api/employees', require('./routes/employees'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/devices', require('./routes/devices'));
app.use('/api/payroll', require('./routes/payroll'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/stock-movements', require('./routes/stockMovements'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/overtime', require('./routes/overtime'));
app.use('/api/hr-dashboard', require('./routes/hrDashboard'));
app.use('/api/search', require('./routes/search'));

// تهيئة قاعدة البيانات ثم بدء الخادم
(async () => {
    try {
        await initDB(); // انتظر حتى تكتمل التهيئة
        app.listen(PORT, () => {
            console.log(`✅ RetailX API running on port ${PORT}`);
        });
    } catch (err) {
        console.error('❌ Failed to initialize database:', err);
        process.exit(1);
    }
})();