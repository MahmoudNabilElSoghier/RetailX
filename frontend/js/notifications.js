document.addEventListener('DOMContentLoaded', () => {
    const bell = document.getElementById('notificationBell');
    const dropdown = document.getElementById('notificationDropdown');
    
    bell?.addEventListener('click', () => dropdown.classList.toggle('active'));
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.notification-center')) dropdown.classList.remove('active');
    });
	
	document.getElementById('markAllNotifications')?.addEventListener('click', async () => {
		//await fetch('/api/alerts/read-all', { method: 'PATCH', headers: { 'Authorization': `Bearer ${appState.token}` } });
		await apiMarkAllAlertsRead(); // ✅ استخدم api بدلاً من fetch
		loadNotifications(); // إعادة تحميل الإشعارات بعد التحديث
	});
	
	document.getElementById('markAllNotifications')?.addEventListener('click', async () => {
        await apiMarkAllAlertsRead();
        loadNotifications();
    });
    /*if (appState.isAuthenticated && appState.token) {
        loadNotifications();
        setInterval(loadNotifications, 60000);
    }*/
	
	 document.addEventListener('userLoggedIn', () => {
        // تأخير صغير للتأكد من اكتمال تحديث الحالة
        setTimeout(() => {
            if (typeof loadNotifications === 'function') {
                loadNotifications();
            }
        }, 300);
        
        // بدء المؤقت
        if (window.notificationInterval) clearInterval(window.notificationInterval);
        window.notificationInterval = setInterval(loadNotifications, 60000);
    });
});

async function loadNotifications() {
	 // ✅ تأكد من وجود توكن صالح
    if (!appState.token || !appState.isAuthenticated) {
        console.warn('No valid token, skipping notifications load');
        return;
    }
	try {
			//const res = await fetch('/api/alerts?status=new&limit=5', { headers: { 'Authorization': `Bearer ${appState.token}` } });
			//const data = await res.json();
			const data = await apiGetAlerts(1, 5, 'new'); // ✅ ترتيب صحيح
			const count = data.total || 0;
			const countEl = document.getElementById('notificationCount');
			countEl.innerText = count;
			countEl.style.display = count > 0 ? 'flex' : 'none';

			const list = document.getElementById('notificationList');
			//const alerts = data && data.alerts ? data.alerts : [];
			const alerts = data.alerts || [];
			list.innerHTML = alerts.map(a => `
				<div class="notification-item unread">
					<strong>${a.type}</strong>: ${a.message || a.title}
					<br><small>${new Date(a.created_at).toLocaleString()}</small>
				</div>
			`).join('') || '<p style="text-align:center;padding:20px;">No new notifications</p>';
		} catch (err) {
        console.warn('Failed to load notifications:', err);
    }
}