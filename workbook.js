/* ==========================================================================
   Antigravity Workbook - Spreadsheet Grid & File I/O (workbook.js)
   ========================================================================== */

import { state, registerDataset, showToast, updateDashboardOverview } from './app.js';

// Grid rendering details
let gridCurrentPage = 1;
let gridSortColumn = null;
let gridSortDirection = 'asc'; // 'asc' or 'desc'

export function initWorkbook() {
    setupGridToolbar();
    setupGridPagination();
}

// Set up event listeners for Workbook page toolbar
function setupGridToolbar() {
    // Add Row
    document.getElementById('toolbar-add-row')?.addEventListener('click', () => {
        const activeSet = state.datasets[state.activeDataset];
        if (!activeSet) return;
        
        // Build new blank row
        const newRow = {};
        activeSet.headers.forEach(h => {
            newRow[h] = '';
        });
        activeSet.rows.push(newRow);
        
        // Re-render
        renderGrid();
        updateDashboardOverview();
        showToast('Inserted blank row at bottom of workbook', 'success');
    });

    // Add Column Modal Opening
    const addColBtn = document.getElementById('toolbar-add-col');
    const modal = document.getElementById('add-col-modal');
    if (addColBtn && modal) {
        addColBtn.addEventListener('click', () => {
            modal.classList.add('active');
            const colNameInput = document.getElementById('modal-col-name');
            if (colNameInput) {
                colNameInput.value = '';
                colNameInput.focus();
            }
        });
    }

    // Modal Save Column
    document.getElementById('modal-col-save-btn')?.addEventListener('click', () => {
        const nameInput = document.getElementById('modal-col-name');
        const typeSelect = document.getElementById('modal-col-type');
        const defaultInput = document.getElementById('modal-col-default');
        
        if (!nameInput || !nameInput.value.trim()) {
            showToast('Column name cannot be blank', 'error');
            return;
        }

        const colName = nameInput.value.trim().replace(/[\[\]]/g, ''); // Remove brackets if typed
        const activeSet = state.datasets[state.activeDataset];

        if (activeSet.headers.includes(colName)) {
            showToast('A column with this name already exists', 'error');
            return;
        }

        // Register column in dataset
        activeSet.headers.push(colName);
        const defaultValue = defaultInput ? defaultInput.value : '';
        
        // Apply default values to existing rows
        activeSet.rows.forEach(row => {
            row[colName] = defaultValue;
        });

        // Close modal and refresh
        document.getElementById('add-col-modal')?.classList.remove('active');
        renderGrid();
        updateDashboardOverview();
        showToast(`Column "${colName}" added successfully`, 'success');
    });

    // Delete Active Column
    document.getElementById('toolbar-delete-col')?.addEventListener('click', () => {
        const activeSet = state.datasets[state.activeDataset];
        if (!activeSet) return;

        // Ask which column to delete (prompt is acceptable here for selection helper)
        const colListStr = activeSet.headers.join('\n');
        const colToDelete = prompt(`Enter column name to delete:\n\nAvailable columns:\n${colListStr}`);
        
        if (!colToDelete) return;
        const index = activeSet.headers.indexOf(colToDelete.trim());
        if (index === -1) {
            showToast(`Column "${colToDelete}" not found`, 'error');
            return;
        }

        if (activeSet.headers.length <= 1) {
            showToast('Cannot delete the last remaining column', 'error');
            return;
        }

        // Remove from headers and delete from all rows
        activeSet.headers.splice(index, 1);
        activeSet.rows.forEach(row => {
            delete row[colToDelete];
        });

        renderGrid();
        updateDashboardOverview();
        showToast(`Deleted column: ${colToDelete}`, 'success');
    });

    // Grid Search Input Listener
    document.getElementById('grid-search')?.addEventListener('input', () => {
        gridCurrentPage = 1;
        renderGrid();
    });

    // Export CSV
    document.getElementById('export-csv-btn')?.addEventListener('click', () => {
        const activeSet = state.datasets[state.activeDataset];
        if (!activeSet) return;

        let csvContent = activeSet.headers.join(',') + '\n';
        activeSet.rows.forEach(row => {
            const rowValues = activeSet.headers.map(h => {
                let cellVal = row[h] !== undefined ? String(row[h]) : '';
                // Escape quotes and wrap commas in quotes
                if (cellVal.includes(',') || cellVal.includes('"') || cellVal.includes('\n')) {
                    cellVal = `"${cellVal.replace(/"/g, '""')}"`;
                }
                return cellVal;
            });
            csvContent += rowValues.join(',') + '\n';
        });

        downloadFile(csvContent, 'text/csv', `${state.activeDataset.split('.')[0]}_export.csv`);
    });

    // Export JSON
    document.getElementById('export-json-btn')?.addEventListener('click', () => {
        const activeSet = state.datasets[state.activeDataset];
        if (!activeSet) return;

        const jsonContent = JSON.stringify(activeSet.rows, null, 2);
        downloadFile(jsonContent, 'application/json', `${state.activeDataset.split('.')[0]}_export.json`);
    });
}

// Download File Helper
function downloadFile(content, contentType, fileName) {
    const blob = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported download file: ${fileName}`, 'success');
}

// Pagination Event bindings
function setupGridPagination() {
    const sizeSelect = document.getElementById('pagination-size');
    const prevBtn = document.getElementById('pagination-prev');
    const nextBtn = document.getElementById('pagination-next');

    sizeSelect?.addEventListener('change', () => {
        gridCurrentPage = 1;
        renderGrid();
    });

    prevBtn?.addEventListener('click', () => {
        if (gridCurrentPage > 1) {
            gridCurrentPage--;
            renderGrid();
        }
    });

    nextBtn?.addEventListener('click', () => {
        gridCurrentPage++;
        renderGrid();
    });
}

// Inline CSV Parser
export function handleCSVImport(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        try {
            const { headers, rows } = parseCSVText(text);
            registerDataset(file.name, headers, rows);
            showToast(`Imported ${file.name} successfully (${rows.length} rows)`, 'success');
        } catch (error) {
            showToast(`Failed to parse CSV: ${error.message}`, 'error');
        }
    };
    reader.readAsText(file);
}

// Robust CSV Parsing logic (handles quotes and commas)
function parseCSVText(text) {
    const rows = [];
    let currentRow = [''];
    let inQuotes = false;

    // Scan char by char
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const next = text[i + 1];

        if (c === '"') {
            if (inQuotes && next === '"') {
                // Double quote inside quotes means literal quote
                currentRow[currentRow.length - 1] += '"';
                i++; // Skip next quote
            } else {
                // Toggle quote state
                inQuotes = !inQuotes;
            }
        } else if (c === ',' && !inQuotes) {
            // New column cell
            currentRow.push('');
        } else if ((c === '\r' || c === '\n') && !inQuotes) {
            // New row
            if (c === '\r' && next === '\n') {
                i++; // Skip \n
            }
            if (currentRow.length > 1 || currentRow[0] !== '') {
                rows.push(currentRow);
            }
            currentRow = [''];
        } else {
            // Regular character
            currentRow[currentRow.length - 1] += c;
        }
    }
    // Push final row if any remaining
    if (currentRow.length > 1 || currentRow[0] !== '') {
        rows.push(currentRow);
    }

    if (rows.length === 0) {
        throw new Error('CSV is empty or could not be split into rows.');
    }

    // First row is header
    const rawHeaders = rows[0];
    const headers = rawHeaders.map((h, index) => {
        let cleanHeader = h.trim();
        if (!cleanHeader) cleanHeader = `Column_${index + 1}`;
        return cleanHeader;
    });

    // Build row objects
    const dataRows = [];
    for (let r = 1; r < rows.length; r++) {
        const rawRow = rows[r];
        const rowObj = {};
        headers.forEach((h, colIndex) => {
            let val = rawRow[colIndex] !== undefined ? rawRow[colIndex].trim() : '';
            // Try to auto-parse numbers to enable calculations immediately
            if (val !== '' && !isNaN(val)) {
                rowObj[h] = Number(val);
            } else {
                rowObj[h] = val;
            }
        });
        dataRows.push(rowObj);
    }

    return { headers, rows: dataRows };
}

// Master grid renderer
export function renderGrid() {
    const activeSet = state.datasets[state.activeDataset];
    const table = document.getElementById('main-grid-element');
    if (!activeSet || !table) return;

    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    // Apply Filters & Search keyword matching
    const searchVal = document.getElementById('grid-search')?.value.toLowerCase() || '';
    
    // Filter dataset rows
    let workingRows = activeSet.rows;
    if (searchVal) {
        workingRows = workingRows.filter(row => {
            return activeSet.headers.some(h => {
                return String(row[h]).toLowerCase().includes(searchVal);
            });
        });
    }

    // Apply column sorting
    if (gridSortColumn) {
        workingRows.sort((a, b) => {
            let aVal = a[gridSortColumn];
            let bVal = b[gridSortColumn];
            
            // Handle number comparison vs string comparison
            if (typeof aVal === 'number' && typeof bVal === 'number') {
                return gridSortDirection === 'asc' ? aVal - bVal : bVal - aVal;
            } else {
                aVal = String(aVal).toLowerCase();
                bVal = String(bVal).toLowerCase();
                if (aVal < bVal) return gridSortDirection === 'asc' ? -1 : 1;
                if (aVal > bVal) return gridSortDirection === 'asc' ? 1 : -1;
                return 0;
            }
        });
    }

    // Pagination details
    const paginationSize = Number(document.getElementById('pagination-size')?.value || 30);
    const totalRows = workingRows.length;
    const maxPage = Math.max(1, Math.ceil(totalRows / paginationSize));
    
    if (gridCurrentPage > maxPage) {
        gridCurrentPage = maxPage;
    }

    const startIdx = (gridCurrentPage - 1) * paginationSize;
    const endIdx = Math.min(startIdx + paginationSize, totalRows);
    const paginatedRows = workingRows.slice(startIdx, endIdx);

    // 1. Render Headers
    const headerRow = document.createElement('tr');
    activeSet.headers.forEach(h => {
        const th = document.createElement('th');
        th.innerHTML = `${h} ${gridSortColumn === h ? (gridSortDirection === 'asc' ? '▲' : '▼') : ''}`;
        th.addEventListener('click', () => {
            if (gridSortColumn === h) {
                gridSortDirection = gridSortDirection === 'asc' ? 'desc' : 'asc';
            } else {
                gridSortColumn = h;
                gridSortDirection = 'asc';
            }
            renderGrid();
        });
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    // 2. Render Rows
    if (paginatedRows.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = activeSet.headers.length;
        td.className = 'no-data-placeholder';
        td.textContent = 'No records found matching current query criteria.';
        tr.appendChild(td);
        tbody.appendChild(tr);
    } else {
        paginatedRows.forEach((row, paginatedIdx) => {
            const actualRowIdx = startIdx + paginatedIdx;
            const tr = document.createElement('tr');
            
            activeSet.headers.forEach(h => {
                const td = document.createElement('td');
                td.className = 'editable';
                td.textContent = row[h] !== undefined ? row[h] : '';
                
                // Double click cell to edit
                td.addEventListener('dblclick', () => {
                    makeCellEditable(td, actualRowIdx, h);
                });
                
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
    }

    // 3. Update Pagination Text and Actions
    const infoSpan = document.getElementById('pagination-info');
    if (infoSpan) {
        if (totalRows === 0) {
            infoSpan.textContent = 'Showing 0 to 0 of 0 rows';
        } else {
            infoSpan.textContent = `Showing ${startIdx + 1} to ${endIdx} of ${totalRows} rows`;
        }
    }

    const prevBtn = document.getElementById('pagination-prev');
    const nextBtn = document.getElementById('pagination-next');
    if (prevBtn) prevBtn.disabled = gridCurrentPage === 1;
    if (nextBtn) nextBtn.disabled = gridCurrentPage === maxPage;

    // Render Page Number Indicators
    const pagesContainer = document.getElementById('pagination-pages-container');
    if (pagesContainer) {
        pagesContainer.innerHTML = '';
        const limitRange = 3; // Show active page, and limit offset labels
        
        for (let p = 1; p <= maxPage; p++) {
            if (p === 1 || p === maxPage || (p >= gridCurrentPage - limitRange && p <= gridCurrentPage + limitRange)) {
                const pageBtn = document.createElement('button');
                pageBtn.className = `page-num ${p === gridCurrentPage ? 'active' : ''}`;
                pageBtn.textContent = p;
                pageBtn.addEventListener('click', () => {
                    gridCurrentPage = p;
                    renderGrid();
                });
                pagesContainer.appendChild(pageBtn);
            } else if (p === gridCurrentPage - limitRange - 1 || p === gridCurrentPage + limitRange + 1) {
                const dots = document.createElement('span');
                dots.textContent = '...';
                dots.style.margin = '0 4px';
                pagesContainer.appendChild(dots);
            }
        }
    }
}

// Convert cell to input editor
function makeCellEditable(td, rowIdx, colName) {
    if (td.querySelector('input')) return; // Already editing

    const activeSet = state.datasets[state.activeDataset];
    const originalValue = activeSet.rows[rowIdx][colName];
    
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-editor';
    input.value = originalValue !== undefined ? originalValue : '';
    
    td.textContent = '';
    td.appendChild(input);
    input.focus();
    input.select();

    const finishEdit = () => {
        let newValue = input.value.trim();
        
        // Auto convert type if numeric
        if (newValue !== '' && !isNaN(newValue)) {
            newValue = Number(newValue);
        }

        activeSet.rows[rowIdx][colName] = newValue;
        td.textContent = newValue;
        
        // If values changed, update dashboard cards as numbers might have calculated totals
        updateDashboardOverview();
    };

    input.addEventListener('blur', finishEdit);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            finishEdit();
        }
        if (e.key === 'Escape') {
            input.value = originalValue; // Reset
            finishEdit();
        }
    });
}

// Generate Realistic Datasets on Initialization
export function loadSampleData() {
    // 1. Q2 Sales Performance Dataset
    const salesHeaders = ['Date', 'Region', 'ProductCategory', 'Quantity', 'UnitPrice', 'Revenue', 'SalesRep'];
    const regions = ['North America', 'Europe', 'Asia-Pacific', 'Latin America'];
    const categories = ['Hardware', 'Software Licenses', 'Consulting Services', 'Cloud Subscriptions'];
    const salesReps = ['Sarah Jenkins', 'Alex Rivera', 'Kenji Sato', 'Emma Dupont', 'Michael Chang'];
    
    const salesRows = [];
    const baseDate = new Date(2026, 3, 1); // April 1, 2026
    
    for (let i = 0; i < 45; i++) {
        const qty = Math.floor(Math.random() * 20) + 1;
        const uPrice = categories[i % categories.length] === 'Hardware' ? 1200 :
                       categories[i % categories.length] === 'Software Licenses' ? 450 :
                       categories[i % categories.length] === 'Consulting Services' ? 150 : 85;
                       
        const rev = qty * uPrice;
        const dateObj = new Date(baseDate.getTime() + i * 24 * 60 * 60 * 1000 * 1.5);
        const dateStr = dateObj.toISOString().split('T')[0];

        salesRows.push({
            'Date': dateStr,
            'Region': regions[i % regions.length],
            'ProductCategory': categories[i % categories.length],
            'Quantity': qty,
            'UnitPrice': uPrice,
            'Revenue': rev,
            'SalesRep': salesReps[i % salesReps.length]
        });
    }
    registerDataset('sales_performance_q2.csv', salesHeaders, salesRows);

    // 2. Marketing Campaigns Analytics Dataset
    const marketHeaders = ['CampaignName', 'Channel', 'AdSpend', 'Clicks', 'Impressions', 'Conversions'];
    const campaigns = ['Spring Renewal Promo', 'Developer Outreach DevFest', 'Cloud Tier Launch', 'Retargeting Flow Q2', 'Influencer Tech Partnership'];
    const channels = ['Search Ads', 'Social Media', 'Developer Blogs', 'Email Newsletter', 'Video Platform'];
    
    const marketRows = [];
    campaigns.forEach((c, idx) => {
        channels.forEach(ch => {
            const spend = Math.floor(Math.random() * 4000) + 500;
            const impressions = spend * (Math.floor(Math.random() * 8) + 15);
            const clicks = Math.floor(impressions * (Math.random() * 0.04 + 0.015));
            const conversions = Math.floor(clicks * (Math.random() * 0.08 + 0.03));
            
            marketRows.push({
                'CampaignName': c,
                'Channel': ch,
                'AdSpend': spend,
                'Clicks': clicks,
                'Impressions': impressions,
                'Conversions': conversions
            });
        });
    });
    registerDataset('marketing_analytics.csv', marketHeaders, marketRows);

    // Set default active dataset
    registerDataset('sales_performance_q2.csv', salesHeaders, salesRows);
}
