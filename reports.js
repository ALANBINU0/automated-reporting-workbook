/* ==========================================================================
   Antigravity Workbook - Report Compiler & PDF Builder (reports.js)
   ========================================================================== */

import { state, showToast } from './app.js';

const reportChartInstances = {}; // chartId -> ChartJS instance (light theme for reports)

export function initReports() {
    setupReportFormListeners();
}

// Update selections, lists, and redraw when report tab activates
export function updateReportsUI() {
    // 1. Populate saved charts selector checkboxes list
    const checklistBox = document.getElementById('report-charts-selection-list');
    if (checklistBox) {
        checklistBox.innerHTML = '';
        
        if (state.savedCharts.length === 0) {
            checklistBox.innerHTML = '<div class="checklist-empty">No saved charts available. Go to Visualizations to save.</div>';
        } else {
            state.savedCharts.forEach(chart => {
                const label = document.createElement('label');
                label.className = 'checklist-item';
                label.innerHTML = `
                    <input type="checkbox" class="report-chart-checkbox" data-chart-id="${chart.id}" checked>
                    <span>${chart.title}</span>
                `;
                checklistBox.appendChild(label);
                
                // Bind checkbox update
                label.querySelector('input').addEventListener('change', () => {
                    compileReportDocument();
                });
            });
        }
    }

    // 2. Set current date on print card
    const dateEl = document.getElementById('report-date-now');
    if (dateEl) {
        dateEl.textContent = new Date().toISOString().split('T')[0];
    }

    // 3. Compile report preview
    compileReportDocument();
}

// Bind live text changes to preview compiled document immediately
function setupReportFormListeners() {
    const titleIn = document.getElementById('report-title-input');
    const subtitleIn = document.getElementById('report-subtitle-input');
    const summaryIn = document.getElementById('report-summary-text');
    const incTableCheck = document.getElementById('report-include-table');

    const triggerCompile = () => compileReportDocument();

    titleIn?.addEventListener('input', triggerCompile);
    subtitleIn?.addEventListener('input', triggerCompile);
    summaryIn?.addEventListener('input', triggerCompile);
    incTableCheck?.addEventListener('change', triggerCompile);

    // Update button click
    document.getElementById('update-report-preview-btn')?.addEventListener('click', () => {
        compileReportDocument();
        showToast('Document compilation refreshed', 'success');
    });

    // Print PDF button
    document.getElementById('export-pdf-btn')?.addEventListener('click', () => {
        showToast('Initiating printer print prompt. Choose "Save as PDF" to export.', 'info');
        // Let UI settle before printing
        setTimeout(() => {
            window.print();
        }, 300);
    });
}

// Master Compiler
export function compileReportDocument() {
    const activeSet = state.datasets[state.activeDataset];
    if (!activeSet) return;

    // 1. Title & Subtitle updates
    const titleIn = document.getElementById('report-title-input');
    const subtitleIn = document.getElementById('report-subtitle-input');
    
    const paperTitle = document.getElementById('paper-title');
    const paperSubtitle = document.getElementById('paper-subtitle');

    if (paperTitle && titleIn) paperTitle.textContent = titleIn.value || 'Untitled Report';
    if (paperSubtitle && subtitleIn) paperSubtitle.textContent = subtitleIn.value || '';

    // 2. Executive summary parsing (markdown support)
    const summaryIn = document.getElementById('report-summary-text');
    const paperSummary = document.getElementById('paper-summary-content');
    if (paperSummary && summaryIn) {
        const markdown = summaryIn.value.trim();
        if (!markdown) {
            paperSummary.innerHTML = '<p>No executive summary details provided. Use the compiler controls on the left to document findings.</p>';
        } else {
            paperSummary.innerHTML = parseMarkdownToHTML(markdown);
        }
    }

    // 3. Build/Clone selected charts
    const checkedBoxes = document.querySelectorAll('.report-chart-checkbox:checked');
    const chartsSection = document.getElementById('paper-charts-section');
    const chartsRenderArea = document.getElementById('paper-charts-render-area');

    // Clean previous instances in report space
    Object.keys(reportChartInstances).forEach(id => {
        reportChartInstances[id].destroy();
        delete reportChartInstances[id];
    });

    if (chartsRenderArea) {
        chartsRenderArea.innerHTML = '';
        if (checkedBoxes.length === 0) {
            if (chartsSection) chartsSection.style.display = 'none';
        } else {
            if (chartsSection) chartsSection.style.display = 'block';

            checkedBoxes.forEach(checkbox => {
                const chartId = checkbox.getAttribute('data-chart-id');
                const chartConf = state.savedCharts.find(c => c.id === chartId);
                if (!chartConf) return;

                const chartBox = document.createElement('div');
                chartBox.className = 'paper-chart-item-container';
                chartBox.innerHTML = `
                    <div class="paper-chart-item-title">${chartConf.title}</div>
                    <div class="paper-chart-canvas-box">
                        <canvas id="report_canvas_${chartConf.id}"></canvas>
                    </div>
                `;
                chartsRenderArea.appendChild(chartBox);

                // Draw light-theme version of Chart JS for printed paper sheet (white background)
                setTimeout(() => drawReportChartInstance(chartConf, `report_canvas_${chartConf.id}`), 0);
            });
        }
    }

    // 4. Data overview table layout
    const includeTable = document.getElementById('report-include-table')?.checked;
    const tableSection = document.getElementById('paper-table-section');
    const paperTable = document.getElementById('paper-data-table');
    const tableFooterText = document.getElementById('paper-table-records-count');

    if (tableSection) {
        if (!includeTable) {
            tableSection.style.display = 'none';
        } else {
            tableSection.style.display = 'block';

            if (paperTable) {
                const thead = paperTable.querySelector('thead');
                const tbody = paperTable.querySelector('tbody');
                thead.innerHTML = '';
                tbody.innerHTML = '';

                // Headers
                const trHead = document.createElement('tr');
                // Only show up to first 6 headers to fit on A4 portrait comfortably
                const displayHeaders = activeSet.headers.slice(0, 6);
                displayHeaders.forEach(h => {
                    const th = document.createElement('th');
                    th.textContent = h;
                    trHead.appendChild(th);
                });
                thead.appendChild(trHead);

                // Rows (limit to first 12 rows for document neatness)
                const displayRows = activeSet.rows.slice(0, 12);
                displayRows.forEach(row => {
                    const tr = document.createElement('tr');
                    displayHeaders.forEach(h => {
                        const td = document.createElement('td');
                        td.textContent = row[h] !== undefined ? row[h] : '';
                        tr.appendChild(td);
                    });
                    tbody.appendChild(tr);
                });

                if (tableFooterText) {
                    tableFooterText.textContent = `Showing top ${displayRows.length} of ${activeSet.rows.length} rows in the active dataset.`;
                }
            }
        }
    }
}

// Helper to compile report light-mode canvas
function drawReportChartInstance(chart, canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const targetSet = state.datasets[chart.datasetName];
    if (!targetSet) return;

    // Group Y by X
    const counts = {};
    targetSet.rows.forEach(row => {
        const xKey = row[chart.labelCol] !== undefined && row[chart.labelCol] !== '' ? String(row[chart.labelCol]) : 'Other';
        const yVal = Number(row[chart.valueCol]);
        const finalY = isNaN(yVal) ? 1 : yVal;

        if (counts[xKey] === undefined) counts[xKey] = 0;
        counts[xKey] += finalY;
    });

    const labels = Object.keys(counts).slice(0, 10);
    const data = labels.map(l => Math.round(counts[l] * 100) / 100);

    // Use report theme details (light settings override)
    const chartColors = getReportThemeColors(chart.colorTheme, labels.length);
    const textColor = '#0f172a';
    const gridColor = '#e2e8f0';

    const isHorizontal = chart.type === 'horizontalBar';
    const actualType = isHorizontal ? 'bar' : chart.type;

    const config = {
        type: actualType,
        data: {
            labels: labels,
            datasets: [{
                label: 'Values',
                data: data,
                backgroundColor: chartColors.bg,
                borderColor: chartColors.border,
                borderWidth: 1.5,
                borderRadius: chart.type.includes('bar') || chart.type.includes('Bar') ? 4 : 0,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: isHorizontal ? 'y' : 'x',
            plugins: {
                legend: {
                    display: ['pie', 'doughnut'].includes(chart.type),
                    labels: { color: textColor, font: { family: 'Inter', size: 10 } }
                }
            },
            scales: {}
        }
    };

    if (!['pie', 'doughnut'].includes(chart.type)) {
        config.options.scales = {
            x: {
                grid: { color: gridColor },
                ticks: { color: textColor, font: { family: 'Inter', size: 9 } }
            },
            y: {
                grid: { color: gridColor },
                ticks: { color: textColor, font: { family: 'Inter', size: 9 } }
            }
        };
    }

    // Add gradient curves if it's a line chart
    if (chart.type === 'line' && !['multi'].includes(chart.colorTheme)) {
        config.options.plugins.legend = { display: false };
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 200);
        gradient.addColorStop(0, chartColors.border[0]);
        gradient.addColorStop(1, 'rgba(255, 255, 255, 0.4)');
        config.data.datasets[0].backgroundColor = gradient;
        config.data.datasets[0].fill = true;
    }

    reportChartInstances[chart.id] = new window.Chart(canvas, config);
}

// Light theme colors specifically for printed paper canvas layout
function getReportThemeColors(themeName, count) {
    const colors = {
        indigo: { bg: 'rgba(99, 102, 241, 0.6)', border: '#4f46e5' },
        cyan: { bg: 'rgba(6, 182, 212, 0.6)', border: '#0891b2' },
        sunset: { bg: 'rgba(249, 115, 22, 0.6)', border: '#ea580c' },
        emerald: { bg: 'rgba(16, 185, 129, 0.6)', border: '#059669' }
    };

    const selected = colors[themeName] || colors.indigo;

    if (themeName === 'multi') {
        const multiColors = [
            'rgba(79, 70, 229, 0.7)',
            'rgba(8, 145, 178, 0.7)',
            'rgba(234, 88, 12, 0.7)',
            'rgba(5, 150, 105, 0.7)',
            'rgba(219, 39, 119, 0.7)',
            'rgba(217, 119, 6, 0.7)',
            'rgba(124, 58, 237, 0.7)'
        ];
        return {
            bg: multiColors.slice(0, count),
            border: multiColors.slice(0, count)
        };
    }

    return {
        bg: Array(count).fill(selected.bg),
        border: Array(count).fill(selected.border)
    };
}

// Barebones simple Markdown compiler
function parseMarkdownToHTML(markdown) {
    let html = markdown;

    // Headers: # text -> <h4>text</h4>
    html = html.replace(/^#\s+(.*?)$/gm, '<h4>$1</h4>');
    html = html.replace(/^##\s+(.*?)$/gm, '<h5>$1</h5>');
    
    // Bold: **text** -> <strong>text</strong>
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Italic: *text* -> <em>text</em>
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // Bullet points: - item -> <li>item</li>
    // Replace sequences of bullet points
    html = html.replace(/^\-\s+(.*?)$/gm, '<li>$1</li>');
    // Wrap consecutive li elements in ul (hacky but works for reports textarea)
    html = html.replace(/(<li>.*?<\/li>)/gs, '<ul>$1</ul>');
    // Remove nested duplicate uls
    html = html.replace(/<\/ul>\s*<ul>/g, '');

    // Line breaks
    html = html.replace(/\n/g, '<br>');

    // Wrap single paragraphs
    if (!html.startsWith('<h') && !html.startsWith('<ul')) {
        html = `<p>${html}</p>`;
    }

    return html;
}
