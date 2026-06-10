/* ==========================================================================
   Antigravity Workbook - Data Visualization Engine (charts.js)
   ========================================================================== */

import { state, showToast } from './app.js';

let workspaceChartInstance = null;
const savedChartInstances = {}; // chartId -> ChartJS instance

export function initCharts() {
    setupChartDesigner();
}

// Update charts configuration inputs when active sheet updates
export function updateChartsUI() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    const labelSelect = document.getElementById('chart-label-col');
    const valueSelect = document.getElementById('chart-value-col');

    if (labelSelect && valueSelect) {
        labelSelect.innerHTML = '';
        valueSelect.innerHTML = '';

        activeSet.headers.forEach(h => {
            const opt1 = document.createElement('option');
            opt1.value = h;
            opt1.textContent = h;
            labelSelect.appendChild(opt1);

            const opt2 = document.createElement('option');
            opt2.value = h;
            opt2.textContent = h;
            valueSelect.appendChild(opt2);
        });

        // Smart selection defaults
        const labelDefault = activeSet.headers.find(h => h.includes('Category') || h.includes('Region') || h.includes('Channel') || h.includes('Name') || h.includes('Date')) || activeSet.headers[0];
        const valueDefault = activeSet.headers.find(h => h.includes('Revenue') || h.includes('Spend') || h.includes('Clicks') || h.includes('Quantity') || h.includes('Sales')) || activeSet.headers[0];

        labelSelect.value = labelDefault;
        valueSelect.value = valueDefault;

        // Auto update workspace chart title input
        const titleInput = document.getElementById('chart-title-input');
        if (titleInput) {
            titleInput.value = `${valueDefault} by ${labelDefault}`;
        }
    }

    // Refresh workspace chart preview
    renderWorkspaceChart();

    // Re-draw saved charts gallery list
    renderSavedChartsList();
}

// Set up UI design triggers
function setupChartDesigner() {
    // Label/Value column change updates default title
    const labelSelect = document.getElementById('chart-label-col');
    const valueSelect = document.getElementById('chart-value-col');
    const titleInput = document.getElementById('chart-title-input');

    const updateTitleDefault = () => {
        if (labelSelect && valueSelect && titleInput) {
            titleInput.value = `${valueSelect.value} by ${labelSelect.value}`;
        }
    };
    labelSelect?.addEventListener('change', updateTitleDefault);
    valueSelect?.addEventListener('change', updateTitleDefault);

    // Update preview button click
    document.getElementById('render-chart-preview-btn')?.addEventListener('click', () => {
        renderWorkspaceChart();
        showToast('Chart workspace preview updated', 'info');
    });

    // Save chart action
    document.getElementById('save-chart-btn')?.addEventListener('click', () => {
        saveActiveChart();
    });
}

// Fetch grouped chart aggregates to keep render clean and sorted
function getChartData(labelCol, valueCol) {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return { labels: [], data: [] };

    // Group-by Y values by X labels dynamically to summarize duplicates
    const counts = {};
    activeSet.rows.forEach(row => {
        const xKey = row[labelCol] !== undefined && row[labelCol] !== '' ? String(row[labelCol]) : 'Other';
        const yVal = Number(row[valueCol]);
        const finalY = isNaN(yVal) ? 1 : yVal; // Default to count occurrences if non-numeric

        if (counts[xKey] === undefined) {
            counts[xKey] = 0;
        }
        counts[xKey] += finalY;
    });

    // Extract arrays
    const labels = Object.keys(counts);
    const data = labels.map(l => Math.round(counts[l] * 100) / 100);

    // If dataset contains too many distinct labels, take the top 12 to maintain clean visuals
    if (labels.length > 12) {
        // Zip, sort, and slice
        const zipped = labels.map((l, idx) => ({ l, d: data[idx] }));
        zipped.sort((a, b) => b.d - a.d); // Sort descending
        const top12 = zipped.slice(0, 12);
        
        return {
            labels: top12.map(item => item.l),
            data: top12.map(item => item.d)
        };
    }

    return { labels, data };
}

// Generate color styling configurations
function getThemeColors(themeName, count) {
    const isDark = state.theme === 'dark';
    
    // Theme palette mappings
    const colors = {
        indigo: {
            bg: isDark ? 'rgba(99, 102, 241, 0.4)' : 'rgba(99, 102, 241, 0.7)',
            border: '#6366f1'
        },
        cyan: {
            bg: isDark ? 'rgba(6, 182, 212, 0.4)' : 'rgba(6, 182, 212, 0.7)',
            border: '#06b6d4'
        },
        sunset: {
            bg: isDark ? 'rgba(249, 115, 22, 0.4)' : 'rgba(249, 115, 22, 0.7)',
            border: '#f97316'
        },
        emerald: {
            bg: isDark ? 'rgba(16, 185, 129, 0.4)' : 'rgba(16, 185, 129, 0.7)',
            border: '#10b981'
        }
    };

    const selected = colors[themeName] || colors.indigo;

    if (themeName === 'multi') {
        const multiColors = [
            'rgba(99, 102, 241, 0.7)',  // Indigo
            'rgba(6, 182, 212, 0.7)',   // Cyan
            'rgba(249, 115, 22, 0.7)',  // Sunset
            'rgba(16, 185, 129, 0.7)',  // Emerald
            'rgba(236, 72, 153, 0.7)',  // Pink
            'rgba(245, 158, 11, 0.7)',  // Amber
            'rgba(139, 92, 246, 0.7)',  // Purple
            'rgba(99, 102, 241, 0.5)',
            'rgba(6, 182, 212, 0.5)',
            'rgba(249, 115, 22, 0.5)',
            'rgba(16, 185, 129, 0.5)'
        ];
        const borders = [
            '#6366f1', '#06b6d4', '#f97316', '#10b981', '#ec4899', '#f59e0b', '#8b5cf6',
            '#6366f1', '#06b6d4', '#f97316', '#10b981'
        ];
        return {
            bg: multiColors.slice(0, count),
            border: borders.slice(0, count)
        };
    }

    return {
        bg: Array(count).fill(selected.bg),
        border: Array(count).fill(selected.border)
    };
}

// Master Chart.js Config Setup
function buildChartConfig(type, labels, data, themeColors, title, isDark) {
    const textColor = isDark ? '#f8fafc' : '#0f172a';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';
    
    // Normalize horizontal bar type
    const isHorizontal = type === 'horizontalBar';
    const actualType = isHorizontal ? 'bar' : type;

    const config = {
        type: actualType,
        data: {
            labels: labels,
            datasets: [{
                label: 'Values',
                data: data,
                backgroundColor: themeColors.bg,
                borderColor: themeColors.border,
                borderWidth: 1.5,
                borderRadius: type.includes('bar') || type.includes('Bar') ? 4 : 0,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: isHorizontal ? 'y' : 'x',
            plugins: {
                legend: {
                    display: ['pie', 'doughnut'].includes(type),
                    labels: { color: textColor, font: { family: 'Inter', size: 11 } }
                },
                title: {
                    display: false // We render titles in the parent DOM cards
                }
            },
            scales: {}
        }
    };

    // Apply grid lines settings for cartesian charts
    if (!['pie', 'doughnut'].includes(type)) {
        config.options.scales = {
            x: {
                grid: { color: gridColor },
                ticks: { color: textColor, font: { family: 'Inter', size: 10 } }
            },
            y: {
                grid: { color: gridColor },
                ticks: { color: textColor, font: { family: 'Inter', size: 10 } }
            }
        };
    }

    return config;
}

// Render Workspace Chart Preview
export function renderWorkspaceChart() {
    const canvas = document.getElementById('workspace-chart-canvas');
    if (!canvas) return;

    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) {
        // Draw placeholder if no dataset
        return;
    }

    const type = document.getElementById('chart-type-select').value;
    const labelCol = document.getElementById('chart-label-col').value;
    const valueCol = document.getElementById('chart-value-col').value;
    const colorTheme = document.getElementById('chart-color-theme').value;
    const title = document.getElementById('chart-title-input').value;

    const { labels, data } = getChartData(labelCol, valueCol);
    const themeColors = getThemeColors(colorTheme, labels.length);
    const isDark = state.theme === 'dark';

    // Update panel label preview
    const workspaceTitle = document.getElementById('workspace-chart-title');
    if (workspaceTitle) workspaceTitle.textContent = title || 'Visual Workspace Preview';

    if (workspaceChartInstance) {
        workspaceChartInstance.destroy();
    }

    const config = buildChartConfig(type, labels, data, themeColors, title, isDark);
    
    // Add custom gradient fills for line charts to make them look ultra premium
    if (type === 'line' && !['multi'].includes(colorTheme)) {
        config.options.plugins.legend = { display: false };
        // Create line gradient
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 300);
        gradient.addColorStop(0, themeColors.border[0]);
        gradient.addColorStop(1, isDark ? 'rgba(99, 102, 241, 0.02)' : 'rgba(255, 255, 255, 0.05)');
        
        config.data.datasets[0].backgroundColor = gradient;
        config.data.datasets[0].fill = true;
    }

    workspaceChartInstance = new window.Chart(canvas, config);
}

// Save Active Workspace configuration
function saveActiveChart() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    const type = document.getElementById('chart-type-select').value;
    const labelCol = document.getElementById('chart-label-col').value;
    const valueCol = document.getElementById('chart-value-col').value;
    const colorTheme = document.getElementById('chart-color-theme').value;
    const title = document.getElementById('chart-title-input').value.trim() || `${valueCol} by ${labelCol}`;

    const newChart = {
        id: `chart_${Date.now()}`,
        datasetName: state.activeDataset,
        title,
        type,
        labelCol,
        valueCol,
        colorTheme
    };

    state.savedCharts.push(newChart);

    renderSavedChartsList();
    showToast(`Saved chart "${title}" to reports catalog`, 'success');
}

// Render Saved Charts gallery list
export function renderSavedChartsList() {
    const listContainer = document.getElementById('saved-charts-gallery-list');
    const dashGallery = document.getElementById('dashboard-charts-gallery');

    if (!listContainer) return;

    if (state.savedCharts.length === 0) {
        listContainer.innerHTML = `
            <div class="no-data-placeholder">
                <i data-lucide="bar-chart-2"></i>
                <p>No saved charts yet. Configure the details on the left and click "Save to Report Catalog".</p>
            </div>
        `;
        if (dashGallery) {
            dashGallery.innerHTML = `
                <div class="no-data-placeholder">
                    <i data-lucide="image"></i>
                    <p>No charts built yet. Head to Visualizations tab.</p>
                </div>
            `;
        }
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    // Clear contents
    listContainer.innerHTML = '';
    if (dashGallery) dashGallery.innerHTML = '';

    state.savedCharts.forEach(chart => {
        // 1. Render card in Visualizations gallery tab
        const card = document.createElement('div');
        card.className = 'saved-chart-card animate-fade-in';
        card.innerHTML = `
            <div class="saved-chart-card-header">
                <h5>${chart.title}</h5>
                <div class="saved-chart-card-actions">
                    <button class="btn-icon btn-sm delete-chart-btn" data-chart-id="${chart.id}" title="Delete Chart">
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            </div>
            <div class="saved-chart-canvas-box">
                <canvas id="canvas_${chart.id}"></canvas>
            </div>
        `;
        listContainer.appendChild(card);

        // Bind delete action
        card.querySelector('.delete-chart-btn')?.addEventListener('click', (e) => {
            const chartId = e.currentTarget.getAttribute('data-chart-id');
            deleteSavedChart(chartId);
        });

        // Draw the saved chart instance on its respective canvas box
        setTimeout(() => drawSavedChartInstance(chart, `canvas_${chart.id}`), 0);

        // 2. Render small row in Dashboard summary list if available
        if (dashGallery) {
            const dashItem = document.createElement('div');
            dashItem.className = 'dashboard-chart-item';
            dashItem.innerHTML = `
                <div class="dashboard-chart-info">
                    <i data-lucide="bar-chart-2"></i>
                    <span>${chart.title}</span>
                </div>
                <span class="badge">${chart.type.toUpperCase()}</span>
            `;
            dashGallery.appendChild(dashItem);
        }
    });

    if (window.lucide) window.lucide.createIcons();
}

// Draws miniature versions of the saved charts
function drawSavedChartInstance(chart, canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    // Fetch correct dataset corresponding to chart definition
    const targetSet = state.datasets[chart.datasetName];
    if (!targetSet) return;

    // Build data representation
    const counts = {};
    targetSet.rows.forEach(row => {
        const xKey = row[chart.labelCol] !== undefined && row[chart.labelCol] !== '' ? String(row[chart.labelCol]) : 'Other';
        const yVal = Number(row[chart.valueCol]);
        const finalY = isNaN(yVal) ? 1 : yVal;

        if (counts[xKey] === undefined) counts[xKey] = 0;
        counts[xKey] += finalY;
    });

    const labels = Object.keys(counts).slice(0, 10); // Limit to top 10 for mini viewports
    const data = labels.map(l => Math.round(counts[l] * 100) / 100);
    const themeColors = getThemeColors(chart.colorTheme, labels.length);
    const isDark = state.theme === 'dark';

    // Clear previous instance from registry if existing
    if (savedChartInstances[chart.id]) {
        savedChartInstances[chart.id].destroy();
    }

    const config = buildChartConfig(chart.type, labels, data, themeColors, chart.title, isDark);
    
    // Make mini layouts clean by hiding grid details
    if (config.options.scales && config.options.scales.x) {
        config.options.scales.x.display = false;
        config.options.scales.y.display = false;
    }
    config.options.plugins.legend = { display: false };

    savedChartInstances[chart.id] = new window.Chart(canvas, config);
}

// Delete saved chart from registry
function deleteSavedChart(chartId) {
    const index = state.savedCharts.findIndex(c => c.id === chartId);
    if (index === -1) return;

    const chartTitle = state.savedCharts[index].title;
    state.savedCharts.splice(index, 1);

    // Destroy instance
    if (savedChartInstances[chartId]) {
        savedChartInstances[chartId].destroy();
        delete savedChartInstances[chartId];
    }

    renderSavedChartsList();
    
    // Sync other components (like reports selections checklist)
    updateReportsUI();

    showToast(`Removed chart: ${chartTitle}`, 'info');
}
