// pos.js - POS shift management and cashier dashboard

let posShift = null;
let posSales = [];

window.checkShift = async function() {
    try {
        // const res = await fetch(`${API_BASE}/shifts/my-shift`, {
        //     headers: { 'Authorization': `Bearer ${appState.token}` }
        // });
        // if (!res.ok) {
        //     const err = await res.json().catch(() => ({}));
        //     throw new Error(err.error || 'Failed to fetch shift');
        // }
        // const shift = await res.json();
        const salesRes = await fetch(`${API_BASE}/sales?page=1&limit=9999`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
        if (salesRes.ok) {
            const salesData = await salesRes.json();
            DataStore.setSales(salesData.sales);
        }
        const shift = await apiGetMyShift();
        posShift = shift;
        const startBtn = document.getElementById('posStartShift');
        const endBtn = document.getElementById('posEndShift');
        const statusSpan = document.getElementById('posShiftStatus');
        const newSaleBtn = document.getElementById('posNewSale');

        if (shift) {
            if (startBtn) startBtn.style.display = 'none';
            if (endBtn) endBtn.style.display = 'inline-flex';
            if (statusSpan) statusSpan.innerHTML = `<i class="fas fa-circle" style="color:#10b981;"></i> Shift active • ${shift.start_time}`;
            if (newSaleBtn) newSaleBtn.disabled = false;  // ✅ تفعيل الزر
            if (typeof window.refreshLiveCashiers === 'function') {
                window.refreshLiveCashiers();
            }
            loadPOSData();
            window.updateShiftStatus(shift);
        } else {
            if (startBtn) startBtn.style.display = 'inline-flex';
            if (endBtn) endBtn.style.display = 'none';
            if (statusSpan) statusSpan.innerText = '';
            if (newSaleBtn) newSaleBtn.disabled = true;   // ✅ تعطيل الزر
            clearPOSTable();
            window.updateShiftStatus(null);
        }
    } catch (e) {
        console.error('Shift check failed:', e);
        showToast('Shift check failed: ' + e.message, 'error');
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('posStartShift');
    const endBtn = document.getElementById('posEndShift');
    const newSaleBtn = document.getElementById('posNewSale');

    if (startBtn) {
        startBtn.onclick = async () => {
            setButtonLoading(startBtn, 'Starting...');
            if (newSaleBtn) newSaleBtn.disabled = true;
            try {
                // 1. بدء الشيفت في الباك إند
                const res = await fetch(`${API_BASE}/shifts/start`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${appState.token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ branch: 'Main Branch', department: 'General' })
                });
                if (!res.ok) throw new Error((await res.json()).error);
                
                showToast('Shift started!', 'success');
                
                // 2. نجيب أحدث بيانات المبيعات من السيرفر
                const salesRes = await fetch(`${API_BASE}/sales?page=1&limit=9999`, {
                    headers: { 'Authorization': `Bearer ${appState.token}` }
                });
                if (salesRes.ok) {
                    const salesData = await salesRes.json();
                    DataStore.setSales(salesData.sales);
                }
                
                // 3. دلوقتي checkShift هتلاقي DataStore محدثة
                await checkShift();
                window.updateShiftStatus({ start_time: new Date().toLocaleString() });
                
            } catch (err) {
                showToast(err.message, 'error');
                checkShift();
            }
            finally {
                resetButton(startBtn);
            }
        };
    }

    if (endBtn) {
        endBtn.onclick = async () => {
            if (!confirm('End your shift?')) return;
            // ✅ تعطيل الزر مؤقتًا
            setButtonLoading(endBtn, 'Ending...');
            if (newSaleBtn) newSaleBtn.disabled = true;
            try {
                const res = await fetch(`${API_BASE}/shifts/end`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${appState.token}` }
                });
                if (!res.ok) throw new Error((await res.json()).error);

                showToast('Shift ended.', 'success');
                window.updateShiftStatus(null);
                await checkShift(); // ✅ انتظر التحديث (هيعطل الزر لأن مفيش شيفت)
            } catch (err) {
                showToast(err.message, 'error');
                checkShift();
            }finally {
                resetButton(endBtn);
            }
        };
    }

    if (newSaleBtn) {
        newSaleBtn.onclick = () => {
            // ✅ حماية إضافية: لو لسه مفيش posShift، بلّغ المستخدم
            if (!posShift) {
                showToast('Please wait, shift is loading...', 'warning');
                return;
            }
            document.getElementById('addNewSale')?.click();
        };
    }

    if (appState.isAuthenticated) window.checkShift();

    document.addEventListener('salesDataReady', () => {
        // window.checkShift();
        if (posShift) loadPOSData();
    });

    if (typeof window.checkShift === 'function' && DataStore.getSales().length > 0) {
        window.checkShift();
    }
});

function loadPOSData() {
    if (!posShift) {
        console.warn('loadPOSData called but posShift is null');
        return;
    }
    let shiftStart;
    try {
        // لو الـ start_time نص، حاول تحوله لتاريخ
        shiftStart = new Date(posShift.start_time);
        // لو مش valid، جرب تحوله كـ ISO (لو مش، استخدم الوقت الحالي)
        if (isNaN(shiftStart.getTime())) {
            // جرب تحويل النص إلى تاريخ بافتراض صيغة locale
            shiftStart = new Date(posShift.start_time.replace(' ', 'T'));
        }
        if (isNaN(shiftStart.getTime())) {
            console.warn('Invalid shift start time, using current time');
            shiftStart = new Date();
        }
    } catch (e) {
        console.warn('Error parsing shift start time:', e);
        shiftStart = new Date();
    }
    const allSales = DataStore.getSales();
    //const shiftStart = new Date(posShift.start_time);
    const myName = appState.currentUser.name;

    //posSales = allSales.filter(s => s.cashier === myName && new Date(s.date) >= shiftStart);
    posSales = allSales.filter(s => {
        const saleDate = parseSaleDate(s.date);
        if (!saleDate) return false;
        const shiftStartTime = shiftStart.getTime();
        const saleTime = saleDate.getTime();
        const tolerance = 60 * 1000;
        return s.cashier === myName && (saleTime >= shiftStartTime - tolerance);
    });
    const groupedPOS = groupSales(posSales);
    const totalSales = groupedPOS.reduce((sum, g) => sum + g.total, 0);
    const totalItems = groupedPOS.reduce((sum, g) => sum + g.items, 0);
    const totalInvoices = groupedPOS.length;

    document.getElementById('posTotalSales').innerText = formatPrice(totalSales);
    document.getElementById('posTotalInvoices').innerText = totalInvoices;
    document.getElementById('posTotalItems').innerText = totalItems;

    const tbody = document.getElementById('posSalesTable');
    if (!tbody) return;
    const grouped = groupSales(posSales);
    tbody.innerHTML = grouped.map((g, idx) => `
        <tr>
            <td>${idx + 1}</td>
            <td>${g.id}</td>
            <td>${g.date}</td>
            <td>${g.customer}</td>
            <td>${g.items}</td>
            <td>${formatPrice(g.total)}</td>
            <td><button class="btn btn-sm btn-primary" onclick="viewInvoice('${g.id}')"><i class="fas fa-eye"></i></button></td>
        </tr>
    `).join('');
}
window.loadPOSData = loadPOSData;

function clearPOSTable() {
    const posTotalSales = document.getElementById('posTotalSales');
    const posTotalInvoices = document.getElementById('posTotalInvoices');
    const posTotalItems = document.getElementById('posTotalItems');
    if (posTotalSales) posTotalSales.innerText = '$0.00';
    if (posTotalInvoices) posTotalInvoices.innerText = '0';
    if (posTotalItems) posTotalItems.innerText = '0';
    const tbody = document.getElementById('posSalesTable');
    if (tbody) tbody.innerHTML = '';
}

window.refreshPOS = function() {
    if (document.getElementById('posPage')?.classList.contains('active')) {
        checkShift();
    }
};