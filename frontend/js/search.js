// search.js - Global Search
let searchTimeout;
let searchResults = [];

document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('globalSearchInput');
    const searchDropdown = document.getElementById('globalSearchDropdown');
    const searchResultsContainer = document.getElementById('globalSearchResults');

    if (!searchInput || !searchDropdown) return;

    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        const q = searchInput.value.trim();
        if (q.length < 2) {
            searchDropdown.classList.remove('active');
            return;
        }
        searchTimeout = setTimeout(() => performSearch(q), 400);
    });

    // إغلاق القائمة عند الضغط بره
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.global-search-container')) {
            searchDropdown.classList.remove('active');
        }
    });

    async function performSearch(q) {
        try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
                headers: { 'Authorization': `Bearer ${appState.token}` }
            });
            if (!res.ok) return;
            const data = await res.json();
            searchResults = data.results;
            renderSearchResults();
            searchDropdown.classList.add('active');
        } catch (e) {}
    }

    function renderSearchResults() {
        if (searchResults.length === 0) {
            searchResultsContainer.innerHTML = '<div style="padding:15px;text-align:center;">No results found</div>';
            return;
        }
        searchResultsContainer.innerHTML = searchResults.map(r => `
            <div class="search-result-item" data-url="${r.url}" data-id="${r.id}" data-type="${r.type}">
                <span class="search-result-type">${r.type}</span>
                <strong>${r.title}</strong>
                <small>${r.subtitle}</small>
            </div>
        `).join('');

        // التعامل مع الضغط على نتيجة
        searchResultsContainer.querySelectorAll('.search-result-item').forEach(item => {
            item.addEventListener('click', () => {
                const url = item.dataset.url;
                const id = item.dataset.id;
                const type = item.dataset.type;
                
                // الانتقال للصفحة
                if (typeof navigateToPage === 'function') {
                    navigateToPage(url);
                }
                
                // ممكن نضيف تركيز على العنصر بعد الانتقال (اختياري)
                searchDropdown.classList.remove('active');
                document.getElementById('globalSearchInput').value = '';
            });
        });
    }
});