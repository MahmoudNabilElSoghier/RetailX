const express = require('express');
const router = express.Router();
const { query } = require('../db');
const { authenticate } = require('../authMiddleware');

router.use(authenticate);

// GET /api/search?q=
router.get('/', async (req, res) => {
    const q = req.query.q || '';
    if (q.length < 2) return res.json({ results: [] });

    const results = [];
    const searchTerm = `%${q}%`;

    try {
        // 1. بحث في المنتجات
        const productsResult = await query(
            'SELECT id, name, sku FROM products WHERE name LIKE $1 OR sku LIKE $1 LIMIT 5',
            [searchTerm]
        );
        productsResult.rows.forEach(p => 
            results.push({ 
                type: 'product', 
                id: p.id, 
                title: p.name, 
                subtitle: `SKU: ${p.sku}`, 
                url: 'inventoryPage' 
            })
        );

        // 2. بحث في الموظفين
        const employeesResult = await query(
            'SELECT id, first_name, last_name, employee_code FROM employees WHERE first_name LIKE $1 OR last_name LIKE $1 OR employee_code LIKE $1 LIMIT 5',
            [searchTerm]
        );
        employeesResult.rows.forEach(e => 
            results.push({ 
                type: 'employee', 
                id: e.id, 
                title: `${e.first_name} ${e.last_name}`, 
                subtitle: `Code: ${e.employee_code}`, 
                url: 'employeesPage' 
            })
        );

        // 3. بحث في العملاء
        const customersResult = await query(
            'SELECT id, name, phone FROM customers WHERE name LIKE $1 OR phone LIKE $1 LIMIT 5',
            [searchTerm]
        );
        customersResult.rows.forEach(c => 
            results.push({ 
                type: 'customer', 
                id: c.id, 
                title: c.name, 
                subtitle: `Phone: ${c.phone || 'N/A'}`, 
                url: 'customersPage' 
            })
        );

        // 4. بحث في الفواتير (sales)
        const invoicesResult = await query(
            'SELECT id, date, customer FROM sales WHERE id LIKE $1 LIMIT 5',
            [searchTerm]
        );
        invoicesResult.rows.forEach(inv => 
            results.push({ 
                type: 'invoice', 
                id: inv.id, 
                title: inv.id, 
                subtitle: `${inv.date} - ${inv.customer}`, 
                url: 'salesPage' 
            })
        );

        // إرجاع أول 15 نتيجة (للتأكد من الحد)
        res.json({ results: results.slice(0, 15) });

    } catch (err) {
        console.error('Search error:', err);
        res.status(500).json({ error: 'Search failed' });
    }
});

module.exports = router;