// payroll.js - Payroll Management
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('calculatePayroll').onclick = async () => {
        const month = document.getElementById('payrollMonth').value;
        if (!month) return showToast('Select month', 'error');
        const btn = document.getElementById('calculatePayroll');
        setButtonLoading(btn, 'Calculating...');
        try {
            const res = await fetch('/api/payroll/calculate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
                body: JSON.stringify({ month })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Calculation failed');
            showToast(`Calculated for ${data.created} employees`, 'success');
            loadPayroll();
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            resetButton(btn);
        }
    };
    
    document.getElementById('exportPayroll').onclick = () => {
        const month = document.getElementById('payrollMonth').value;
        exportPayrollCSV(month);
    };

    document.getElementById('savePayrollChanges').onclick = async () => {
        const id = document.getElementById('editPayrollId').value;
        const deductions = parseFloat(document.getElementById('editDeductions').value) || 0;
        const bonuses = parseFloat(document.getElementById('editBonuses').value) || 0;
        const overtime = parseFloat(document.getElementById('editOvertime').value) || 0;
        // إعادة حساب الصافي بناءً على التعديلات
        const currentRow = document.querySelector(`#payrollTable tr[data-id="${id}"]`);
        const basicSalary = parseFloat(currentRow?.dataset?.salary || 0);
        const netSalary = basicSalary - deductions + bonuses + (overtime * 10); // مثال: 10 دولار/ساعة
        await updatePayroll(id, { deductions, bonuses, overtime_hours: overtime, net_salary: Math.max(0, netSalary) });
        document.getElementById('editPayrollModal').classList.remove('active');
        loadPayroll();
    };

    document.getElementById('payrollMonth').value = new Date().toISOString().slice(0,7);
    if (appState.isAuthenticated) loadPayroll();
});

async function loadPayroll() {
    const month = document.getElementById('payrollMonth').value;
    const params = month ? `?month=${month}` : '';
    const res = await fetch(`/api/payroll${params}`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const rows = await res.json();
	if (!Array.isArray(rows)) {
		console.warn('Invalid payroll data');
		return;
	}
    const tbody = document.getElementById('payrollTable');
    
    // حساب الإحصائيات
    let totalNet = 0, pending = 0, approved = 0;
    rows.forEach(r => {
        totalNet += r.net_salary;
        if (r.status === 'pending') pending++;
        if (r.status === 'approved') approved++;
    });
    document.getElementById('payrollEmpCount').innerText = rows.length;
    document.getElementById('payrollTotalNet').innerText = formatPrice(totalNet);
    document.getElementById('payrollPendingCount').innerText = pending;
    document.getElementById('payrollApprovedCount').innerText = approved;

    tbody.innerHTML = rows.map((r, i) => `
        <tr data-id="${r.id}" data-salary="${r.basic_salary}">
            <td>${i+1}</td>
            <td>${r.first_name} ${r.last_name}</td>
            <td>${r.month}</td>
            <td>${formatPrice(r.basic_salary)}</td>
            <td>${formatPrice(r.deductions)}</td>
            <td>${formatPrice(r.bonuses)}</td>
            <td>${r.overtime_hours}h</td>
            <td>${formatPrice(r.net_salary)}</td>
            <td><span style="color:${r.status === 'approved' ? 'var(--secondary)' : 'var(--warning)'};">${r.status}</span></td>
            <td>
                ${r.status !== 'approved' ? `<button class="btn btn-sm btn-warning" onclick="openEditPayroll(${r.id})">Edit</button>` : ''}
                ${r.status === 'pending' ? `<button class="btn btn-sm btn-success" onclick="changePayrollStatus(${r.id}, 'approved')">Approve</button>` : ''}
            </td>
        </tr>
    `).join('');
}

function openEditPayroll(id) {
    const row = document.querySelector(`#payrollTable tr[data-id="${id}"]`);
    if (!row) return;
    const cells = row.querySelectorAll('td');
    document.getElementById('editPayrollId').value = id;
    document.getElementById('editDeductions').value = parseFloat(cells[4].innerText.replace(/[^0-9.]/g, '')) || 0;
    document.getElementById('editBonuses').value = parseFloat(cells[5].innerText.replace(/[^0-9.]/g, '')) || 0;
    document.getElementById('editOvertime').value = parseFloat(cells[6].innerText) || 0;
    document.getElementById('editPayrollModal').classList.add('active');
}

async function changePayrollStatus(id, status) {
    await fetch(`/api/payroll/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
        body: JSON.stringify({ status })
    });
    loadPayroll();
}

async function updatePayroll(id, data) {
    await fetch(`/api/payroll/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
        body: JSON.stringify(data)
    });
}

function exportPayrollCSV(month) {
    fetch(`/api/payroll?month=${month}`, { headers: { 'Authorization': `Bearer ${appState.token}` } })
        .then(r => r.json())
        .then(rows => {
            let csv = '\uFEFFsep=;\nEmployee;Month;Basic Salary;Deductions;Bonuses;Overtime;Net Salary;Status\n';
            rows.forEach(r => {
                csv += `"${r.first_name} ${r.last_name}";"${r.month}";${r.basic_salary};${r.deductions};${r.bonuses};${r.overtime_hours};${r.net_salary};${r.status}\n`;
            });
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `payroll_${month}.csv`;
            a.click();
        });
}