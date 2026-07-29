// api.js - All backend API calls

// ===================== BASE CONFIG =====================
//const API_BASE = '/api';

// ===================== CORE API FUNCTION =====================
/*
async function api(method, path, body = null) {
    const headers = { 'Content-Type': 'application/json' };
    
    // لا ترسل أي طلب API إذا لم يكن هناك توكن (إلا لـ /auth)
    if (!appState.token && !path.startsWith('/auth/')) {
        throw new Error('Authentication required');
    }
    
    if (appState.token) headers['Authorization'] = `Bearer ${appState.token}`;

    const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : null
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
}
*/
async function api(method, path, body = null) {
    const headers = { 'Content-Type': 'application/json' };
    
    if (!appState.token && !path.startsWith('/auth/')) {
        throw new Error('Authentication required');
    }
    
    if (appState.token) headers['Authorization'] = `Bearer ${appState.token}`;

    const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : null
    });
    
    // ✅ معالجة 401 تلقائياً
    if (res.status === 401) {
        // مسح التوكن وإعادة التوجيه لتسجيل الدخول
        clearAuthState();
        appState.isAuthenticated = false;
        appState.token = null;
        appState.currentUser = null;
        updateAuthUI();
        // محاولة استخدام navigateToPage إذا كانت موجودة، وإلا استخدام window.location
        if (typeof navigateToPage === 'function') {
            navigateToPage('authPage');
        } else {
            // في حالة عدم تحميل app.js بعد، نعيد التوجيه إلى الصفحة الرئيسية
            window.location.href = '/';
        }
        throw new Error('Session expired. Please login again.');
    }
    
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
}

// ===================== AUTH =====================
async function apiLogin(email, password) {
    const data = await api('POST', '/auth/login', { email, password });
    appState.token = data.token;
    appState.currentUser = data.user;
    appState.isAuthenticated = true;
    return data;
}

async function apiRegister(name, email, password, role) {
    return api('POST', '/auth/register', { name, email, password, role });
}

// ===================== PRODUCTS =====================
async function apiGetProducts(page = 1, limit = 15, search = '') {
    return api('GET', `/products?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`);
}

async function apiCreateProduct(product) {
    return api('POST', '/products', product);
}

async function apiUpdateStock(id, quantity) {
    return api('PATCH', `/products/${id}/stock`, { quantity });
}

async function apiDeleteProduct(id) {
    return api('DELETE', `/products/${id}`);
}

async function apiGetProductTemplates() {
    return api('GET', '/products/product-templates');
}

async function apiGetLocations() {
    return api('GET', '/products/locations');
}

async function apiAddProductTemplate(name) {
    return api('POST', '/products/product-templates', { name });
}
async function apiAddLocation(name) {
    return api('POST', '/products/locations', { name });
}
// ===================== SIZES =====================
async function apiGetSizes() {
    return api('GET', '/products/sizes');
}
async function apiAddSize(name) {
    return api('POST', '/products/sizes', { name });
}

// ===================== COLORS =====================
async function apiGetColors() {
    return api('GET', '/products/colors');
}
async function apiAddColor(name) {
    return api('POST', '/products/colors', { name });
}

// Delete
async function apiDeleteProductTemplate(id) {
    return api('DELETE', `/products/product-templates/${id}`);
}
async function apiDeleteSize(id) {
    return api('DELETE', `/products/sizes/${id}`);
}
async function apiDeleteColor(id) {
    return api('DELETE', `/products/colors/${id}`);
}
async function apiDeleteLocation(id) {
    return api('DELETE', `/products/locations/${id}`);
}

// ===================== SALES =====================
async function apiGetSales(page = 1, limit = 15) {
    return api('GET', `/sales?page=${page}&limit=${limit}`);
}

async function apiCreateSale(customer, productId, quantity, cashier) {
    return api('POST', '/sales', { customer, productId, quantity, cashier });
}

async function apiDeleteSale(id) {
    return api('DELETE', `/sales/${id}`);
}

async function apiCreateMultiSale(customer, items, discount, tax, paymentMethod, notes, cashier, saleDate, customerId) {
    return api('POST', '/sales/multi', { customer, items, discount, tax, paymentMethod, notes, cashier, saleDate, customer_id: customerId });
}

async function apiDeleteInvoice(baseId) {
    return api('DELETE', `/sales/group/${baseId}`);
}

// ===================== SUPPLIERS =====================
async function apiGetSuppliers(page = 1, limit = 15) {
    return api('GET', `/suppliers?page=${page}&limit=${limit}`);
}

async function apiCreateSupplier(supplier) {
    return api('POST', '/suppliers', supplier);
}

async function apiUpdateSupplier(id, supplier) {
    // console.log('🔄 apiUpdateSupplier called with id:', id, 'supplier:', supplier);
    return api('PUT', `/suppliers/${id}`, supplier);
}

async function apiDeleteSupplier(id) {
    // console.log('🔄 apiDeleteSupplier called with id:', id);
    return api('DELETE', `/suppliers/${id}`);
}

// ===================== CATEGORIES =====================
async function apiGetCategories() {
    return api('GET', '/categories');
}

async function apiAddCategory(name, description = '') {
    return api('POST', '/categories', { name, description });
}

async function apiDeleteCategory(id) {
    return api('DELETE', `/categories/${id}`);
}

// ===================== SUPPLIER DOCUMENTS =====================
async function apiGetSupplierDocuments(supplierId) {
    return api('GET', `/supplier-documents/${supplierId}`);
}

async function apiUploadSupplierDocument(supplierId, formData) {
    const res = await fetch(`${API_BASE}/supplier-documents/${supplierId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${appState.token}` },
        body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data;
}

async function apiDeleteSupplierDocument(docId) {
    return api('DELETE', `/supplier-documents/${docId}`);
}

// ===================== EMPLOYEES =====================
async function apiGetEmployees(page = 1, limit = 15, managerId = null) {
    let url = `/employees?page=${page}&limit=${limit}`;
    if (managerId) url += `&manager_id=${managerId}`;
    return api('GET', url);
}

async function apiCreateEmployee(employee) {
    return api('POST', '/employees', employee);
}

async function apiUpdateEmployee(id, employee) {
    return api('PUT', `/employees/${id}`, employee);
}

async function apiDeleteEmployee(id) {
    return api('DELETE', `/employees/${id}`);
}

async function apiGetMyEmployee() {
    return api('GET', '/employees/me');
}

// ===================== EMPLOYEE DOCUMENTS =====================
async function apiGetEmployeeDocuments(employeeId) {
    return api('GET', `/employee-documents/${employeeId}`);
}

async function apiUploadEmployeeDocument(employeeId, formData) {
    const res = await fetch(`${API_BASE}/employee-documents/${employeeId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${appState.token}` },
        body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data;
}

async function apiDeleteEmployeeDocument(docId) {
    return api('DELETE', `/employee-documents/${docId}`);
}

// ===================== ATTENDANCE =====================
async function apiGetAttendance(from, to, employeeId) {
    let url = `/attendance?from=${from}&to=${to}`;
    if (employeeId) url += `&employee_id=${employeeId}`;
    return api('GET', url);
}

async function apiSyncAttendance() {
    return api('POST', '/attendance/sync');
}

// ===================== SHIFTS =====================
async function apiGetShifts() {
    return api('GET', '/shifts/active');
}

async function apiStartShift(branch, department) {
    return api('POST', '/shifts/start', { branch, department });
}

async function apiEndShift() {
    return api('POST', '/shifts/end');
}

async function apiGetMyShift() {
    return api('GET', '/shifts/my-shift');
}

// ===================== PAYROLL =====================
async function apiGetPayroll(month = '') {
    let url = '/payroll';
    if (month) url += `?month=${month}`;
    return api('GET', url);
}

async function apiCalculatePayroll(month) {
    return api('POST', '/payroll/calculate', { month });
}

async function apiUpdatePayroll(id, payroll) {
    return api('PUT', `/payroll/${id}`, payroll);
}

async function apiUpdatePayrollStatus(id, status) {
    return api('PATCH', `/payroll/${id}/status`, { status });
}

// ===================== REQUESTS =====================
async function apiGetRequests(employeeId = null, status = null) {
    let url = '/requests';
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (status) params.append('status', status);
    if (params.toString()) url += '?' + params.toString();
    return api('GET', url);
}

async function apiCreateRequest(request) {
    return api('POST', '/requests', request);
}

async function apiApproveRequest(requestId, role) {
    return api('PATCH', `/requests/${requestId}/approve`, { role });
}

async function apiRejectRequest(requestId) {
    return api('PATCH', `/requests/${requestId}/reject`);
}

async function apiGetRequestTypes() {
    return api('GET', '/requests/types');
}

// ===================== OVERTIME =====================
async function apiGetOvertime(employeeId = null, status = null) {
    let url = '/overtime';
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (status) params.append('status', status);
    if (params.toString()) url += '?' + params.toString();
    return api('GET', url);
}

async function apiCreateOvertime(overtime) {
    return api('POST', '/overtime', overtime);
}

async function apiApproveOvertime(overtimeId, role) {
    return api('PATCH', `/overtime/${overtimeId}/approve`, { role });
}

async function apiRejectOvertime(overtimeId) {
    return api('PATCH', `/overtime/${overtimeId}/reject`);
}

// ===================== USERS =====================
async function apiGetUsers(page = 1, limit = 15) {
    return api('GET', `/users?page=${page}&limit=${limit}`);
}

async function apiUpdateUserRole(userId, newRole) {
    return api('PATCH', `/users/${userId}/role`, { role: newRole });
}

async function apiToggleUserStatus(userId, status) {
    return api('PATCH', `/users/${userId}/status`, { status });
}

async function apiResetUserPassword(userId) {
    return api('PATCH', `/users/${userId}/reset-password`);
}

// ===================== CUSTOMERS =====================
async function apiGetCustomers(page = 1, limit = 15, search = '') {
    let url = `/customers?page=${page}&limit=${limit}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    return api('GET', url);
}

async function apiCreateCustomer(customer) {
    return api('POST', '/customers', customer);
}

async function apiUpdateCustomer(id, customer) {
    return api('PUT', `/customers/${id}`, customer);
}

async function apiDeleteCustomer(id) {
    return api('DELETE', `/customers/${id}`);
}

// ===================== STOCK MOVEMENTS =====================
async function apiGetStockMovements(productId = null, page = 1, limit = 15) {
    let url = `/stock-movements?page=${page}&limit=${limit}`;
    if (productId) url += `&product_id=${productId}`;
    return api('GET', url);
}

async function apiCreateStockMovement(movement) {
    return api('POST', '/stock-movements', movement);
}

// ===================== REPORTS =====================
async function apiGetReport(type) {
    return api('GET', `/reports/${type}`);
}

// ===================== DASHBOARD =====================
async function apiGetDashboardStats() {
    return api('GET', '/hr-dashboard/stats');
}

// ===================== ALERTS =====================
async function apiGetAlerts(page = 1, limit = 15, status = '') {
    let url = `/alerts?page=${page}&limit=${limit}`;
    if (status) url += `&status=${status}`;
    return api('GET', url);
}

async function apiMarkAlertRead(alertId) {
    return api('PATCH', `/alerts/${alertId}/read`);
}

async function apiMarkAllAlertsRead() {
    return api('PATCH', '/alerts/read-all');
}

// ===================== DEVICES =====================
async function apiGetDevices() {
    return api('GET', '/devices');
}

async function apiCreateDevice(device) {
    return api('POST', '/devices', device);
}

async function apiUpdateDevice(id, device) {
    return api('PUT', `/devices/${id}`, device);
}

async function apiDeleteDevice(id) {
    return api('DELETE', `/devices/${id}`);
}

async function apiTestDevice(ip, port) {
    return api('POST', '/devices/test', { ip, port });
}

// ===================== ACTIVITY =====================
async function apiGetActivity() {
    return api('GET', '/activity');
}

// ===================== BACKUP =====================
async function apiGetBackup() {
    return api('GET', '/backup');
}

// ===================== SEARCH =====================
async function apiSearch(query) {
    return api('GET', `/search?q=${encodeURIComponent(query)}`);
}

// ===================== EXPORTS =====================
// جميع الدوال متاحة للاستخدام في باقي الملفات