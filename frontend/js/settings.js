// settings.js - Settings, Backup & Devices

document.addEventListener('DOMContentLoaded', () => {
    // ========== Settings Navigation ==========
	document.querySelectorAll('.settings-nav').forEach(link => {
		link.onclick = (e) => {
			e.preventDefault();
			document.querySelectorAll('.settings-nav').forEach(l => l.classList.remove('active'));
			link.classList.add('active');
			document.querySelectorAll('.settings-section').forEach(s => s.classList.remove('active'));
			const sectionId = link.dataset.section + 'Settings';
			const section = document.getElementById(sectionId);
			if (section) section.classList.add('active');
			
			// ✅ تحميل الأجهزة فقط عند فتح تبويب الأجهزة
			if (link.dataset.section === 'devices') {
				loadDevices();
			}
		};
	});

    // ========== Save Settings ==========
    const saveSettingsBtn = document.getElementById('saveSettings');
    if (saveSettingsBtn) {
        saveSettingsBtn.onclick = () => {
            if (!hasPermission('settings')) return;
            const btn = document.getElementById('saveSettings');
            setButtonLoading(btn, 'Saving...');
            try {
                const newCurrency = document.getElementById('currencySelect').value;
                if (newCurrency !== appState.currency) {
                    appState.currency = newCurrency;
                    updateAllPrices();
                }
                showToast('Settings saved!', 'success');
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                resetButton(btn);
            }
        };
    }

    // ========== Create Backup ==========
    const createBackupBtn = document.getElementById('createBackup');
    if (createBackupBtn) {
        createBackupBtn.onclick = async () => {
            const btn = document.getElementById('createBackup');
            setButtonLoading(btn, 'Creating backup...');
            try {
                const data = await apiGetBackup();
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `retailx_backup_${new Date().toISOString().split('T')[0]}.json`;
                a.click();
                showToast('Backup downloaded!', 'success');
            } catch (err) {
                showToast(err.message, 'error');
            } finally {
                resetButton(btn);
            }
        };
    }

    // ========== Devices Management ==========
    const addDeviceBtn = document.getElementById('addNewDevice');
    if (addDeviceBtn) {
        addDeviceBtn.onclick = async () => {
            const name = prompt('Device name:');
            if (!name) return;
            const ip = prompt('IP address:');
            if (!ip) return;
            try {
                const res = await fetch('/api/devices', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
                    body: JSON.stringify({ name, ip_address: ip })
                });
                if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                showToast('Device added!', 'success');
                loadDevices();
            } catch (err) {
                showToast(err.message, 'error');
            }
        };
    }

    // Initial load for devices if on devices section
    if (document.getElementById('devicesSettings')) {
        loadDevices();
    }
});

// ========== Update Prices ==========
function updateAllPrices() {
    updateDashboardStats();
    renderInventoryTable();
    renderDashboardInventory();
    renderSalesTable();
}

// ========== Device Functions ==========
async function loadDevices() {
    if (!appState.isAuthenticated || !appState.token) {
        console.warn('Cannot load devices: not authenticated');
        return;
    }
    try {
        const res = await fetch('/api/devices', { headers: { 'Authorization': `Bearer ${appState.token}` } });
        if (!res.ok) throw new Error('Failed to load devices');
        const devices = await res.json();
        const tbody = document.getElementById('devicesTable');
        if (!tbody) return;
        tbody.innerHTML = devices.map((d, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${d.name}</td>
                <td>${d.ip_address}</td>
                <td>${d.port}</td>
                <td>${d.location || '-'}</td>
                <td>
                    <button class="btn btn-sm btn-info" onclick="window.testDevice('${d.ip_address}', ${d.port})">Test</button>
                    <button class="btn btn-sm btn-danger" onclick="window.deleteDevice(${d.id})">Delete</button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Error loading devices:', err);
        showToast('Failed to load devices. Please login again.', 'error');
    }
}

window.testDevice = async function(ip, port) {
    try {
        const res = await fetch('/api/devices/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
            body: JSON.stringify({ ip, port })
        });
        const result = await res.json();
        showToast(result.success ? 'Connected!' : 'Failed: ' + result.error, result.success ? 'success' : 'error');
    } catch (err) {
        showToast('Connection test failed', 'error');
    }
};

window.deleteDevice = async function(id) {
    if (!confirm('Delete this device?')) return;
    try {
        const res = await fetch(`/api/devices/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${appState.token}` } });
        if (!res.ok) throw new Error('Failed');
        showToast('Device deleted', 'success');
        loadDevices();
    } catch (err) {
        showToast(err.message, 'error');
    }
};