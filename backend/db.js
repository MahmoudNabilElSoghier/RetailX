// db.js - PostgreSQL setup, migrations & seeding (Organized)
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// ==================== CONFIG ====================
let pool = null;

function getPool() {
    if (pool) return pool;
    pool = new Pool({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432'),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        max: parseInt(process.env.DB_MAX_POOL || '20'),
        idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '30000'),
    });
    return pool;
}

async function query(sql, params = []) {
    const client = await getPool().connect();
    try {
        const res = await client.query(sql, params);
        return res;
    } finally {
        client.release();
    }
}

// ==================== INITIALIZATION ====================
async function initDB() {
    const pool = getPool();

    console.log('🔄 Running database setup & migrations...');

    // ---------- 1. إنشاء الجداول الأساسية ----------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user',
            status TEXT DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_login TEXT,
            branch TEXT
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS suppliers (
            id SERIAL PRIMARY KEY,
            supplier_code TEXT,
            name TEXT NOT NULL,
            contact TEXT,
            email TEXT,
            phone TEXT,
            productsSuppliedList TEXT,
            leadTime INTEGER DEFAULT 5,
            addedDate TEXT,
            address1 TEXT,
            address2 TEXT,
            website TEXT,
            payment_terms TEXT
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS customers (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT,
            phone TEXT,
            address TEXT,
            notes TEXT,
            total_purchases DECIMAL(10,2) DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS request_types (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            is_paid INTEGER DEFAULT 1,
            deduction_percent DECIMAL(10,2) DEFAULT 0,
            max_days_per_year INTEGER DEFAULT 30
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS devices (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            ip_address TEXT NOT NULL,
            port INTEGER DEFAULT 4370,
            location TEXT,
            active INTEGER DEFAULT 1
        )
    `);

    // ---------- 2. جداول المخزون والمنتجات (بعد التطوير) ----------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS categories (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS product_templates (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS locations (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            type TEXT DEFAULT 'warehouse',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS sizes (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS colors (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ---------- 3. جدول المنتجات الرئيسي (مع دعم الفئات) ----------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
            id SERIAL PRIMARY KEY,
            sku TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT,
            category_id INTEGER REFERENCES categories(id),
            quantity INTEGER DEFAULT 0,
            reorderLevel INTEGER DEFAULT 5,
            price DECIMAL(10,2) DEFAULT 0,
            purchase_price DECIMAL(10,2) DEFAULT 0,
            total_cost DECIMAL(10,2) DEFAULT 0,
            supplier_id INTEGER REFERENCES suppliers(id),
            description TEXT,
            image TEXT,
            location TEXT,
            location_id INTEGER REFERENCES locations(id),
            size_id INTEGER REFERENCES sizes(id),
            color_id INTEGER REFERENCES colors(id),
            template_id INTEGER REFERENCES product_templates(id),
            has_expiry BOOLEAN DEFAULT FALSE,
            expiry_date TEXT,
            received_date TEXT,
            active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ---------- 4. ترحيل البيانات (Migration) ----------
    console.log('🔄 Migrating existing categories to new table...');

    await pool.query(`
        INSERT INTO categories (name)
        SELECT DISTINCT category
        FROM products
        WHERE category IS NOT NULL AND category != ''
        ON CONFLICT (name) DO NOTHING
    `);

    await pool.query(`
        UPDATE products
        SET category_id = categories.id
        FROM categories
        WHERE products.category = categories.name
        AND products.category_id IS NULL
    `);

    // ---------- 5. باقي جداول النظام (HR, Transactions, Documents) ----------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS employees (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id),
            employee_code TEXT UNIQUE NOT NULL,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            department TEXT,
            position TEXT,
            hire_date TEXT,
            basic_salary DECIMAL(10,2) DEFAULT 0,
            shift_type TEXT DEFAULT 'morning',
            fingerprint_id INTEGER,
            active INTEGER DEFAULT 1,
            hourly_rate DECIMAL(10,2) DEFAULT 0,
            vacation_balance INTEGER DEFAULT 21,
            salary_type TEXT DEFAULT 'monthly',
            email TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            address TEXT DEFAULT '',
            contract_type TEXT DEFAULT 'permanent',
            manager_id INTEGER REFERENCES employees(id),
            contract_end_date TEXT DEFAULT ''
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS shifts (
            id SERIAL PRIMARY KEY,
            cashier_name TEXT NOT NULL,
            branch TEXT DEFAULT 'Main Branch',
            department TEXT DEFAULT 'General',
            start_time TEXT NOT NULL,
            end_time TEXT,
            status TEXT DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS supplier_documents (
            id SERIAL PRIMARY KEY,
            supplier_id INTEGER REFERENCES suppliers(id),
            document_type TEXT,
            document_number TEXT,
            file_path TEXT,
            issue_date TEXT,
            expiry_date TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS sales (
            id TEXT PRIMARY KEY,
            date TEXT NOT NULL,
            customer TEXT,
            items INTEGER,
            total DECIMAL(10,2),
            status TEXT DEFAULT 'Completed',
            cashier TEXT,
            productId INTEGER REFERENCES products(id) ON DELETE CASCADE,
            category TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            discount_percent DECIMAL(10,2) DEFAULT 0,
            tax_percent DECIMAL(10,2) DEFAULT 0,
            customer_id INTEGER REFERENCES customers(id)
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS activity (
            id SERIAL PRIMARY KEY,
            type TEXT,
            message TEXT,
            time TEXT,
            user_id INTEGER REFERENCES users(id),
            user_name TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS attendance (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES employees(id),
            punch_time TEXT NOT NULL,
            punch_type INTEGER NOT NULL,
            device_id INTEGER,
            sync_status TEXT DEFAULT 'manual',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS payroll (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES employees(id),
            month TEXT NOT NULL,
            basic_salary DECIMAL(10,2),
            deductions DECIMAL(10,2) DEFAULT 0,
            bonuses DECIMAL(10,2) DEFAULT 0,
            overtime_hours DECIMAL(10,2) DEFAULT 0,
            net_salary DECIMAL(10,2),
            status TEXT DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS employee_documents (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER REFERENCES employees(id),
            document_type TEXT,
            document_number TEXT,
            file_path TEXT,
            issue_date TEXT,
            expiry_date TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS alerts (
            id SERIAL PRIMARY KEY,
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT,
            related_id INTEGER,
            related_type TEXT,
            status TEXT DEFAULT 'new',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS stock_movements (
            id SERIAL PRIMARY KEY,
            product_id INTEGER NOT NULL REFERENCES products(id),
            type TEXT NOT NULL,
            quantity_change INTEGER NOT NULL,
            reason TEXT,
            user_id INTEGER,
            user_name TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS requests (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES employees(id),
            request_type_id INTEGER REFERENCES request_types(id),
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            duration TEXT,
            recurring INTEGER DEFAULT 0,
            comment TEXT,
            attachment TEXT,
            status TEXT DEFAULT 'pending',
            manager_id INTEGER,
            hr_id INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS overtime (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES employees(id),
            date TEXT NOT NULL,
            current_month TEXT NOT NULL,
            total_hours DECIMAL(10,2) DEFAULT 0,
            status TEXT DEFAULT 'pending',
            manager_id INTEGER,
            hr_id INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS employee_balances (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES employees(id),
            balance_type TEXT NOT NULL,
            total_days DECIMAL(10,2) DEFAULT 0,
            used_days DECIMAL(10,2) DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ---------- 6. البيانات الافتراضية (Seeding) ----------
    console.log('🔄 Seeding default data...');

    const adminCheck = await pool.query('SELECT id FROM users WHERE email = $1', ['admin@retailx.com']);
    if (adminCheck.rows.length === 0) {
        const hash = bcrypt.hashSync('admin123', 10);
        const insertUser = await pool.query(
            `INSERT INTO users (name, email, password, role, status) 
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            ['Administrator', 'admin@retailx.com', hash, 'administrator', 'active']
        );
        const adminUserId = insertUser.rows[0].id;
        const empCheck = await pool.query('SELECT id FROM employees WHERE user_id = $1', [adminUserId]);
        if (empCheck.rows.length === 0) {
            await pool.query(
                `INSERT INTO employees (user_id, employee_code, first_name, last_name, department, position, basic_salary, salary_type)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [adminUserId, 'ADMIN001', 'System', 'Administrator', 'Management', 'Administrator', 0, 'monthly']
            );
        }
    }

    const countTypes = await pool.query('SELECT COUNT(*) as cnt FROM request_types');
    if (parseInt(countTypes.rows[0].cnt) === 0) {
        const requestTypes = [
            { name: 'إجازة سنوية', is_paid: 1, max_days: 21 },
            { name: 'إجازة زواج', is_paid: 1, max_days: 3 },
            { name: 'اجازة عارضة', is_paid: 1, max_days: 6 },
            { name: 'الإجازات المرضية 75%', is_paid: 1, max_days: 30 },
            { name: 'إجازة الحج', is_paid: 0, max_days: 30 },
            { name: 'غياب بأذن', is_paid: 0, max_days: 0 },
            { name: 'إصابة العمل', is_paid: 1, max_days: 30 },
            { name: 'إجازة وفاة', is_paid: 1, max_days: 3 },
            { name: 'إذن', is_paid: 0, max_days: 0 },
            { name: 'إجازة مرضية مدفوعة الأجر', is_paid: 1, max_days: 30 },
            { name: 'إجازة رياضية', is_paid: 1, max_days: 7 },
            { name: 'أذن نصف يوم من الرصيد', is_paid: 1, max_days: 0 },
            { name: 'أذن ربع يوم من الرصيد', is_paid: 1, max_days: 0 },
            { name: 'غياب بدون أذن', is_paid: 0, max_days: 0 },
            { name: 'Sick Leave 85%', is_paid: 1, max_days: 30 },
            { name: 'استدعاء للتجنيد', is_paid: 1, max_days: 30 },
            { name: 'اذن المغتربين', is_paid: 1, max_days: 30 },
            { name: 'اذن ربع يوم من الراتب', is_paid: 0, max_days: 0 },
            { name: 'اذن نصف يوم من الراتب', is_paid: 0, max_days: 0 },
            { name: 'Paternity Leave', is_paid: 1, max_days: 3 },
            { name: 'Exam Leave', is_paid: 1, max_days: 14 }
        ];
        for (const t of requestTypes) {
            await pool.query(
                `INSERT INTO request_types (name, is_paid, max_days_per_year) VALUES ($1, $2, $3)`,
                [t.name, t.is_paid, t.max_days]
            );
        }
    }

    console.log('✅ PostgreSQL Database initialized, migrated & seeded successfully.');
}

module.exports = { getPool, query, initDB };