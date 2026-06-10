/* ==========================================================================
   Antigravity Workbook - Data Analysis & Calculations (analysis.js)
   ========================================================================== */

import { state, showToast, updateDashboardOverview, setActiveDataset, registerDataset } from './app.js';
import { renderGrid } from './workbook.js';

// Holds currently configured filters list
let activeFilterRules = []; 

export function initAnalysis() {
    setupFormulaCalculator();
    setupFiltersBuilder();
    setupAggregator();
}

// Update helper elements when active dataset changes
export function updateAnalysisUI() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    // 1. Populate formula calculation helper tags
    const helperContainer = document.getElementById('formula-columns-helper');
    if (helperContainer) {
        helperContainer.innerHTML = '';
        // Only show numerical or relevant columns for arithmetic formulas
        activeSet.headers.forEach(h => {
            const btn = document.createElement('button');
            btn.className = 'helper-tag-btn';
            btn.textContent = `[${h}]`;
            btn.addEventListener('click', () => {
                insertTextAtCursor(document.getElementById('formula-expression'), `[${h}]`);
            });
            helperContainer.appendChild(btn);
        });
    }

    // 2. Refresh dropdown choices in Aggregator
    const groupColSelect = document.getElementById('agg-group-col');
    const targetColSelect = document.getElementById('agg-target-col');

    if (groupColSelect && targetColSelect) {
        groupColSelect.innerHTML = '';
        targetColSelect.innerHTML = '';

        activeSet.headers.forEach(h => {
            const opt1 = document.createElement('option');
            opt1.value = h;
            opt1.textContent = h;
            groupColSelect.appendChild(opt1);

            const opt2 = document.createElement('option');
            opt2.value = h;
            opt2.textContent = h;
            targetColSelect.appendChild(opt2);
        });

        // Smart defaults
        // Pick ProductCategory or Region for grouping if available
        const groupDefault = activeSet.headers.find(h => h.includes('Category') || h.includes('Region') || h.includes('Channel') || h.includes('Name')) || activeSet.headers[0];
        const targetDefault = activeSet.headers.find(h => h.includes('Revenue') || h.includes('Spend') || h.includes('Clicks') || h.includes('Quantity') || h.includes('Sales')) || activeSet.headers[0];
        
        groupColSelect.value = groupDefault;
        targetColSelect.value = targetDefault;
    }

    // 3. Clear/sync filter dropdown selections
    refreshFilterSelects();
}

// Textarea cursor insertion helper
function insertTextAtCursor(textarea, text) {
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const val = textarea.value;
    textarea.value = val.substring(0, start) + text + val.substring(end);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + text.length;
}

// Column Formula Calculator Engine
function setupFormulaCalculator() {
    const applyBtn = document.getElementById('apply-formula-btn');
    if (!applyBtn) return;

    applyBtn.addEventListener('click', () => {
        const activeSet = state.datasets[state.activeDataset];
        if (!activeSet) return;

        const colNameInput = document.getElementById('formula-col-name');
        const exprInput = document.getElementById('formula-expression');

        if (!colNameInput || !exprInput) return;

        const newColName = colNameInput.value.trim().replace(/[\[\]]/g, '');
        const expression = exprInput.value.trim();

        if (!newColName) {
            showToast('Please specify a valid column name', 'warning');
            return;
        }

        if (!expression) {
            showToast('Please write a formula expression', 'warning');
            return;
        }

        try {
            // Compile Javascript evaluation function
            // Replace [ColumnName] with row['ColumnName'] safely
            let jsExpression = expression;
            activeSet.headers.forEach(h => {
                // Escape brackets and name for regex replacement
                const regex = new RegExp(`\\[${h.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\]`, 'g');
                jsExpression = jsExpression.replace(regex, `row['${h}']`);
            });

            // Double check if there are unresolved bracket fields left in expression
            const unescapedBrackets = jsExpression.match(/\[(.*?)\]/);
            if (unescapedBrackets) {
                throw new Error(`Unrecognized column reference: ${unescapedBrackets[0]}`);
            }

            // Test compile evaluation logic
            const evalFn = new Function('row', `try { return (${jsExpression}); } catch(e) { return null; }`);

            // Apply calculation row-by-row
            activeSet.rows.forEach(row => {
                const res = evalFn(row);
                // Assign value (round numbers to 2 decimal places if numerical)
                if (typeof res === 'number' && !isNaN(res)) {
                    row[newColName] = Math.round(res * 100) / 100;
                } else {
                    row[newColName] = res === null ? '' : res;
                }
            });

            // Register column in headers list if not already there
            if (!activeSet.headers.includes(newColName)) {
                activeSet.headers.push(newColName);
            }

            // Sync visual grid
            renderGrid();
            updateDashboardOverview();
            updateAnalysisUI();
            
            showToast(`Calculated custom column: ${newColName}`, 'success');
            colNameInput.value = '';
            exprInput.value = '';
        } catch (err) {
            showToast(`Evaluation error: ${err.message}`, 'error');
        }
    });
}

// Dynamic Filter Builder Setup
function setupFiltersBuilder() {
    const addRuleBtn = document.getElementById('add-filter-rule-btn');
    const applyBtn = document.getElementById('apply-filters-btn');
    const clearBtn = document.getElementById('clear-filters-btn');
    
    // Add default filter rule row on initial load
    addRuleBtn?.addEventListener('click', () => addFilterRow());
    
    applyBtn?.addEventListener('click', () => {
        applyFilterRules();
    });

    clearBtn?.addEventListener('click', () => {
        clearFilterRules();
    });
}

// Append rule UI components
function addFilterRow(col = '', op = '==', val = '') {
    const builderList = document.getElementById('filters-builder-list');
    const activeSet = state.datasets[state.activeDataset];
    if (!builderList || !activeSet) return;

    const row = document.createElement('div');
    row.className = 'filter-rule-row';

    // 1. Column selector
    const colSelect = document.createElement('select');
    colSelect.className = 'styled-select filter-col';
    activeSet.headers.forEach(h => {
        const opt = document.createElement('option');
        opt.value = h;
        opt.textContent = h;
        if (h === col) opt.selected = true;
        colSelect.appendChild(opt);
    });

    // 2. Operator selector
    const opSelect = document.createElement('select');
    opSelect.className = 'styled-select filter-op';
    const ops = [
        { val: '==', txt: 'Equals' },
        { val: '!=', txt: 'Not Equals' },
        { val: '>', txt: 'Greater Than' },
        { val: '<', txt: 'Less Than' },
        { val: 'contains', txt: 'Contains' },
        { val: 'starts_with', txt: 'Starts With' }
    ];
    ops.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o.val;
        opt.textContent = o.txt;
        if (o.val === op) opt.selected = true;
        opSelect.appendChild(opt);
    });

    // 3. Target Input
    const valInput = document.createElement('input');
    valInput.type = 'text';
    valInput.className = 'styled-input filter-val';
    valInput.placeholder = 'Value...';
    valInput.value = val;

    // 4. Delete row button
    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-icon btn-sm';
    delBtn.innerHTML = '<i data-lucide="x"></i>';
    delBtn.addEventListener('click', () => {
        row.remove();
        updateFilterCountStatus();
    });

    row.appendChild(colSelect);
    row.appendChild(opSelect);
    row.appendChild(valInput);
    row.appendChild(delBtn);

    builderList.appendChild(row);
    if (window.lucide) window.lucide.createIcons();
    
    updateFilterCountStatus();
}

function refreshFilterSelects() {
    const builderList = document.getElementById('filters-builder-list');
    if (builderList) {
        builderList.innerHTML = '';
        // Create one clean row initially
        addFilterRow();
    }
}

function updateFilterCountStatus() {
    const rows = document.querySelectorAll('.filter-rule-row');
    const info = document.getElementById('filter-results-info');
    if (!info) return;

    if (rows.length === 0) {
        info.textContent = 'No filters configured.';
    } else {
        info.textContent = `${rows.length} rule(s) defined. Click "Apply Filters" to run.`;
    }
}

// Evaluate and apply active rules list
export function applyFilterRules() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    const rules = [];
    const ruleElements = document.querySelectorAll('.filter-rule-row');
    
    ruleElements.forEach(el => {
        const col = el.querySelector('.filter-col').value;
        const op = el.querySelector('.filter-op').value;
        const val = el.querySelector('.filter-val').value.trim();
        
        if (val !== '') {
            rules.push({ col, op, val });
        }
    });

    if (rules.length === 0) {
        // Reset back to normal rows
        activeSet.rows = JSON.parse(JSON.stringify(activeSet.originalRows));
        renderGrid();
        updateDashboardOverview();
        showToast('All filters cleared', 'info');
        return;
    }

    // Run filtration from original backup row array to keep mutations clean
    let filtered = JSON.parse(JSON.stringify(activeSet.originalRows));

    rules.forEach(rule => {
        filtered = filtered.filter(row => {
            let cellVal = row[rule.col];
            let compareVal = rule.val;

            // Handle numbers conversion for math filters
            if (typeof cellVal === 'number' || !isNaN(cellVal)) {
                cellVal = Number(cellVal);
                compareVal = Number(compareVal);
            } else {
                cellVal = String(cellVal).toLowerCase();
                compareVal = String(compareVal).toLowerCase();
            }

            switch (rule.op) {
                case '==': return cellVal === compareVal;
                case '!=': return cellVal !== compareVal;
                case '>':  return cellVal > compareVal;
                case '<':  return cellVal < compareVal;
                case 'contains': return String(cellVal).toLowerCase().includes(String(rule.val).toLowerCase());
                case 'starts_with': return String(cellVal).toLowerCase().startsWith(String(rule.val).toLowerCase());
                default: return true;
            }
        });
    });

    activeSet.rows = filtered;
    renderGrid();
    updateDashboardOverview();

    const info = document.getElementById('filter-results-info');
    if (info) {
        const percentage = Math.round((filtered.length / activeSet.originalRows.length) * 100);
        info.textContent = `Applied ${rules.length} filters. Showing ${filtered.length} of ${activeSet.originalRows.length} rows (${percentage}% of dataset).`;
    }

    showToast(`Filtered down to ${filtered.length} rows`, 'success');
}

// Clear Filters action
export function clearFilterRules() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    activeSet.rows = JSON.parse(JSON.stringify(activeSet.originalRows));
    
    // Clear builder DOM
    const builderList = document.getElementById('filters-builder-list');
    if (builderList) builderList.innerHTML = '';
    
    // Add single blank row back
    addFilterRow();

    renderGrid();
    updateDashboardOverview();
    showToast('Dataset filters reset', 'info');
}

// Group By / Aggregation logic
let lastAggResult = null; // Store last calculated pivot sheet to support exports

function setupAggregator() {
    const runBtn = document.getElementById('run-aggregation-btn');
    const exportSheetBtn = document.getElementById('agg-sheet-export-btn');

    runBtn?.addEventListener('click', () => {
        runAggregation();
    });

    exportSheetBtn?.addEventListener('click', () => {
        exportAggregatedSheet();
    });
}

export function runAggregation() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    const groupCol = document.getElementById('agg-group-col').value;
    const targetCol = document.getElementById('agg-target-col').value;
    const operation = document.getElementById('agg-operation').value;

    if (!groupCol || !targetCol) {
        showToast('Please select columns to aggregate', 'warning');
        return;
    }

    // Calculate grouping aggregates
    const groups = {};
    activeSet.rows.forEach(row => {
        const key = row[groupCol] !== undefined && row[groupCol] !== '' ? String(row[groupCol]) : '(Blank)';
        const val = Number(row[targetCol]);
        
        if (!groups[key]) {
            groups[key] = [];
        }
        if (!isNaN(val)) {
            groups[key].push(val);
        } else if (operation === 'COUNT') {
            groups[key].push(row[targetCol]);
        }
    });

    // Compute pivot rows
    const resultRows = [];
    const valColName = `${operation}_of_${targetCol}`;

    Object.keys(groups).forEach(groupKey => {
        const values = groups[groupKey];
        let aggVal = 0;

        if (values.length === 0 && operation !== 'COUNT') {
            aggVal = 0;
        } else {
            switch (operation) {
                case 'SUM':
                    aggVal = values.reduce((sum, v) => sum + v, 0);
                    break;
                case 'AVG':
                    aggVal = values.reduce((sum, v) => sum + v, 0) / values.length;
                    break;
                case 'COUNT':
                    aggVal = values.length;
                    break;
                case 'MAX':
                    aggVal = Math.max(...values);
                    break;
                case 'MIN':
                    aggVal = Math.min(...values);
                    break;
            }
        }

        // Round numeric answers to 2 decimals
        if (typeof aggVal === 'number') {
            aggVal = Math.round(aggVal * 100) / 100;
        }

        const rowObj = {};
        rowObj[groupCol] = groupKey;
        rowObj[valColName] = aggVal;
        resultRows.push(rowObj);
    });

    // Sort result rows by group category key
    resultRows.sort((a, b) => String(a[groupCol]).localeCompare(String(b[groupCol])));

    // Store in cache for export
    lastAggResult = {
        name: `${state.activeDataset.split('.')[0]}_agg_${groupCol}_${operation.toLowerCase()}`,
        headers: [groupCol, valColName],
        rows: resultRows
    };

    // Render Preview Table
    renderAggTable(lastAggResult);
}

function renderAggTable(aggData) {
    const container = document.getElementById('agg-results-container');
    const table = document.getElementById('agg-results-table');
    if (!container || !table) return;

    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    // Headers
    const trHead = document.createElement('tr');
    aggData.headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        trHead.appendChild(th);
    });
    thead.appendChild(trHead);

    // Rows
    aggData.rows.forEach(row => {
        const tr = document.createElement('tr');
        aggData.headers.forEach(h => {
            const td = document.createElement('td');
            td.textContent = row[h];
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });

    // Make visible
    container.style.display = 'block';
    showToast('Aggregation computed', 'success');
}

function exportAggregatedSheet() {
    if (!lastAggResult) return;

    const newSheetName = `${lastAggResult.name}.csv`;
    registerDataset(newSheetName, lastAggResult.headers, lastAggResult.rows);
    setActiveDataset(newSheetName);
    
    // Switch to workbook tab automatically
    const workbookNavBtn = document.querySelector('.nav-btn[data-tab="workbook"]');
    if (workbookNavBtn) workbookNavBtn.click();

    showToast(`Aggregated dataset loaded as active sheet: ${newSheetName}`, 'success');
}
