const { query } = require('../db');

// توليد تنبيهات المخزون المنخفض والمنعدم
async function generateProductAlerts() {
    try {
        // 1. تنبيهات المخزون المنخفض
        const lowStockResult = await query(
            "SELECT * FROM products WHERE quantity > 0 AND quantity <= reorderLevel AND active = 1"
        );
        for (const p of lowStockResult.rows) {
            const title = `Low Stock: ${p.name}`;
            const message = `Product "${p.name}" (SKU: ${p.sku}) has only ${p.quantity} units (reorder level: ${p.reorderLevel}).`;
            const existsResult = await query(
                "SELECT id FROM alerts WHERE related_id = $1 AND related_type = 'product' AND type = 'low_stock' AND date(created_at) = CURRENT_DATE",
                [p.id]
            );
            if (existsResult.rows.length === 0) {
                await query(
                    "INSERT INTO alerts (type, title, message, related_id, related_type) VALUES ('low_stock', $1, $2, $3, 'product')",
                    [title, message, p.id]
                );
            }
        }

        // 2. تنبيهات نفاد المخزون
        const outOfStockResult = await query(
            "SELECT * FROM products WHERE quantity = 0 AND active = 1"
        );
        for (const p of outOfStockResult.rows) {
            const title = `Out of Stock: ${p.name}`;
            const message = `Product "${p.name}" (SKU: ${p.sku}) is completely out of stock.`;
            const existsResult = await query(
                "SELECT id FROM alerts WHERE related_id = $1 AND related_type = 'product' AND type = 'out_of_stock' AND date(created_at) = CURRENT_DATE",
                [p.id]
            );
            if (existsResult.rows.length === 0) {
                await query(
                    "INSERT INTO alerts (type, title, message, related_id, related_type) VALUES ('out_of_stock', $1, $2, $3, 'product')",
                    [title, message, p.id]
                );
            }
        }
    } catch (err) {
        console.error('Error generating product alerts:', err);
    }
}

// الدالة الرئيسية لتوليد جميع التنبيهات
async function generateAlerts() {
    try {
        const today = new Date();
        const checkDays = [30, 7, 1]; // قبل بـ 30، 7، 1 يوم

        // 1. فحص عقود الموظفين
        const employeesResult = await query(
            "SELECT * FROM employees WHERE active = 1 AND contract_type != 'permanent' AND contract_end_date IS NOT NULL AND contract_end_date != ''"
        );
        for (const emp of employeesResult.rows) {
            const endDate = new Date(emp.contract_end_date);
            if (isNaN(endDate)) continue;
            const daysLeft = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
            if (checkDays.includes(daysLeft) || daysLeft < 0) {
                const title = `Contract Expiring: ${emp.first_name} ${emp.last_name}`;
                const message = `Employee ${emp.employee_code} contract of type ${emp.contract_type} ends on ${emp.contract_end_date} (${daysLeft} days left).`;
                const existsResult = await query(
                    "SELECT id FROM alerts WHERE related_id = $1 AND related_type = 'employee' AND title = $2 AND date(created_at) = CURRENT_DATE",
                    [emp.id, title]
                );
                if (existsResult.rows.length === 0) {
                    await query(
                        "INSERT INTO alerts (type, title, message, related_id, related_type) VALUES ('contract', $1, $2, $3, 'employee')",
                        [title, message, emp.id]
                    );
                }
            }
        }

        // 2. فحص مستندات الموظفين
        const empDocsResult = await query(`
            SELECT ed.*, e.first_name, e.last_name 
            FROM employee_documents ed 
            JOIN employees e ON ed.employee_id = e.id 
            WHERE ed.expiry_date IS NOT NULL AND ed.expiry_date != ''
        `);
        for (const doc of empDocsResult.rows) {
            const expDate = new Date(doc.expiry_date);
            if (isNaN(expDate)) continue;
            const daysLeft = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
            if (checkDays.includes(daysLeft) || daysLeft < 0) {
                const title = `Employee Document Expiring: ${doc.first_name} ${doc.last_name}`;
                const message = `Document type "${doc.document_type}" expires on ${doc.expiry_date} (${daysLeft} days left).`;
                const existsResult = await query(
                    "SELECT id FROM alerts WHERE related_id = $1 AND related_type = 'employee_document' AND title = $2 AND date(created_at) = CURRENT_DATE",
                    [doc.id, title]
                );
                if (existsResult.rows.length === 0) {
                    await query(
                        "INSERT INTO alerts (type, title, message, related_id, related_type) VALUES ('document', $1, $2, $3, 'employee_document')",
                        [title, message, doc.id]
                    );
                }
            }
        }

        // 3. فحص مستندات الموردين
        const supDocsResult = await query(`
            SELECT sd.*, s.name 
            FROM supplier_documents sd 
            JOIN suppliers s ON sd.supplier_id = s.id 
            WHERE sd.expiry_date IS NOT NULL AND sd.expiry_date != ''
        `);
        for (const doc of supDocsResult.rows) {
            const expDate = new Date(doc.expiry_date);
            if (isNaN(expDate)) continue;
            const daysLeft = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
            if (checkDays.includes(daysLeft) || daysLeft < 0) {
                const title = `Supplier Document Expiring: ${doc.name}`;
                const message = `Document type "${doc.document_type}" for supplier "${doc.name}" expires on ${doc.expiry_date} (${daysLeft} days left).`;
                const existsResult = await query(
                    "SELECT id FROM alerts WHERE related_id = $1 AND related_type = 'supplier_document' AND title = $2 AND date(created_at) = CURRENT_DATE",
                    [doc.id, title]
                );
                if (existsResult.rows.length === 0) {
                    await query(
                        "INSERT INTO alerts (type, title, message, related_id, related_type) VALUES ('supplier_document', $1, $2, $3, 'supplier_document')",
                        [title, message, doc.id]
                    );
                }
            }
        }

        // توليد تنبيهات المنتجات
        await generateProductAlerts();

        console.log('Alert generation completed.');
    } catch (err) {
        console.error('Error generating alerts:', err);
    }
}

module.exports = { generateAlerts };