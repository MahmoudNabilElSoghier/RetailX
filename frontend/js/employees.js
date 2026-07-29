// employees.js - Employee Management
let currentEmpPage = 1;
const empLimit = 15;

let empDocsToUpload = [];
let empDocsToDelete = [];
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('addNewEmployee').onclick = () => {
        document.getElementById('employeeModalTitle').innerText = 'Add Employee';
        document.getElementById('editEmployeeId').value = '';
        document.getElementById('empCode').value = '';
        document.getElementById('empFirstName').value = '';
        document.getElementById('empLastName').value = '';
        document.getElementById('empEmail').value = '';
        document.getElementById('empPhone').value = '';
        document.getElementById('empAddress').value = '';
        document.getElementById('empDept').value = '';
        document.getElementById('empPosition').value = '';
        document.getElementById('empHireDate').value = '';
        document.getElementById('empContractType').value = 'permanent';
        loadUserOptions();
        document.getElementById('empUserId').value = '';
		toggleContractEndDate(); // يخفي تاريخ الانتهاء
		document.getElementById('empContractEndDate').value = '';
        document.getElementById('empManager').value = '';
        document.getElementById('empSalary').value = '';
        document.getElementById('empSalaryType').value = 'monthly';
        document.getElementById('empFingerId').value = '';
        loadManagerOptions();
		document.getElementById('empDocsBody').innerHTML = '';
        document.getElementById('employeeModal').classList.add('active');
    };

    document.getElementById('saveEmployee').onclick = async () => {
        const id = document.getElementById('editEmployeeId').value;
        const data = {
            employee_code: document.getElementById('empCode').value,
            first_name: document.getElementById('empFirstName').value,
            last_name: document.getElementById('empLastName').value,
            email: document.getElementById('empEmail').value,
            phone: document.getElementById('empPhone').value,
            address: document.getElementById('empAddress').value,
            department: document.getElementById('empDept').value,
            user_id: parseInt(document.getElementById('empUserId').value) || null,
            position: document.getElementById('empPosition').value,
            hire_date: document.getElementById('empHireDate').value,
            contract_type: document.getElementById('empContractType').value,
			contract_end_date: document.getElementById('empContractEndDate').value || null,
            manager_id: parseInt(document.getElementById('empManager').value) || null,
            basic_salary: parseFloat(document.getElementById('empSalary').value) || 0,
            salary_type: document.getElementById('empSalaryType').value,
            fingerprint_id: parseInt(document.getElementById('empFingerId').value) || null
        };
        const balanceRows = document.querySelectorAll('#empBalancesBody tr');
        const balances = [];
        balanceRows.forEach(row => {
            const type = row.querySelector('.balance-type')?.value;
            const total = parseFloat(row.querySelector('.balance-total')?.value) || 0;
            const used = parseFloat(row.querySelector('.balance-used')?.value) || 0;
            if (type) {
                balances.push({ balance_type: type, total_days: total, used_days: used });
            }
        });
        data.balances = balances;
        const method = id ? 'PUT' : 'POST';
        const url = id ? `/api/employees/${id}` : '/api/employees';
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${appState.token}` },
                body: JSON.stringify(data)
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || 'Failed to save employee');
            
            // ارفع المستندات أولاً (قبل قفل المودال)
            const savedEmployeeId = id || result.id;
            await uploadEmployeeDocuments(savedEmployeeId);

            document.getElementById('employeeModal').classList.remove('active');
            currentEmpPage = 1;
            await loadEmployees();
            showToast('Employee saved!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };
	
	document.getElementById('addEmpDocBtn')?.addEventListener('click', () => addEmpDocRow());
	document.getElementById('addBalanceBtn')?.addEventListener('click', () => addBalanceRow());

    if (appState.isAuthenticated) loadEmployees();
});

async function loadManagerOptions() {
    try {
        const res = await fetch('/api/employees?limit=999', { headers: { 'Authorization': `Bearer ${appState.token}` } });
        const data = await res.json();
        const sel = document.getElementById('empManager');
        sel.innerHTML = '<option value="">None</option>';
        data.employees.forEach(e => {
            if (e.id != document.getElementById('editEmployeeId').value) {
                sel.innerHTML += `<option value="${e.id}">${e.first_name} ${e.last_name} (${e.employee_code})</option>`;
            }
        });
    } catch (e) {}
}

async function loadEmployees() {
    try {
        const res = await fetch(`/api/employees?page=${currentEmpPage}&limit=${empLimit}`, {
            headers: { 'Authorization': `Bearer ${appState.token}` }
        });
        if (!res.ok) throw new Error('Failed to load employees');
        const data = await res.json();
        const tbody = document.getElementById('employeesTable');
        tbody.innerHTML = data.employees.map((e, i) => `
            <tr>
                <td>${(currentEmpPage-1)*empLimit + i + 1}</td>
                <td>${e.employee_code}</td>
                <td>${e.first_name} ${e.last_name}</td>
                <td>${e.email || '-'}</td>
                <td>${e.phone || '-'}</td>
                <td>${e.department || '-'}</td>
                <td>${e.position || '-'}</td>
                <td>${formatPrice(e.basic_salary)}</td>
                <td>${e.salary_type || 'monthly'}</td>
                <td>${e.fingerprint_id || '-'}</td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="editEmployee(${e.id})"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger" onclick="deleteEmployee(${e.id})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showToast('Failed to load employees', 'error');
    }
}

async function editEmployee(id) {
    const res = await fetch(`/api/employees?limit=999`, { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
    const emp = data.employees.find(e => e.id == id);
    if (!emp) return;
    document.getElementById('employeeModalTitle').innerText = 'Edit Employee';
    document.getElementById('editEmployeeId').value = emp.id;
    document.getElementById('empCode').value = emp.employee_code;
    document.getElementById('empFirstName').value = emp.first_name;
    document.getElementById('empLastName').value = emp.last_name;
    document.getElementById('empEmail').value = emp.email || '';
    document.getElementById('empPhone').value = emp.phone || '';
    document.getElementById('empAddress').value = emp.address || '';
    document.getElementById('empDept').value = emp.department || '';
    document.getElementById('empPosition').value = emp.position || '';
    document.getElementById('empHireDate').value = emp.hire_date || '';
    document.getElementById('empContractType').value = emp.contract_type || 'permanent';
    await loadUserOptions();
    document.getElementById('empUserId').value = emp.user_id || '';
	document.getElementById('empContractEndDate').value = emp.contract_end_date || '';
	toggleContractEndDate(); 
    document.getElementById('empManager').value = emp.manager_id || '';
    document.getElementById('empSalary').value = emp.basic_salary;
    document.getElementById('empSalaryType').value = emp.salary_type || 'monthly';
    document.getElementById('empFingerId').value = emp.fingerprint_id || '';
    loadManagerOptions();
	document.getElementById('empDocsBody').innerHTML = '';
	loadEmployeeDocuments(emp.id);
	loadEmployeeBalances(emp.id);
    document.getElementById('employeeModal').classList.add('active');
}

async function deleteEmployee(id) {
    if (!confirm('Delete this employee?')) return;
    await fetch(`/api/employees/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${appState.token}` } });
    loadEmployees();
}

function addEmpDocRow(doc = null) {
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>
            <select class="form-control emp-doc-type" style="width:100%;">
                <option value="">Select type...</option>
                <option value="National ID" ${doc?.document_type === 'National ID' ? 'selected' : ''}>National ID</option>
                <option value="Passport" ${doc?.document_type === 'Passport' ? 'selected' : ''}>Passport</option>
                <option value="Employment Contract" ${doc?.document_type === 'Employment Contract' ? 'selected' : ''}>Employment Contract</option>
                <option value="Nondisclosure Agreement" ${doc?.document_type === 'Nondisclosure Agreement' ? 'selected' : ''}>Nondisclosure Agreement</option>
                <option value="Education Certificate" ${doc?.document_type === 'Education Certificate' ? 'selected' : ''}>Education Certificate</option>
                <option value="Other" ${doc?.document_type === 'Other' ? 'selected' : ''}>Other</option>
            </select>
        </td>
        <td><input type="text" class="form-control emp-doc-number" placeholder="Number" value="${doc?.document_number || ''}"></td>
        <td><input type="date" class="form-control emp-doc-issue" value="${doc?.issue_date || ''}"></td>
        <td><input type="date" class="form-control emp-doc-expiry" value="${doc?.expiry_date || ''}"></td>
        <td>
            ${doc?.file_path 
                ? `<a href="/uploads/employee_docs/${doc.file_path}" target="_blank">View</a> <input type="hidden" class="emp-doc-existing-file" value="${doc.file_path}">`
                : `<input type="file" class="form-control emp-doc-file" accept="image/*,.pdf">`
            }
        </td>
        <td>
            <button class="btn btn-sm btn-danger remove-emp-doc"><i class="fas fa-times"></i></button>
            ${doc?.id ? `<button class="btn btn-sm btn-danger delete-existing-doc-btn" data-doc-id="${doc.id}"><i class="fas fa-trash"></i></button>` : ''}
        </td>
    `;
    document.getElementById('empDocsBody').appendChild(row);

    row.querySelector('.remove-emp-doc').onclick = () => row.remove();
    
    if (doc?.id) {
        row.querySelector('.delete-existing-doc-btn').onclick = async () => {
            if (confirm('Delete this document?')) {
                await fetch(`/api/employee-documents/${doc.id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${appState.token}` } });
                row.remove();
            }
        };
    }
}

async function loadEmployeeDocuments(employeeId) {
    try {
        const res = await fetch(`/api/employee-documents/${employeeId}`, {
            headers: { 'Authorization': `Bearer ${appState.token}` }
        });
        if (!res.ok) throw new Error('Failed to load documents');
        const docs = await res.json();
        const tbody = document.getElementById('empDocsBody');
        tbody.innerHTML = '';
        docs.forEach(doc => addEmpDocRow(doc));
    } catch (e) {
        console.error(e);
    }
}

async function uploadEmployeeDocuments(employeeId) {
    const rows = document.querySelectorAll('#empDocsBody tr');
    for (const row of rows) {
        const type = row.querySelector('.emp-doc-type').value;
        if (!type) continue;
        const number = row.querySelector('.emp-doc-number').value;
        const issueDate = row.querySelector('.emp-doc-issue').value;
        const expiryDate = row.querySelector('.emp-doc-expiry').value;
        const fileInput = row.querySelector('.emp-doc-file');
        
        // تخطي المستندات اللي معروضة بدون ملف جديد (موجودة بالفعل)
        if (!fileInput) continue;
        const file = fileInput.files[0];
        if (!file) continue;

        const formData = new FormData();
        formData.append('document_type', type);
        formData.append('document_number', number);
        formData.append('issue_date', issueDate);
        formData.append('expiry_date', expiryDate);
        formData.append('file', file);

        await fetch(`/api/employee-documents/${employeeId}`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${appState.token}` },
            body: formData
        });
    }
}

function toggleContractEndDate() {
    const type = document.getElementById('empContractType').value;
    const group = document.getElementById('contractEndDateGroup');
    if (type === 'permanent') {
        group.style.display = 'none';
        document.getElementById('empContractEndDate').value = '';
    } else {
        group.style.display = 'block';
    }
}

function addBalanceRow(balance = null) {
    const tbody = document.getElementById('empBalancesBody');
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>
            <select class="form-control balance-type" style="width:100%;">
                <option value="annual" ${balance?.balance_type === 'annual' ? 'selected' : ''}>Annual</option>
                <option value="sick" ${balance?.balance_type === 'sick' ? 'selected' : ''}>Sick</option>
                <option value="permission_hours" ${balance?.balance_type === 'permission_hours' ? 'selected' : ''}>Permission Hours</option>
                <option value="overtime" ${balance?.balance_type === 'overtime' ? 'selected' : ''}>Overtime</option>
                ${balance && !['annual','sick','permission_hours','overtime'].includes(balance.balance_type) ? `<option value="${balance.balance_type}" selected>${balance.balance_type}</option>` : ''}
            </select>
        </td>
        <td><input type="number" class="form-control balance-total" value="${balance?.total_days || 0}" step="0.1"></td>
        <td><input type="number" class="form-control balance-used" value="${balance?.used_days || 0}" step="0.1"></td>
        <td class="balance-remaining">${(balance?.total_days || 0) - (balance?.used_days || 0)}</td>
        <td><button class="btn btn-sm btn-danger remove-balance-row"><i class="fas fa-times"></i></button></td>
    `;
    tbody.appendChild(row);

    // حساب المتبقي تلقائيًا عند تغيير total أو used
    const totalInput = row.querySelector('.balance-total');
    const usedInput = row.querySelector('.balance-used');
    const remainingCell = row.querySelector('.balance-remaining');
    function updateRemaining() {
        const total = parseFloat(totalInput.value) || 0;
        const used = parseFloat(usedInput.value) || 0;
        remainingCell.textContent = total - used;
    }
    totalInput.addEventListener('input', updateRemaining);
    usedInput.addEventListener('input', updateRemaining);

    // زرار الحذف
    row.querySelector('.remove-balance-row').onclick = () => row.remove();
}

async function loadEmployeeBalances(employeeId) {
    try {
        const res = await fetch(`/api/employees/${employeeId}/balances`, {
            headers: { 'Authorization': `Bearer ${appState.token}` }
        });
        if (!res.ok) throw new Error('Failed');
        const balances = await res.json();
        const tbody = document.getElementById('empBalancesBody');
        tbody.innerHTML = '';
        if (balances.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">No balances yet. Add a new one below.</td></tr>';
        } else {
            balances.forEach(b => addBalanceRow(b));
        }
    } catch (e) { console.error(e); }
}

async function loadUserOptions() {
    const res = await fetch('/api/users?limit=999', { headers: { 'Authorization': `Bearer ${appState.token}` } });
    const data = await res.json();
    const sel = document.getElementById('empUserId');
    if (!sel) return;
    sel.innerHTML = '<option value="">None</option>';
    data.users.forEach(u => {
        sel.innerHTML += `<option value="${u.id}">${u.name} (${u.email})</option>`;
    });
}