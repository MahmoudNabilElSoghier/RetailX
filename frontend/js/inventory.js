// inventory.js - Product management with filtering, sorting & pagination

let currentInventory = [];
let inventorySort = { field: 'name', order: 'asc' };
let currentInventoryPage = 1;
const inventoryLimit = 15;
let totalInventoryPages = 1;
let allInventoryForFilter = []; // يُستخدم فقط عند وجود فلتر نشط

document.addEventListener('DOMContentLoaded', () => {
    // Add product button
    document.getElementById('addNewProduct').onclick = async () => {
        if (!hasPermission('addProduct')) {
            document.getElementById('addNewProduct').style.display = 'none';
        }
        resetProductForm();
        await loadSuppliersAndCategories();
        await loadProductTemplates();
        await loadLocations();
        await loadSizes();
        await loadColors();
        document.getElementById('addProductModal').classList.add('active');
    };

    // Submit product (add)
    document.getElementById('submitProduct').onclick = async () => {
        if (!hasPermission('addProduct')) return;

        const formData = new FormData();
        const sku = document.getElementById('productSKU').value.trim();
        const templateId = document.getElementById('productTemplate').value;
        const qty = parseInt(document.getElementById('productQuantity').value);
        if (!sku || !templateId || isNaN(qty)) {
            showToast('Please fill in SKU, Template, and a valid Quantity.', 'error');
            return;
        }

        const btn = document.getElementById('submitProduct');
        setButtonLoading(btn, 'Saving...');

        formData.append('sku', sku);
        formData.append('template_id', templateId);
        formData.append('category', document.getElementById('productCategory').value);
        formData.append('purchase_price', document.getElementById('productPurchasePrice').value || 0);
        formData.append('size_id', document.getElementById('productSize').value || '');
        formData.append('color_id', document.getElementById('productColor').value || '');
        formData.append('location_id', document.getElementById('productLocation').value || '');
        formData.append('has_expiry', document.getElementById('productHasExpiry').checked ? 1 : 0);
        formData.append('supplier_id', document.getElementById('productSupplier').value);
        formData.append('quantity', qty);
        const reorderLevel = parseInt(document.getElementById('reorderLevel').value) || 0;
        formData.append('reorderLevel', reorderLevel);
        formData.append('price', document.getElementById('productPrice').value);
        formData.append('description', document.getElementById('productDescription').value);
        formData.append('received_date', document.getElementById('productReceivedDate').value);
        const expiryDate = document.getElementById('productHasExpiry').checked ? document.getElementById('productExpiryDate').value : '';
        formData.append('expiry_date', expiryDate);
        formData.append('active', document.getElementById('productActive').checked ? 1 : 0);

        const imageFile = document.getElementById('productImage').files[0];
        if (imageFile) formData.append('image', imageFile);

        try {
            const res = await fetch(`${API_BASE}/products`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${appState.token}` },
                body: formData
            });
            if (!res.ok) throw new Error((await res.json()).error || 'Failed');
            allInventoryForFilter = [];
            currentInventoryPage = 1;
            await loadInventoryPage(1);
            renderDashboardInventory();
            updateDashboardStats();
            document.getElementById('addProductModal').classList.remove('active');
            resetProductForm();
            showToast('Product added successfully!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            resetButton(btn);
        }
    };

    // Save product changes (edit)
    document.getElementById('saveProductChanges').onclick = async () => {
        if (!hasPermission('addProduct')) return;
        const id = document.getElementById('editProductId').value;
        const formData = new FormData();

        formData.append('sku', document.getElementById('editProductSKU').value.trim());
        formData.append('template_id', document.getElementById('editProductTemplate').value || '');
        formData.append('category', document.getElementById('editProductCategory').value);
        formData.append('purchase_price', document.getElementById('editPurchasePrice').value || 0);
        formData.append('size_id', document.getElementById('editProductSize').value || '');
        formData.append('color_id', document.getElementById('editProductColor').value || '');
        formData.append('location_id', document.getElementById('editProductLocation').value || '');
        formData.append('has_expiry', document.getElementById('editProductHasExpiry').checked ? 1 : 0);
        formData.append('supplier_id', document.getElementById('editProductSupplier').value);
        formData.append('price', document.getElementById('editProductPrice').value);
        const reorderVal = parseFloat(document.getElementById('editReorderLevel').value);
        const reorderLevel = isNaN(reorderVal) ? 0 : reorderVal;
        formData.append('reorderLevel', reorderLevel);
        const newQty = parseInt(document.getElementById('editNewStock').value);
        formData.append('quantity', isNaN(newQty) ? 0 : newQty);
        formData.append('description', document.getElementById('editProductDescription').value);
        formData.append('location', document.getElementById('editProductLocation').value);
        formData.append('received_date', document.getElementById('editProductReceivedDate').value);
        const expiryDate = document.getElementById('editProductHasExpiry').checked ? document.getElementById('editProductExpiryDate').value : '';
        formData.append('expiry_date', expiryDate);
        formData.append('active', document.getElementById('editProductActive').checked ? 1 : 0);

        const imageFile = document.getElementById('editProductImage').files[0];
        if (imageFile) formData.append('image', imageFile);

        try {
            const res = await fetch(`${API_BASE}/products/${id}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${appState.token}` },
                body: formData
            });
            if (!res.ok) throw new Error((await res.json()).error || 'Failed');
            allInventoryForFilter = [];
            currentInventoryPage = 1;
            await loadInventoryPage(1);
            renderDashboardInventory();
            updateDashboardStats();
            document.getElementById('editProductModal').classList.remove('active');
            showToast('Product updated successfully!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    // Event listeners for adding template, location, size, color
    // إضافة Template جديد
    document.getElementById('addTemplateBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new template name:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/product-templates', { name });
            // إضافة الخيار الجديد مباشرة إلى الـ Select
            const sel = document.getElementById('productTemplate');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Template added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Location جديد
    document.getElementById('addLocationBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new location name:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/locations', { name });
            const sel = document.getElementById('productLocation');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Location added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Size جديد
    document.getElementById('addSizeBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new size:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/sizes', { name });
            const sel = document.getElementById('productSize');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Size added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Color جديد
    document.getElementById('addColorBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new color:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/colors', { name });
            const sel = document.getElementById('productColor');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Color added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // Edit modal equivalents
    // إضافة Template جديد (مودال التعديل)
    document.getElementById('editAddTemplateBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new template name:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/product-templates', { name });
            const sel = document.getElementById('editProductTemplate');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Template added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Location جديد (مودال التعديل)
    document.getElementById('editAddLocationBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new location name:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/locations', { name });
            const sel = document.getElementById('editProductLocation');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Location added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Size جديد (مودال التعديل)
    document.getElementById('editAddSizeBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new size:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/sizes', { name });
            const sel = document.getElementById('editProductSize');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Size added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // إضافة Color جديد (مودال التعديل)
    document.getElementById('editAddColorBtn')?.addEventListener('click', async () => {
        const name = prompt('Enter new color:');
        if (!name) return;
        try {
            const res = await api('POST', '/products/colors', { name });
            const sel = document.getElementById('editProductColor');
            const option = new Option(name, res.id);
            sel.add(option);
            sel.value = res.id;
            showToast('Color added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // ====== حذف Template (مودال الإضافة) ======
    document.getElementById('deleteTemplateBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('productTemplate');
        const id = sel.value;
        if (!id) return showToast('Please select a template to delete.', 'warning');
        if (!confirm('Delete this template? It cannot be deleted if used by products.')) return;
        try {
            await apiDeleteProductTemplate(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Template deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // ====== حذف Location (مودال الإضافة) ======
    document.getElementById('deleteLocationBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('productLocation');
        const id = sel.value;
        if (!id) return showToast('Please select a location to delete.', 'warning');
        if (!confirm('Delete this location?')) return;
        try {
            await apiDeleteLocation(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Location deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // ====== حذف Size (مودال الإضافة) ======
    document.getElementById('deleteSizeBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('productSize');
        const id = sel.value;
        if (!id) return showToast('Please select a size to delete.', 'warning');
        if (!confirm('Delete this size?')) return;
        try {
            await apiDeleteSize(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Size deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    // ====== حذف Color (مودال الإضافة) ======
    document.getElementById('deleteColorBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('productColor');
        const id = sel.value;
        if (!id) return showToast('Please select a color to delete.', 'warning');
        if (!confirm('Delete this color?')) return;
        try {
            await apiDeleteColor(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Color deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    document.getElementById('editDeleteTemplateBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('editProductTemplate');
        const id = sel.value;
        if (!id) return showToast('Please select a template to delete.', 'warning');
        if (!confirm('Delete this template? It cannot be deleted if used by products.')) return;
        try {
            await apiDeleteProductTemplate(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Template deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    document.getElementById('editDeleteLocationBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('editProductLocation');
        const id = sel.value;
        if (!id) return showToast('Please select a location to delete.', 'warning');
        if (!confirm('Delete this location?')) return;
        try {
            await apiDeleteProductLocation(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Location deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    document.getElementById('editDeleteSizeBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('editProductSize');
        const id = sel.value;
        if (!id) return showToast('Please select a size to delete.', 'warning');
        if (!confirm('Delete this size?')) return;
        try {
            await apiDeleteSize(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Size deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
    document.getElementById('editDeleteColorBtn')?.addEventListener('click', async () => {
        const sel = document.getElementById('editProductColor');
        const id = sel.value;
        if (!id) return showToast('Please select a color to delete.', 'warning');
        if (!confirm('Delete this color?')) return;
        try {
            await apiDeleteColor(id);
            sel.remove(sel.selectedIndex);
            sel.value = '';
            showToast('Color deleted!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // Has Expiry toggles
    document.getElementById('productHasExpiry')?.addEventListener('change', function() {
        const group = document.getElementById('expiryDateGroup');
        if (this.checked) {
            group.style.display = 'block';
        } else {
            group.style.display = 'none';
            document.getElementById('productExpiryDate').value = '';
        }
    });
    document.getElementById('editProductHasExpiry')?.addEventListener('change', function() {
        const group = document.getElementById('editExpiryDateGroup');
        if (this.checked) {
            group.style.display = 'block';
        } else {
            group.style.display = 'none';
            document.getElementById('editProductExpiryDate').value = '';
        }
    });

    // Filter events: reset to page 1 and reload
    const debouncedLoadInventory = debounce(() => {
		allInventoryForFilter = [];
		currentInventoryPage = 1;
		loadInventoryPage(1);
	}, 400);

	['filterProductName','filterSKU','filterCategory','filterQuantity','filterReorder','filterPrice'].forEach(id => {
		const el = document.getElementById(id);
		if (el) el.addEventListener('input', debouncedLoadInventory);
	});
	document.getElementById('filterStatus')?.addEventListener('change', () => {
		allInventoryForFilter = [];
		currentInventoryPage = 1;
		loadInventoryPage(1);
	});

    // Sorting on headers (reload current page with sort)
    document.querySelectorAll('#inventoryTableMain th[data-sort]').forEach(th => {
        th.style.cursor = 'pointer';
        th.addEventListener('click', () => {
            const field = th.dataset.sort;
            inventorySort.order = (inventorySort.field === field && inventorySort.order === 'asc') ? 'desc' : 'asc';
            inventorySort.field = field;
            updateInventorySortArrows();
            loadInventoryPage(currentInventoryPage);
        });
    });

    document.getElementById('exportInventory').onclick = async () => {
		if (!hasPermission('importExport')) return;
		const search = document.getElementById('inventorySearch')?.value || '';

		let productsToExport = [];

		if (isAnyFilterActive()) {
			// هناك فلتر نشط: استخدم allInventoryForFilter (اللي فيه كل النتائج بدون pagination)
			productsToExport = allInventoryForFilter.slice(); // نعمل نسخة
		} else if (search) {
			// يوجد بحث لكن لا فلاتر: نجيب كل المنتجات المطابقة للبحث من الخادم
			const res = await apiGetProducts(1, 9999, search);
			productsToExport = res.products;
		} else {
			// لا بحث ولا فلاتر: نصدر الكل
			const res = await apiGetProducts(1, 9999);
			productsToExport = res.products;
		}

		if (productsToExport.length === 0) {
			showToast('No data to export', 'error');
			return;
		}
		/*
		const rows = [
			'Name,SKU,Category,Quantity,Reorder Level,Price,Avg Cost,Total Value,Location,Received,Expiry,Active'
		];
		productsToExport.forEach(p => {
			const active = p.active == 1 ? 'Active' : 'Inactive';
			const avgCost = (p.total_cost && p.quantity > 0) ? (p.total_cost / p.quantity).toFixed(2) : '0.00';
			const totalValue = (p.total_cost || 0).toFixed(2);
			rows.push(`"${p.name}","${p.sku}","${p.category || ''}",${p.quantity},${p.reorderLevel},${p.price},${avgCost},${totalValue},"${p.location || ''}","${p.received_date || ''}","${p.expiry_date || ''}",${active}`);
		});
		*/

		const rows = ['\uFEFFsep=;\nName;SKU;Category;Quantity;Reorder Level;Price;Avg Cost;Total Value;Location;Received;Expiry;Active'];
		productsToExport.forEach(p => {
			const active = p.active == 1 ? 'Active' : 'Inactive';
			const avgCost = (p.total_cost && p.quantity > 0) ? (p.total_cost / p.quantity).toFixed(2) : '0.00';
			const totalValue = (p.total_cost || 0).toFixed(2);
			rows.push(`"${p.name}";"${p.sku}";"${p.category || ''}";${p.quantity};${p.reorderLevel};${p.price};${avgCost};${totalValue};"${p.location_name || ''}";"${p.received_date || ''}";"${p.expiry_date || ''}";${active}`);
		});

		const csvContent = rows.join('\n');
		const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = `inventory_${new Date().toISOString().slice(0,10)}.csv`;
		link.click();
	};

    // Initial load
    if (appState.isAuthenticated) {
		allInventoryForFilter = [];
		loadInventoryPage(1);
	}
	
	// ---- Inventory Search Field ----
	const inventorySearchField = document.getElementById('inventorySearch');
	if (inventorySearchField) {
		const debouncedSearch = debounce(() => {
			allInventoryForFilter = [];
			currentInventoryPage = 1;
			loadInventoryPage(1);
		}, 400);
		inventorySearchField.addEventListener('input', debouncedSearch);
	}
	
	// ---- Import Inventory ----
	let importFileInput = document.getElementById('importFileInput');
	if (!importFileInput) {
		importFileInput = document.createElement('input');
		importFileInput.type = 'file';
		importFileInput.id = 'importFileInput';
		importFileInput.accept = '.csv';
		importFileInput.style.display = 'none';
		document.body.appendChild(importFileInput);
	}

	document.getElementById('importInventory').onclick = () => {
		if (!hasPermission('importExport')) return;
		importFileInput.click();
	};

	importFileInput.addEventListener('change', async (e) => {
		const file = e.target.files[0];
		if (!file) return;

		const formData = new FormData();
		formData.append('file', file);

		try {
			showToast('Importing...', 'info');
			const res = await fetch(`${API_BASE}/products/import`, {
				method: 'POST',
				headers: { 'Authorization': `Bearer ${appState.token}` },
				body: formData
			});
			if (!res.ok) throw new Error((await res.json()).error || 'Import failed');
			const result = await res.json();
			showToast(result.message || 'Import successful!', 'success');
            allInventoryForFilter = [];
            currentInventoryPage = 1;
			await loadInventoryPage(currentInventoryPage);
			renderDashboardInventory();
			updateDashboardStats();
		} catch (err) {
			showToast(err.message, 'error');
		} finally {
			importFileInput.value = '';
		}
	});
});

async function loadInventoryPage(page) {
    showLoader();
    try {
        currentInventoryPage = page;
        const search = document.getElementById('inventorySearch')?.value || '';

        if (isAnyFilterActive()) {
            if (allInventoryForFilter.length === 0) {
                const data = await api('GET', `/products?page=1&limit=9999&search=${encodeURIComponent(search)}`);
                allInventoryForFilter = data.products;
				DataStore.setProducts(data.products);
            }
            currentInventory = allInventoryForFilter;
            applyInventoryFilters();
        } else {
            const data = await api('GET', `/products?page=${page}&limit=${inventoryLimit}&search=${encodeURIComponent(search)}`);
            currentInventory = data.products;
            DataStore.setProducts(currentInventory);
            totalInventoryPages = data.pages;
            applyInventoryFilters();
        }
    } catch (err) {
        console.error('Error loading inventory:', err);
        showToast('Error loading inventory data', 'error');
    } finally {
        hideLoader();
    }
}

function isAnyFilterActive() {
    const fields = ['filterProductName','filterSKU','filterCategory','filterQuantity','filterReorder','filterPrice','filterStatus'];
    return fields.some(id => {
        const el = document.getElementById(id);
        if (!el) return false;
        if (el.tagName === 'SELECT') return el.value !== '';
        return el.value.trim() !== '';
    });
}


function applyInventoryFilters() {
    // إخفاء المنتجات الوهمية
    let workingSet = currentInventory.filter(p => p.name !== '__category_placeholder__');
    
    // الحصول على قيم الفلاتر
    const name = (document.getElementById('filterProductName')?.value || '').toLowerCase();
    const sku = (document.getElementById('filterSKU')?.value || '').toLowerCase();
    const category = (document.getElementById('filterCategory')?.value || '').toLowerCase();
    const quantity = document.getElementById('filterQuantity')?.value;
    const reorder = document.getElementById('filterReorder')?.value;
    const price = document.getElementById('filterPrice')?.value;
    const status = document.getElementById('filterStatus')?.value;

    // تطبيق الفلاتر
    let filtered = workingSet.filter(p => {
        const matchName = name ? p.name.toLowerCase().includes(name) : true;
        const matchSKU = sku ? p.sku.toLowerCase().includes(sku) : true;
        const matchCat = category ? p.category.toLowerCase().includes(category) : true;
        const matchQty = quantity ? p.quantity == quantity : true;
        const matchReorder = reorder ? p.reorderLevel == reorder : true;
        const matchPrice = price ? Math.abs(p.price - price) < 0.001 : true;
        let matchStatus = true;
        if (status === 'in') matchStatus = p.quantity > p.reorderLevel;
        else if (status === 'low') matchStatus = p.quantity > 0 && p.quantity <= p.reorderLevel;
        else if (status === 'out') matchStatus = p.quantity === 0;
        return matchName && matchSKU && matchCat && matchQty && matchReorder && matchPrice && matchStatus;
    });

    // ترتيب
    filtered.sort((a, b) => {
        let valA = a[inventorySort.field];
        let valB = b[inventorySort.field];
        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();
        if (valA < valB) return inventorySort.order === 'asc' ? -1 : 1;
        if (valA > valB) return inventorySort.order === 'asc' ? 1 : -1;
        return 0;
    });

    const filterActive = isAnyFilterActive();
    
    if (filterActive) {
        // فلترة نشطة: نحسب الصفحات محليًا
        totalInventoryPages = Math.ceil(filtered.length / inventoryLimit);
        if (currentInventoryPage > totalInventoryPages) {
            currentInventoryPage = 1;
        }
        const start = (currentInventoryPage - 1) * inventoryLimit;
        const pageItems = filtered.slice(start, start + inventoryLimit);
        renderInventoryTableHTML(pageItems);
    } else {
        // لا يوجد فلتر: نعرض الصفحة الحالية كما جلبها الخادم (مع المحافظة على الترتيب)
        renderInventoryTableHTML(filtered);
    }

    renderPagination(currentInventoryPage, totalInventoryPages, 'inventoryPagination', (page) => {
        loadInventoryPage(page);
    });
}

async function renderInventoryTable() {
    allInventoryForFilter = [];
    currentInventoryPage = 1;
    await loadInventoryPage(currentInventoryPage);
}

function renderInventoryTableHTML(products) {
    const tbody = document.getElementById('inventoryTable');
    if (!tbody) return;
    const startNumber = (currentInventoryPage - 1) * inventoryLimit + 1;
    const langObj = translations[currentLang] || translations['en'];

    tbody.innerHTML = products.map((p, index) => {
        const statusText = p.quantity === 0 ? (langObj.outOfStockText || 'Out of Stock') : (p.quantity <= p.reorderLevel ? (langObj.lowStockText || 'Low Stock') : (langObj.inStockText || 'In Stock'));
        const statusClass = p.quantity === 0 ? 'stock-out' : (p.quantity <= p.reorderLevel ? 'stock-low' : 'stock-in');
        let actions = '';
        if (hasPermission('editProduct')) {
            actions += `<button class="btn btn-sm btn-warning" onclick="updateStock(${p.id})"><i class="fas fa-edit"></i></button> `;
        }
        if (hasPermission('deleteProduct')) {
            actions += `<button class="btn btn-sm btn-danger" onclick="deleteProduct(${p.id})"><i class="fas fa-trash"></i></button>`;
        }
		actions += `<button class="btn btn-sm btn-info" onclick="showStockMovements(${p.id})"><i class="fas fa-history"></i></button> `;
        const imgSrc = p.image ? `/uploads/${p.image}` : null;
        const isActive = p.active == 1;
		//const activeText = isActive ? (langObj.activeText || 'Active') : (langObj.inactiveText || 'Inactive');
        const totalCost = parseFloat(p.total_cost) || 0;
		const avgCost = p.quantity > 0 ? (totalCost / p.quantity).toFixed(2) : '0.00';
		const totalValue = totalCost.toFixed(2);
        return `<tr>
            <td>${startNumber + index}</td>
            <td>${imgSrc ? `<img src="${imgSrc}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;">` : '—'}</td>
            <td>${p.name}</td>
            <td style="font-family:monospace;">${p.supplier_code || '—'}</td>
            <td>${p.sku}</td>
            <td>${p.category}</td>
            <td>${p.quantity}</td>
            <td>${p.reorderLevel !== undefined && p.reorderLevel !== null ? p.reorderLevel : 0}</td>
            <td>${formatPrice(p.price)}</td>
            <td>${formatPrice(avgCost)}</td>
            <td>${formatPrice(totalValue)}</td>
            <td>${p.location_name || '—'}</td>
            <td>${p.size_name || '—'}</td>
            <td>${p.color_name || '—'}</td>
            <td>${p.received_date || '—'}</td>
            <td>${p.expiry_date || '—'}</td>
            <td><span class="stock-status ${statusClass}">${statusText}</span></td>
            <td>${isActive ? `<span style="color:var(--secondary)">${langObj.activeText || 'Active'}</span>` : `<span style="color:var(--danger)">${langObj.inactiveText || 'Inactive'}</span>`}</td>
            <td>${actions}</td>
        </tr>`;
    }).join('');
}

function updateInventorySortArrows() {
    document.querySelectorAll('#inventoryTableMain th[data-sort] .sort-arrow').forEach(arrow => arrow.textContent = '');
    const active = document.querySelector(`#inventoryTableMain th[data-sort="${inventorySort.field}"] .sort-arrow`);
    if (active) active.textContent = inventorySort.order === 'asc' ? ' ▲' : ' ▼';
}

// Existing functions
let currentProduct = null; // لتخزين المنتج الحالي مؤقتاً

window.updateStock = async function(id) {
    if (!hasPermission('inventory')) return;
    
    try {
        const freshData = await apiGetProducts(1, 9999);
        DataStore.setProducts(freshData.products);
    } catch (err) {
        console.warn('Failed to fetch fresh product data, using cache:', err);
    }

    const p = DataStore.getProducts().find(p => p.id === id);
    if (!p) {
        showToast('Product not found', 'error');
        return;
    }
    currentProduct = p;
    const langObj = translations[currentLang] || translations['en'];
    // 1. تحميل جميع القوائم المنسدلة أولاً (بالتوازي)
    await Promise.all([
        loadSuppliersAndCategoriesForEdit(),
        loadEditSizes(),
        loadEditColors(),
        loadEditLocations(),
        loadEditProductTemplates()
    ]);

    document.getElementById('editProductId').value = p.id;
    // document.getElementById('editProductName').value = p.name;
     document.getElementById('editProductTemplate').value = p.template_id || '';
    document.getElementById('editProductSKU').value = p.sku || '';
    document.getElementById('editPurchasePrice').value = parseFloat(p.purchase_price) || 0;
    document.getElementById('editProductSize').value = p.size_id || '';
    document.getElementById('editProductColor').value = p.color_id || '';
    // document.getElementById('editProductTemplate').value = p.template_id || '';
    document.getElementById('editProductLocation').value = p.location_id || '';
    document.getElementById('editProductHasExpiry').checked = p.has_expiry == 1;
    document.getElementById('editReorderLevel').value = p.reorderLevel ?? 0;
    document.getElementById('editCurrentStock').value = p.quantity;
    document.getElementById('editNewStock').value = p.quantity;
    document.getElementById('editProductDescription').value = p.description || '';
    // document.getElementById('editProductLocation').value = p.location || '';
    document.getElementById('editProductReceivedDate').value = p.received_date || '';
    document.getElementById('editProductPrice').value = parseFloat(p.price) || 0; // تأكد من وجود قيمة

    const expiryGroup = document.getElementById('editExpiryDateGroup');
    if (p.has_expiry) {
        expiryGroup.style.display = 'block';
        document.getElementById('editProductExpiryDate').value = p.expiry_date || '';
    } else {
        expiryGroup.style.display = 'none';
        document.getElementById('editProductExpiryDate').value = '';
    }
    document.getElementById('editProductActive').checked = p.active == 1;
    //const totalCost = parseFloat(p.total_cost) || 0;
    //document.getElementById('editUnitCost').value = p.quantity > 0 ? (totalCost / p.quantity).toFixed(2) : p.price.toFixed(2);
    // ✅ حالة المخزون مترجمة
    const stockStatusEl = document.getElementById('editStockStatus');
    if (stockStatusEl) {
        if (p.quantity === 0) {
            stockStatusEl.textContent = langObj.outOfStockText || 'Out of Stock';
            stockStatusEl.style.color = 'var(--danger)';
        } else if (p.quantity <= p.reorderLevel) {
            stockStatusEl.textContent = langObj.lowStockText || 'Low Stock';
            stockStatusEl.style.color = 'var(--warning)';
        } else {
            stockStatusEl.textContent = langObj.inStockText || 'In Stock';
            stockStatusEl.style.color = 'var(--secondary)';
        }
    }

    // await loadSuppliersAndCategoriesForEdit();
    // await loadEditSizes();
    // await loadEditColors();
    // await loadEditLocations();
    // await loadEditProductTemplates();

    // setTimeout(() => {
    //     document.getElementById('editProductCategory').value = p.category || '';
    //     document.getElementById('editProductSupplier').value = p.supplier_id || '';
    // }, 100);

    // تعيين الفئة والمورد (بعد تحميل الخيارات)
    document.getElementById('editProductCategory').value = p.category || '';
    document.getElementById('editProductSupplier').value = p.supplier_id || '';

    document.getElementById('editProductModal').classList.add('active');
};

// دالة مساعدة لتحميل الموردين والفئات دون تفريغ باقي الحقول
async function loadSuppliersAndCategoriesForEdit() {
    const apiSuppliersData = await apiGetSuppliers(1, 9999);
    DataStore.setSuppliers(apiSuppliersData.suppliers);
    const langObj = translations[currentLang] || translations['en'];
    
     // ✅ جلب المنتجات (للتأكد من وجود الفئات المحدثة)
    const apiProductsData = await apiGetProducts(1, 9999);
    DataStore.setProducts(apiProductsData.products);


    //console.log('🟣 Products fetched for edit:', apiProductsData.products);


    const supplierSelect = document.getElementById('editProductSupplier');
    if (supplierSelect) {
        supplierSelect.innerHTML = '';
        DataStore.getSuppliers().forEach(s => {
            supplierSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.supplier_code})</option>`;
        });
    }

    const catSelect = document.getElementById('editProductCategory');
    if (catSelect) {
        const cats = await loadAllCategories();
        // const cats = [...new Set(
        //     DataStore.getProducts()
        //         //.filter(p => p.name !== '__category_placeholder__')
        //         .map(p => p.category)
        //         .filter(Boolean)
        // )].sort();
        
        catSelect.innerHTML = `<option value="">${langObj.selectCategoryText || 'Select category'}</option>`;
        cats.forEach(c => {
            catSelect.innerHTML += `<option value="${c.name}">${c.name}</option>`;
        });
    }
}

window.deleteProduct = async function(id) {
    if (!hasPermission('addProduct')) return;
    if (!confirm('Delete this product?')) return;
    try {
        await apiDeleteProduct(id);
        allInventoryForFilter = [];
        currentInventoryPage = 1;
        await loadInventoryPage(currentInventoryPage);
		DataStore.removeProduct(id);
        renderDashboardInventory();
        updateDashboardStats();
    } catch (err) { showToast(err.message, 'error'); }
};

// تحميل قائمة الموردين والفئات
async function loadSuppliersAndCategories() {
    const apiSuppliersData = await apiGetSuppliers(1, 9999);
    DataStore.setSuppliers(apiSuppliersData.suppliers);
    const langObj = translations[currentLang] || translations['en'];
    
    const supplierSelect = document.getElementById('productSupplier');
    if (supplierSelect) {
        supplierSelect.innerHTML = '';
        DataStore.getSuppliers().forEach(s => {
            supplierSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.supplier_code})</option>`;
        });
    }

    const catSelect = document.getElementById('productCategory');
    if (catSelect) {
        const cats = await loadAllCategories();
        //const cats = [...new Set(
        //DataStore.getProducts()
        //.filter(p => p.name !== '__category_placeholder__')
        //.map(p => p.category)
        //.filter(Boolean)
        //)].sort();
        catSelect.innerHTML = `<option value="">${langObj.selectCategoryText || 'Select category'}</option>`;
        cats.forEach(c => {
            catSelect.innerHTML += `<option value="${c.name}">${c.name}</option>`;
        });
    }
    if (supplierSelect.options.length > 0) supplierSelect.selectedIndex = 0;
    if (catSelect && catSelect.options.length > 0) catSelect.selectedIndex = 0;
}

function resetProductForm() {
    // document.getElementById('productName').value = '';
    document.getElementById('productSKU').value = '';
    document.getElementById('productTemplate').value = '';
    document.getElementById('productCategory').value = '';
    document.getElementById('productPurchasePrice').value = '';
    document.getElementById('productSize').value = '';
    document.getElementById('productColor').value = '';
    // document.getElementById('productTemplate').value = '';
    document.getElementById('productLocation').value = '';
    document.getElementById('productHasExpiry').checked = false;
    document.getElementById('expiryDateGroup').style.display = 'none';
    document.getElementById('productExpiryDate').value = '';
    const supSel = document.getElementById('productSupplier');
	if (supSel && supSel.options.length > 0) supSel.selectedIndex = 0;
    document.getElementById('productQuantity').value = 10;
    document.getElementById('reorderLevel').value = 5;
    document.getElementById('productPrice').value = 15.00;
    document.getElementById('productDescription').value = '';
    // document.getElementById('productLocation').value = '';
    document.getElementById('productReceivedDate').value = '';
    document.getElementById('productExpiryDate').value = '';
    document.getElementById('productActive').checked = true;
    document.getElementById('productImage').value = '';
}

async function showStockMovements(productId) {
    const res = await fetch(`/api/stock-movements?product_id=${productId}&limit=100`, {
        headers: { 'Authorization': `Bearer ${appState.token}` }
    });
    const data = await res.json();
    const content = document.getElementById('stockMovementsContent');
    if (data.movements.length === 0) {
        content.innerHTML = '<p>No movements found.</p>';
    } else {
        content.innerHTML = `
            <table class="inventory-table">
                <thead><tr><th>Date</th><th>Type</th><th>Change</th><th>Reason</th><th>User</th></tr></thead>
                <tbody>${data.movements.map(m => `
                    <tr>
                        <td>${new Date(m.created_at).toLocaleString()}</td>
                        <td>${m.type}</td>
                        <td>${m.quantity_change > 0 ? '+' : ''}${m.quantity_change}</td>
                        <td>${m.reason || '-'}</td>
                        <td>${m.user_name || '-'}</td>
                    </tr>
                `).join('')}</tbody>
            </table>
        `;
    }
    document.getElementById('stockMovementsModal').classList.add('active');
}

async function loadProductTemplates() {
    // const res = await api('GET', '/product-templates?limit=999');
    // const res = await api('GET', '/products/product-templates?limit=999');
    const res = await apiGetProductTemplates();
    const sel = document.getElementById('productTemplate');
    sel.innerHTML = '<option value="">Select template</option>';
    res.data.forEach(t => {
        sel.innerHTML += `<option value="${t.id}">${t.name}</option>`;
    });
}

async function loadLocations() {
    // const res = await api('GET', '/locations?limit=999');
    // const res = await api('GET', '/products/locations?limit=999');
    const res = await apiGetLocations();
    const sel = document.getElementById('productLocation');
    sel.innerHTML = '<option value="">Select location</option>';
    res.data.forEach(l => {
        sel.innerHTML += `<option value="${l.id}">${l.name}</option>`;
    });
}

async function loadSizes() {
    const res = await apiGetSizes();//api('GET', '/products/sizes');
    const sel = document.getElementById('productSize');
    sel.innerHTML = '<option value="">Select size</option>';
    res.data.forEach(s => {
        sel.innerHTML += `<option value="${s.id}">${s.name}</option>`;
    });
}

async function loadColors() {
    const res = await apiGetColors();//api('GET', '/products/colors');
    const sel = document.getElementById('productColor');
    sel.innerHTML = '<option value="">Select color</option>';
    res.data.forEach(c => {
        sel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
}
// For edit modal
async function loadEditProductTemplates() {
    const res = await apiGetProductTemplates();
    const sel = document.getElementById('editProductTemplate');
    sel.innerHTML = '<option value="">Select template</option>';
    res.data.forEach(t => {
        sel.innerHTML += `<option value="${t.id}">${t.name}</option>`;
    });
}

async function loadEditLocations() {
    const res = await apiGetLocations();
    const sel = document.getElementById('editProductLocation');
    sel.innerHTML = '<option value="">Select location</option>';
    res.data.forEach(l => {
        sel.innerHTML += `<option value="${l.id}">${l.name}</option>`;
    });
}

async function loadEditSizes() {
    const res = await apiGetSizes();//api('GET', '/products/sizes');
    const sel = document.getElementById('editProductSize');
    sel.innerHTML = '<option value="">Select size</option>';
    res.data.forEach(s => {
        sel.innerHTML += `<option value="${s.id}">${s.name}</option>`;
    });
}

async function loadEditColors() {
    const res = await apiGetColors();//api('GET', '/products/colors');
    const sel = document.getElementById('editProductColor');
    sel.innerHTML = '<option value="">Select color</option>';
    res.data.forEach(c => {
        sel.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });
}

async function loadAllCategories() {
    try {
        const result = await apiGetCategories();
        return result.data || [];
    } catch (err) {
        console.error('Failed to load categories:', err);
        return [];
    }
}