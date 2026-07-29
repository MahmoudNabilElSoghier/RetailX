// customers.js - Customer Management
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('addNewCustomer').onclick = () => {
        document.getElementById('customerModalTitle').innerText = 'Add Customer';
        document.getElementById('editCustomerId').value = '';
        document.getElementById('custName').value = '';
        document.getElementById('custEmail').value = '';
        document.getElementById('custPhone').value = '';
        document.getElementById('custAddress').value = '';
        document.getElementById('custNotes').value = '';
        document.getElementById('customerModal').classList.add('active');
    };

    document.getElementById('saveCustomer').onclick = async () => {
        const id = document.getElementById('editCustomerId').value;
        const data = {
            name: document.getElementById('custName').value,
            email: document.getElementById('custEmail').value,
            phone: document.getElementById('custPhone').value,
            address: document.getElementById('custAddress').value,
            notes: document.getElementById('custNotes').value
        };
        if (!data.name) return showToast('Name is required', 'error');
        const method = id ? 'PUT' : 'POST';
        const url = id ? `/api/customers/${id}` : '/api/customers';
        try {
            const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` }, body: JSON.stringify(data) });
            if (!res.ok) throw new Error((await res.json()).error);
            document.getElementById('customerModal').classList.remove('active');
            loadCustomers();
            showToast('Customer saved!', 'success');
        } catch (err) { showToast(err.message, 'error'); }
    };

    if (appState.isAuthenticated) loadCustomers();
});

async function loadCustomers() {
    const res = await fetch('/api/customers?limit=999', { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
	if (!data.customers || !Array.isArray(data.customers)) {
		console.warn('Invalid customers data');
		return;
	}
    const tbody = document.getElementById('customersTable');
    tbody.innerHTML = data.customers.map((c, i) => `
        <tr>
            <td>${i+1}</td>
            <td>${c.name}</td>
            <td>${c.email || '-'}</td>
            <td>${c.phone || '-'}</td>
            <td>${formatPrice(c.total_purchases || 0)}</td>
            <td>
                <button class="btn btn-sm btn-warning" onclick="editCustomer(${c.id})"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteCustomer(${c.id})"><i class="fas fa-trash"></i></button>
                <button class="btn btn-sm btn-info" onclick="viewCustomerSales(${c.id}, '${c.name}')"><i class="fas fa-eye"></i> <span data-translate="viewSalesBtn">View Sales</span></button>
            </td>
        </tr>
    `).join('');
}

async function editCustomer(id) {
    const res = await fetch('/api/customers?limit=999', { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
    const c = data.customers.find(c => c.id == id);
    if (!c) return;
    document.getElementById('customerModalTitle').innerText = 'Edit Customer';
    document.getElementById('editCustomerId').value = c.id;
    document.getElementById('custName').value = c.name;
    document.getElementById('custEmail').value = c.email || '';
    document.getElementById('custPhone').value = c.phone || '';
    document.getElementById('custAddress').value = c.address || '';
    document.getElementById('custNotes').value = c.notes || '';
    document.getElementById('customerModal').classList.add('active');
}

async function deleteCustomer(id) {
    if (!confirm('Delete this customer?')) return;
    await fetch(`/api/customers/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${appState.token}` } });
    loadCustomers();
}

async function viewCustomerSales(customerId, customerName) {
    document.getElementById('cashierSalesModalTitle').innerText = `Sales of ${customerName}`;
    document.getElementById('cashierSalesContent').innerHTML = '<p style="text-align:center;">Loading...</p>';
    document.getElementById('cashierSalesModal').classList.add('active');

    const res = await fetch(`/api/sales?customer_id=${customerId}&limit=999`, {
        headers: { 'Authorization': `Bearer ${appState.token}` }
    });
    const data = await res.json();
    const grouped = groupSales(data.sales); // موجودة في sales.js

    let html = '';
	if (grouped.length === 0) {
		html = '<p style="text-align:center;">No sales found for this customer.</p>';
	} else {
		html = `<table class="inventory-table">
			<thead><tr><th>ID</th><th>Date</th><th>Items</th><th>Total</th><th>Cashier</th></tr></thead>
			<tbody>`;
		grouped.forEach(g => {
			html += `<tr><td>${g.id}</td><td>${g.date}</td><td>${g.items}</td><td>${formatPrice(g.total)}</td><td>${g.cashier || '-'}</td></tr>`;
		});
		html += '</tbody></table>';
	}
	document.getElementById('cashierSalesContent').innerHTML = html;
}