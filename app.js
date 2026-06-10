/* ==========================================================================
   Antigravity Workbook - Main Application Orchestrator (app.js)
   ========================================================================== */

import { initWorkbook, loadSampleData, handleCSVImport } from './workbook.js';
import { initAnalysis, updateAnalysisUI } from './analysis.js';
import { initCharts, updateChartsUI } from './charts.js';
import { initReports, updateReportsUI } from './reports.js';
import { initAutomation } from './automation.js';

// Global Application State
export const state = {
    datasets: {},        // datasetName -> { headers: [], rows: [], originalRows: [] }
    activeDataset: null,  // Currently selected dataset name (string)
    savedCharts: [],     // Array of saved chart configs: { id, title, type, labelCol, valueCol, colorTheme }
    currentTab: 'dashboard',
    theme: 'dark'
};

// Document Loaded Initializer
document.addEventListener('DOMContentLoaded', () => {
    // 1. Initialize Lucide Icons
    if (window.lucide) {
        window.lucide.createIcons();
    }

    // 2. Set up Theme Toggle
    setupThemeToggle();

    // 3. Set up Routing (Tab Navigation)
    setupNavigation();

    // 4. Set up Modal closures
    setupModals();

    // 5. Initialize Sub-modules
    initWorkbook();
    initAnalysis();
    initCharts();
    initReports();
    initAutomation();

    // 6. Register Global Event Listeners
    setupGlobalEvents();

    // 7. Load Initial Sample Datasets to provide a wow factor immediately
    loadSampleData();
});

// Theme Toggle Coordinator
function setupThemeToggle() {
    const themeBtn = document.getElementById('theme-toggle');
    if (!themeBtn) return;

    themeBtn.addEventListener('click', () => {
        const body = document.body;
        if (state.theme === 'dark') {
            state.theme = 'light';
            body.classList.remove('dark-theme');
            body.classList.add('light-theme');
            themeBtn.innerHTML = '<i data-lucide="moon"></i> <span>Dark Mode</span>';
        } else {
            state.theme = 'dark';
            body.classList.remove('light-theme');
            body.classList.add('dark-theme');
            themeBtn.innerHTML = '<i data-lucide="sun"></i> <span>Light Mode</span>';
        }
        window.lucide.createIcons();
        showToast(`Switched to ${state.theme} mode`, 'info');
        
        // Re-render chart workspace preview with updated theme colors
        const previewBtn = document.getElementById('render-chart-preview-btn');
        if (previewBtn) previewBtn.click();
    });
}

// Navigation / Tab Switching
function setupNavigation() {
    const navButtons = document.querySelectorAll('.nav-btn');
    const sections = document.querySelectorAll('.page-section');
    const tabTitle = document.getElementById('current-tab-title');
    const tabSubtitle = document.getElementById('current-tab-subtitle');

    const subTitles = {
        dashboard: 'Overview of workbook metrics and visual reports.',
        workbook: 'Inspect, search, sort, and edit raw dataset rows in the spreadsheet grid.',
        analysis: 'Build new fields, apply filters, and aggregate data into summary summaries.',
        charts: 'Configure and save high-performance charts for the report catalog.',
        reports: 'Compile structured report summaries and print or save as a premium PDF document.',
        automation: 'Sequence and run background pipeline macros on raw datasets.'
    };

    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            if (!targetTab) return;

            // Update state
            state.currentTab = targetTab;

            // Update button visual active state
            navButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            // Toggle sections
            sections.forEach(sec => {
                sec.classList.remove('active');
                if (sec.id === `page-${targetTab}`) {
                    sec.classList.add('active');
                }
            });

            // Update title and subtitles
            tabTitle.textContent = btn.querySelector('span').textContent;
            tabSubtitle.textContent = subTitles[targetTab] || '';

            // Tab specific lifecycle triggers
            handleTabActivation(targetTab);
        });
    });
}

// Tab specific trigger lifecycle
function handleTabActivation(tab) {
    if (!state.activeDataset) return;
    
    switch (tab) {
        case 'dashboard':
            updateDashboardOverview();
            break;
        case 'workbook':
            // Trigger workbook grid update if needed
            const sizeSelect = document.getElementById('pagination-size');
            if (sizeSelect) sizeSelect.dispatchEvent(new Event('change'));
            break;
        case 'analysis':
            updateAnalysisUI();
            break;
        case 'charts':
            updateChartsUI();
            break;
        case 'reports':
            updateReportsUI();
            break;
    }
}

// Modal handling logic
function setupModals() {
    const closeButtons = document.querySelectorAll('.modal-close, .modal-overlay');
    closeButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (e.target === btn || btn.classList.contains('modal-close')) {
                const modal = btn.closest('.modal-overlay');
                if (modal) modal.classList.remove('active');
            }
        });
    });
}

// Global UI Event Listeners
function setupGlobalEvents() {
    // Import shortcut buttons
    const shortcutBtn = document.getElementById('import-btn-shortcut');
    const fileInput = document.getElementById('csv-file-input');

    if (shortcutBtn && fileInput) {
        shortcutBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleCSVImport(e.target.files[0]);
            }
        });
    }

    // Dataset selection change
    const datasetSelect = document.getElementById('dataset-select');
    if (datasetSelect) {
        datasetSelect.addEventListener('change', (e) => {
            setActiveDataset(e.target.value);
        });
    }

    // View all rows shortcut from dashboard overview
    const viewAllBtn = document.getElementById('view-all-rows-btn');
    if (viewAllBtn) {
        viewAllBtn.addEventListener('click', () => {
            const workbookNavBtn = document.querySelector('.nav-btn[data-tab="workbook"]');
            if (workbookNavBtn) workbookNavBtn.click();
        });
    }
}

// Set Active Dataset & Notify components
export function setActiveDataset(name) {
    if (!state.datasets[name]) return;
    state.activeDataset = name;

    // Update dataset selector dropdown value
    const datasetSelect = document.getElementById('dataset-select');
    if (datasetSelect && datasetSelect.value !== name) {
        datasetSelect.value = name;
    }

    // Update dashboard labels
    const dashName = document.getElementById('dashboard-dataset-name');
    if (dashName) dashName.textContent = name;

    // Refresh current view details
    updateDashboardOverview();
    handleTabActivation(state.currentTab);
    
    showToast(`Active dataset set to: ${name}`, 'info');
}

// Add Dataset Helper
export function registerDataset(name, headers, rows) {
    // Save to state
    state.datasets[name] = {
        headers: [...headers],
        rows: JSON.parse(JSON.stringify(rows)), // Deep copy
        originalRows: JSON.parse(JSON.stringify(rows)) // Maintain original backup
    };

    // Update Dataset Select Dropdowns
    const select = document.getElementById('dataset-select');
    if (select) {
        // Clear except option tag
        select.innerHTML = '';
        Object.keys(state.datasets).forEach(dsName => {
            const opt = document.createElement('option');
            opt.value = dsName;
            opt.textContent = dsName;
            select.appendChild(opt);
        });
    }

    // Auto set active if it's the first one
    if (!state.activeDataset || Object.keys(state.datasets).length === 1) {
        setActiveDataset(name);
    } else {
        // Just update select dropdown layout
        if (select) select.value = state.activeDataset;
        updateDashboardOverview();
    }
}

// Update Dashboard Overview numbers and preview
export function updateDashboardOverview() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    // Update statistics
    const totalRowsEl = document.getElementById('stat-total-rows');
    const totalColsEl = document.getElementById('stat-total-cols');
    const addedColsEl = document.getElementById('stat-added-cols');
    const filenameEl = document.getElementById('meta-filename');
    const headersTagsEl = document.getElementById('meta-headers-tags');

    if (totalRowsEl) totalRowsEl.textContent = activeSet.rows.length.toLocaleString();
    if (totalColsEl) totalColsEl.textContent = activeSet.headers.length;

    // Calculate added calculated columns
    const addedCount = activeSet.headers.length - activeSet.originalRows[0] ? Object.keys(activeSet.originalRows[0]).length : activeSet.headers.length;
    if (addedColsEl) {
        addedColsEl.textContent = `+${Math.max(0, activeSet.headers.length - Object.keys(activeSet.originalRows[0] || {}).length)} calculated`;
    }

    if (filenameEl) filenameEl.textContent = state.activeDataset;

    // Populate columns tag list
    if (headersTagsEl) {
        headersTagsEl.innerHTML = '';
        activeSet.headers.forEach(h => {
            const tag = document.createElement('span');
            tag.className = 'col-tag';
            tag.textContent = h;
            headersTagsEl.appendChild(tag);
        });
    }

    // Render snapshot mini-table (limit to 5 rows)
    const miniTable = document.getElementById('mini-table-element');
    if (miniTable) {
        const thead = miniTable.querySelector('thead');
        const tbody = miniTable.querySelector('tbody');
        
        thead.innerHTML = '';
        tbody.innerHTML = '';

        // Add headers (only show up to first 5 columns to keep snapshot tight)
        const headerRow = document.createElement('tr');
        const displayCols = activeSet.headers.slice(0, 5);
        displayCols.forEach(h => {
            const th = document.createElement('th');
            th.textContent = h;
            headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);

        // Add rows (up to 5)
        const displayRows = activeSet.rows.slice(0, 5);
        displayRows.forEach(row => {
            const tr = document.createElement('tr');
            displayCols.forEach(col => {
                const td = document.createElement('td');
                td.textContent = row[col] !== undefined ? row[col] : '';
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
    }
}

// Toast Notifications popup
export function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    // Choose icons
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'warning') icon = 'alert-triangle';
    if (type === 'error') icon = 'alert-circle';

    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    
    if (window.lucide) {
        window.lucide.createIcons({ attrs: { class: 'toast-icon' } });
    }

    // Animate out and remove after 3s
    setTimeout(() => {
        toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-20px)';
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}
