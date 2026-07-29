// devices.js - Biometric Devices Management

document.addEventListener('DOMContentLoaded', () => {
    const addBtn = document.getElementById('addNewDeviceBtn');
    if (addBtn) {
        addBtn.onclick = async () => {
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
                loadDevicesTable();
            } catch (err) { showToast(err.message, 'error'); }
        };
    }

    if (appState.isAuthenticated && document.getElementById('devicesTable')) {
        loadDevicesTable();
    }
});

async function loadDevicesTable() {
    try {
        const res = await fetch('/api/devices', {
            headers: { 'Authorization': `Bearer ${appState.token}` }
        });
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
                <td>${d.active ? 'Active' : 'Inactive'}</td>
                <td>
                    <button class="btn btn-sm btn-info" onclick="testDeviceConnection('${d.ip_address}', ${d.port})">Test</button>
                    <button class="btn btn-sm btn-warning" onclick="editDevice(${d.id})">Edit</button>
                    <button class="btn btn-sm btn-danger" onclick="deleteDeviceById(${d.id})">Delete</button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showToast('Failed to load devices', 'error');
    }
}

window.testDeviceConnection = async function(ip, port) {
    try {
        const res = await fetch('/api/devices/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
            body: JSON.stringify({ ip, port })
        });
        const result = await res.json();
        showToast(result.success ? 'Connected successfully!' : 'Connection failed: ' + result.error, result.success ? 'success' : 'error');
    } catch (err) {
        showToast('Connection test failed', 'error');
    }
};

window.editDevice = async function(id) {
    const name = prompt('New name:');
    const ip = prompt('New IP address:');
    if (!name || !ip) return;
    try {
        const res = await fetch(`/api/devices/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
            body: JSON.stringify({ name, ip_address: ip })
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Failed');
        showToast('Device updated!', 'success');
        loadDevicesTable();
    } catch (err) { showToast(err.message, 'error'); }
};

window.deleteDeviceById = async function(id) {
    if (!confirm('Delete this device?')) return;
    try {
        const res = await fetch(`/api/devices/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${appState.token}` }
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Failed');
        showToast('Device deleted', 'success');
        loadDevicesTable();
    } catch (err) { showToast(err.message, 'error'); }
};