// approvals.js - Manager & HR Approvals
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('downloadPayrollReport')?.addEventListener('click', () => {
        const month = document.getElementById('payrollMonth').value;
        if (!month) return showToast('Select a month first', 'error');
        const format = confirm('Click OK for PDF, Cancel for Excel (CSV).') ? 'pdf' : 'csv';
        window.open(`/api/reports/payroll?month=${month}&format=${format}`, '_blank');
    });
    if (appState.isAuthenticated) loadPendingApprovals();
});

async function loadPendingApprovals() {
    let isManager = false;
    try {
        const res = await fetch('/api/employees/me', { headers: { 'Authorization': `Bearer ${appState.token}` } });
        if (res.ok) {
            const emp = await res.json();
            const subordinates = await fetch(`/api/employees?manager_id=${emp.id}&limit=1`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
            const subData = await subordinates.json();
            isManager = subData.total > 0;
        }
    } catch(e) {}

    const isHR = hasPermission('hr');

    const res = await fetch('/api/requests?status=pending', { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
	if (!Array.isArray(data)) {
		console.warn('Invalid approvals data');
		return;
	}
    const tbody = document.getElementById('approvalsTable');
    tbody.innerHTML = data.map((r, i) => `
        <tr>
            <td>${i+1}</td>
            <td>${r.first_name} ${r.last_name}</td>
            <td>${r.request_type_name}</td>
            <td>${r.start_date} → ${r.end_date}</td>
            <td>${r.duration}</td>
            <td>${r.status}</td>
            <td>
                ${isManager ? `<button class="btn btn-sm btn-success" onclick="approveRequest(${r.id}, 'manager')">Approve as Manager</button>` : ''}
                ${isHR ? `<button class="btn btn-sm btn-success" onclick="approveRequest(${r.id}, 'hr')">Approve as HR</button>` : ''}
                <button class="btn btn-sm btn-danger" onclick="rejectRequest(${r.id})">Reject</button>
            </td>
        </tr>
    `).join('');
}

async function approveRequest(id, role) {
    await fetch(`/api/requests/${id}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
        body: JSON.stringify({ role })
    });
    loadPendingApprovals();
}

async function rejectRequest(id) {
    await fetch(`/api/requests/${id}/reject`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${appState.token}` }
    });
    loadPendingApprovals();
}