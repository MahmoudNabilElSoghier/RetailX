// requests.js - Employee Requests
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('newRequestBtn')?.addEventListener('click', async () => {
        await loadRequestTypes();
        document.getElementById('reqStartDate').value = '';
        document.getElementById('reqEndDate').value = '';
        document.getElementById('reqDuration').value = '';
        document.getElementById('reqReturn').value = '';
        document.getElementById('reqComment').value = '';
        document.getElementById('reqAttachment').value = '';
        document.getElementById('newRequestModal').classList.add('active');
    });

    document.getElementById('reqStartDate')?.addEventListener('change', calcDuration);
    document.getElementById('reqEndDate')?.addEventListener('change', calcDuration);

    document.getElementById('submitRequest')?.addEventListener('click', async () => {
        const formData = new FormData();
        let employeeId = null;
		try {
			const res = await fetch('/api/employees/me', { headers: { 'Authorization': `Bearer ${appState.token}` } });
			if (!res.ok) return; // تجاهل لو مفيش موظف مربوط
			const emp = await res.json();
			employeeId = emp.id;
		} catch (err) {
			return showToast('Your employee record not found', 'error');
			return; // تجاهل الخطأ
		}
		if (!employeeId) return showToast('Your employee record not found', 'error');
        formData.append('employee_id', employeeId);
        formData.append('request_type_id', document.getElementById('reqType').value);
        formData.append('start_date', document.getElementById('reqStartDate').value);
        formData.append('end_date', document.getElementById('reqEndDate').value);
        formData.append('recurring', document.getElementById('reqRecurring').checked ? 1 : 0);
        formData.append('comment', document.getElementById('reqComment').value);
        const file = document.getElementById('reqAttachment').files[0];
        if (file) formData.append('attachment', file);

        try {
            const res = await fetch('/api/requests', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${appState.token}` },
                body: formData
            });
            if (!res.ok) throw new Error((await res.json()).error);
            document.getElementById('newRequestModal').classList.remove('active');
            loadMyRequests();
            showToast('Request submitted!', 'success');
        } catch (err) { showToast(err.message, 'error'); }
    });

    if (appState.isAuthenticated) loadMyRequests();
});

function calcDuration() {
    const start = document.getElementById('reqStartDate').value;
    const end = document.getElementById('reqEndDate').value;
    if (start && end) {
        const d1 = new Date(start);
        const d2 = new Date(end);
        const days = Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
        document.getElementById('reqDuration').value = days + ' days';
        const ret = new Date(d2);
        ret.setDate(ret.getDate() + 1);
        document.getElementById('reqReturn').value = ret.toISOString().split('T')[0];
    }
}

async function loadRequestTypes() {
    try {
        const res = await fetch('/api/requests/types', { headers: { 'Authorization': `Bearer ${appState.token}` } });
        if (!res.ok) throw new Error('Failed to load types');
        const types = await res.json();
        const sel = document.getElementById('reqType');
        if (!sel) return;
        sel.innerHTML = types.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
    } catch (err) {
        console.error(err);
        showToast('Failed to load request types', 'error');
    }
}

async function loadMyRequests() {
    let employeeId = null;
    try {
        const res = await fetch('/api/employees/me', { headers: { 'Authorization': `Bearer ${appState.token}` } });
		if (!res.ok) return;
        const emp = await res.json();
        employeeId = emp.id;
    } catch (err) {
        return; // لا تفعل شيئًا إذا لم يكن هناك سجل موظف
    }
    if (!employeeId) return;

    const res = await fetch(`/api/requests?employee_id=${employeeId}`, {
        headers: { 'Authorization': `Bearer ${appState.token}` }
    });
    const data = await res.json();
    const tbody = document.getElementById('myRequestsTable');
    tbody.innerHTML = data.map((r, i) => `
        <tr>
            <td>${i+1}</td>
            <td>${r.request_type_name}</td>
            <td>${r.start_date} → ${r.end_date}</td>
            <td>${r.duration}</td>
            <td>${r.status}</td>
            <td>${r.attachment ? `<a href="/uploads/requests/${r.attachment}" target="_blank">View</a>` : '-'}</td>
        </tr>
    `).join('');
}