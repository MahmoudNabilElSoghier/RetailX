document.addEventListener('DOMContentLoaded', () => {
    if (appState.isAuthenticated && appState.token) loadAlerts();
    document.getElementById('markAllRead')?.addEventListener('click', async () => {
        //await fetch('/api/alerts/read-all', { method: 'PATCH', headers: { 'Authorization': `Bearer ${appState.token}` } });
         await apiMarkAllAlertsRead(); // ✅ استخدم api
		loadAlerts();
    });
});

async function loadAlerts(page = 1) {
	if (!appState.token || !appState.isAuthenticated) {
        console.warn('No valid token, skipping alerts load');
        return;
    }
	try {
			//const res = await fetch(`/api/alerts?page=${page}&limit=50`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
			//const data = await res.json();
			const data = await apiGetAlerts(page, 50); // ✅ استخدم apiGetAlerts
			if (!data.alerts || !Array.isArray(data.alerts)) {
				console.warn('Invalid alerts data');
				return;
			}
			const tbody = document.getElementById('alertsTable');
			if (data.alerts.length === 0) {
				tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;">No alerts found.</td></tr>';
				return;
			}
			tbody.innerHTML = data.alerts.map((a, i) => `
				<tr>
					<td>${i+1}</td>
					<td>${a.type}</td>
					<td>${a.title}</td>
					<td>${a.message || ''}</td>
					<td>${new Date(a.created_at).toLocaleDateString()}</td>
					<td>${a.status}</td>
					<td>${a.status === 'new' ? `<button class="btn btn-sm btn-success" onclick="markAlertRead(${a.id})">✓</button>` : ''}</td>
				</tr>
			`).join('');
		} catch (err) {
        console.warn('Failed to load alerts:', err);
    }
}

async function markAlertRead(id) {
	try {
			//await fetch(`/api/alerts/${id}/read`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${appState.token}` } });
			await apiMarkAlertRead(id); // ✅ استخدم api
			loadAlerts();
		} catch (err) {
        console.warn('Failed to mark alert as read:', err);
    }
}