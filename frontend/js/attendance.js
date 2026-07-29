// attendance.js - Attendance Management
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('syncAttendance').onclick = async () => {
        try {
            const res = await fetch('/api/attendance/sync', { method: 'POST', headers: { 'Authorization': `Bearer ${appState.token}` } });
            const data = await res.json();
            showToast(`Synced ${data.synced} records`, 'success');
            loadAttendance();
        } catch (err) { showToast(err.message, 'error'); }
    };
	
	document.getElementById('downloadAttendanceReport')?.addEventListener('click', () => {
        const month = prompt('Enter month (YYYY-MM):', new Date().toISOString().slice(0, 7));
        if (!month) return;
        const format = confirm('Click OK for PDF, Cancel for Excel (CSV).') ? 'pdf' : 'csv';
        window.open(`/api/reports/attendance?month=${month}&format=${format}`, '_blank');
    });
	
    document.getElementById('filterAttendance').onclick = loadAttendance;
    if (appState.isAuthenticated) { loadEmployeesFilter(); loadAttendance(); }
});

async function loadEmployeesFilter() {
    const res = await fetch('/api/employees?limit=999', { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
	const sel = document.getElementById('attendanceEmployeeFilter');
	if (!data.employees || !Array.isArray(data.employees)) {
		console.warn('No employees data');
		return;
	}
    sel.innerHTML = '<option value="">All Employees</option>';
    data.employees.forEach(e => {
        sel.innerHTML += `<option value="${e.id}">${e.first_name} ${e.last_name}</option>`;
    });
}

async function loadAttendance() {
    const from = document.getElementById('attendanceFrom').value;
    const to = document.getElementById('attendanceTo').value;
    const emp = document.getElementById('attendanceEmployeeFilter').value;
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    if (emp) params.append('employee_id', emp);
    const res = await fetch(`/api/attendance?${params}`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const rows = await res.json();
	if (!Array.isArray(rows)) {
		console.warn('Invalid attendance data');
		return;
	}
    const tbody = document.getElementById('attendanceTable');
    tbody.innerHTML = rows.map((r, i) => `
        <tr>
            <td>${i+1}</td>
            <td>${r.first_name} ${r.last_name} (${r.employee_code})</td>
            <td>${r.punch_time}</td>
            <td>${r.punch_type == 0 ? 'IN' : 'OUT'}</td>
            <td>${r.device_id || '-'}</td>
        </tr>
    `).join('');
}