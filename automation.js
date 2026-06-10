/* ==========================================================================
   Antigravity Workbook - Automation Pipeline Engine (automation.js)
   ========================================================================== */

import { state, showToast, setActiveDataset, registerDataset, updateDashboardOverview } from './app.js';
import { renderGrid } from './workbook.js';
import { applyFilterRules, runAggregation } from './analysis.js';
import { updateChartsUI, renderWorkspaceChart } from './charts.js';
import { compileReportDocument, updateReportsUI } from './reports.js';

// Holds sequence array of active workflow pipeline
let activePipeline = [];

export function initAutomation() {
    setupPipelineControls();
    loadPredefinedPipeline();
}

// Write line logs to console element
function logToConsole(message, type = 'info') {
    const consoleLogs = document.getElementById('automation-console-logs');
    if (!consoleLogs) return;

    const time = new Date().toTimeString().split(' ')[0];
    const prefix = `[${time}] [${type.toUpperCase()}] `;
    
    // Choose color formatting based on type
    let logLine = `${prefix}${message}\n`;
    
    consoleLogs.textContent += logLine;
    consoleLogs.scrollTop = consoleLogs.scrollHeight; // Auto-scroll
}

function clearConsoleLogs() {
    const consoleLogs = document.getElementById('automation-console-logs');
    if (consoleLogs) {
        consoleLogs.textContent = '[System Info] Console cleared. Ready for execution...\n';
    }
}

// Bind event listeners for automation panel
function setupPipelineControls() {
    // Add step button click
    const pickerContainer = document.querySelector('.step-picker');
    pickerContainer?.querySelectorAll('button[data-step-type]').forEach(btn => {
        btn.addEventListener('click', () => {
            const type = btn.getAttribute('data-step-type');
            addPipelineStepNode(type);
        });
    });

    // Execute pipeline click
    document.getElementById('run-pipeline-btn')?.addEventListener('click', () => {
        executePipelineSequence();
    });

    // Dashboard quick run trigger macro
    document.getElementById('dashboard-run-macro-btn')?.addEventListener('click', () => {
        // Force navigate to automation page first
        const autoNavBtn = document.querySelector('.nav-btn[data-tab="automation"]');
        if (autoNavBtn) autoNavBtn.click();
        
        showToast('Triggering Q2 Sales Audit Macro...', 'info');
        setTimeout(() => {
            executePipelineSequence();
        }, 800);
    });

    // Reset pipeline click
    document.getElementById('reset-pipeline-btn')?.addEventListener('click', () => {
        activePipeline = [];
        renderPipelineTimeline();
        clearConsoleLogs();
        showToast('Pipeline sequence reset to empty', 'info');
    });

    // Clear logs button click
    document.getElementById('clear-logs-btn')?.addEventListener('click', () => {
        clearConsoleLogs();
    });
}

// Add a step item node into active array
function addPipelineStepNode(type, config = {}) {
    let step = {
        id: `step_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        type,
        config: {}
    };

    // Load defaults based on step type
    switch (type) {
        case 'load':
            step.config = { datasetName: config.datasetName || 'sales_performance_q2.csv' };
            break;
        case 'filter':
            step.config = {
                column: config.column || 'Region',
                operator: config.operator || '!=',
                value: config.value || 'Latin America'
            };
            break;
        case 'formula':
            step.config = {
                columnName: config.columnName || 'Profit',
                expression: config.expression || "[Revenue] - ([Quantity] * [UnitPrice] * 0.7)"
            };
            break;
        case 'aggregate':
            step.config = {
                groupCol: config.groupCol || 'ProductCategory',
                targetCol: config.targetCol || 'Revenue',
                operation: config.operation || 'SUM'
            };
            break;
        case 'report':
            step.config = {
                title: config.title || 'Q2 Audit Report',
                summary: config.summary || 'Compiled report from automated pipeline run.'
            };
            break;
    }

    activePipeline.push(step);
    renderPipelineTimeline();
    logToConsole(`Added step: ${type.toUpperCase()}`, 'info');
}

// Render dynamic steps list in DOM
function renderPipelineTimeline() {
    const container = document.getElementById('pipeline-steps-container');
    if (!container) return;

    if (activePipeline.length === 0) {
        container.innerHTML = `
            <div class="no-data-placeholder">
                <i data-lucide="git-commit"></i>
                <p>No steps in pipeline. Add steps on the left to build a sequence.</p>
            </div>
        `;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    container.innerHTML = '';

    activePipeline.forEach((step, idx) => {
        const node = document.createElement('div');
        node.className = 'pipeline-step-node animate-fade-in';
        node.id = `node_${step.id}`;

        let icon = 'plus';
        let titleText = `Step ${idx + 1}: `;
        let descText = '';
        let configFormHTML = '';

        switch (step.type) {
            case 'load':
                icon = 'database';
                titleText += 'Load Sheet';
                descText = 'Select sheet to open for editing';
                configFormHTML = `
                    <select class="styled-select btn-sm inline-select" data-key="datasetName">
                        ${Object.keys(state.datasets).map(name => `<option value="${name}" ${step.config.datasetName === name ? 'selected' : ''}>${name}</option>`).join('')}
                    </select>
                `;
                break;

            case 'filter':
                icon = 'filter';
                titleText += 'Filter Dataset';
                descText = 'Filter row metrics';
                configFormHTML = `
                    <div class="inline-step-group">
                        <input type="text" class="styled-input btn-sm" value="${step.config.column}" placeholder="Col" data-key="column">
                        <select class="styled-select btn-sm" data-key="operator">
                            <option value="==" ${step.config.operator === '==' ? 'selected' : ''}>==</option>
                            <option value="!=" ${step.config.operator === '!=' ? 'selected' : ''}>!=</option>
                            <option value=">" ${step.config.operator === '>' ? 'selected' : ''}>&gt;</option>
                            <option value="<" ${step.config.operator === '<' ? 'selected' : ''}>&lt;</option>
                            <option value="contains" ${step.config.operator === 'contains' ? 'selected' : ''}>Contains</option>
                        </select>
                        <input type="text" class="styled-input btn-sm" value="${step.config.value}" placeholder="Value" data-key="value">
                    </div>
                `;
                break;

            case 'formula':
                icon = 'plus-square';
                titleText += 'Add Custom Column';
                descText = 'Compute row field formula';
                configFormHTML = `
                    <div class="inline-step-group vertical">
                        <input type="text" class="styled-input btn-sm" value="${step.config.columnName}" placeholder="Column Name" data-key="columnName">
                        <input type="text" class="styled-input btn-sm" value="${step.config.expression}" placeholder="Formula e.g. [A] * 1.1" data-key="expression">
                    </div>
                `;
                break;

            case 'aggregate':
                icon = 'combine';
                titleText += 'Pivot Aggregation';
                descText = 'Summarize category variables';
                configFormHTML = `
                    <div class="inline-step-group">
                        <input type="text" class="styled-input btn-sm" value="${step.config.groupCol}" placeholder="Group Col" data-key="groupCol">
                        <select class="styled-select btn-sm" data-key="operation">
                            <option value="SUM" ${step.config.operation === 'SUM' ? 'selected' : ''}>SUM</option>
                            <option value="AVG" ${step.config.operation === 'AVG' ? 'selected' : ''}>AVG</option>
                            <option value="COUNT" ${step.config.operation === 'COUNT' ? 'selected' : ''}>COUNT</option>
                        </select>
                        <input type="text" class="styled-input btn-sm" value="${step.config.targetCol}" placeholder="Target Col" data-key="targetCol">
                    </div>
                `;
                break;

            case 'report':
                icon = 'file-text';
                titleText += 'Export Executive Report';
                descText = 'Compile preview layout document';
                configFormHTML = `
                    <div class="inline-step-group vertical">
                        <input type="text" class="styled-input btn-sm" value="${step.config.title}" placeholder="Report Title" data-key="title">
                        <input type="text" class="styled-input btn-sm" value="${step.config.summary}" placeholder="Summary Markdown" data-key="summary">
                    </div>
                `;
                break;
        }

        node.innerHTML = `
            <div class="pipeline-step-details">
                <span class="pipeline-step-title"><i data-lucide="${icon}"></i> ${titleText}</span>
                <span class="pipeline-step-desc">${descText}</span>
                <div class="pipeline-step-config" data-step-id="${step.id}">
                    ${configFormHTML}
                </div>
            </div>
            <div class="pipeline-step-actions">
                <button class="btn-icon btn-sm delete-step-btn" data-step-id="${step.id}" title="Remove Step">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `;
        container.appendChild(node);

        // Bind interactive inline form updates
        node.querySelectorAll('[data-key]').forEach(input => {
            input.addEventListener('change', (e) => {
                const key = e.target.getAttribute('data-key');
                const val = e.target.value;
                step.config[key] = val;
                logToConsole(`Updated ${step.type.toUpperCase()} step configuration: ${key} = "${val}"`, 'info');
            });
        });

        // Bind delete button
        node.querySelector('.delete-step-btn')?.addEventListener('click', () => {
            const stepId = step.id;
            const stepIndex = activePipeline.findIndex(s => s.id === stepId);
            if (stepIndex > -1) {
                activePipeline.splice(stepIndex, 1);
                renderPipelineTimeline();
                logToConsole(`Deleted step from timeline`, 'info');
            }
        });
    });

    if (window.lucide) window.lucide.createIcons();
}

// Preload standard Macro steps
function loadPredefinedPipeline() {
    addPipelineStepNode('load', { datasetName: 'sales_performance_q2.csv' });
    addPipelineStepNode('formula', {
        columnName: 'Profit',
        expression: "[Revenue] - ([Quantity] * [UnitPrice] * 0.7)"
    });
    addPipelineStepNode('filter', {
        column: 'Region',
        operator: '!=',
        value: 'Latin America'
    });
    addPipelineStepNode('aggregate', {
        groupCol: 'ProductCategory',
        targetCol: 'Revenue',
        operation: 'SUM'
    });
    addPipelineStepNode('report', {
        title: 'Q2 Automated Corporate Sales Report',
        summary: '### Executive Summary\n- Automatically compiled via Antigravity Macro Processor.\n- Analyzed revenue distributions across core divisions.\n- Removed Latin America testing region for compliance auditing.\n- Evaluated product profitability margin values.'
    });
}

// Master Pipeline Pipeline Execution Loop
async function executePipelineSequence() {
    if (activePipeline.length === 0) {
        showToast('Automation pipeline is empty. Add steps first.', 'warning');
        return;
    }

    clearConsoleLogs();
    logToConsole('Starting workflow pipeline execution...', 'info');
    showToast('Executing automation steps...', 'info');

    // Visually tag active steps with animations
    for (let i = 0; i < activePipeline.length; i++) {
        const step = activePipeline[i];
        const stepNode = document.getElementById(`node_${step.id}`);
        
        if (stepNode) {
            stepNode.classList.add('active');
        }

        logToConsole(`Running step ${i + 1}/${activePipeline.length}: [${step.type.toUpperCase()}]`, 'info');

        try {
            // Introduce tiny sleep to make execution feel natural and visual
            await new Promise(r => setTimeout(r, 600));

            runPipelineStep(step);

            logToConsole(`SUCCESS: Step ${i + 1} completed.`, 'success');
            
            if (stepNode) {
                stepNode.classList.remove('active');
            }
        } catch (err) {
            logToConsole(`ERROR: Step ${i + 1} failed: ${err.message}`, 'error');
            showToast(`Pipeline stopped at step ${i + 1} due to error`, 'error');
            if (stepNode) {
                stepNode.classList.remove('active');
            }
            return;
        }
    }

    logToConsole('Pipeline execution finished successfully. All operations completed.', 'success');
    showToast('Macro executed successfully!', 'success');

    // Switch tab to Report page to show the finalized compiled document
    setTimeout(() => {
        const reportsNavBtn = document.querySelector('.nav-btn[data-tab="reports"]');
        if (reportsNavBtn) reportsNavBtn.click();
    }, 800);
}

// Execution block mapping
function runPipelineStep(step) {
    switch (step.type) {
        case 'load':
            const dsName = step.config.datasetName;
            if (!state.datasets[dsName]) {
                throw new Error(`Dataset "${dsName}" not found in current workspace.`);
            }
            setActiveDataset(dsName);
            break;

        case 'filter':
            // Configure filters builder inputs dynamically
            const activeSet = state.datasets[state.activeDataset];
            if (!activeSet) throw new Error('No active dataset loaded.');

            // Apply filter using code helper logic (restores original data first to avoid compounding rules)
            let filtered = JSON.parse(JSON.stringify(activeSet.originalRows));
            const col = step.config.column;
            const op = step.config.operator;
            let val = step.config.value;

            if (!activeSet.headers.includes(col)) {
                throw new Error(`Filter column "${col}" does not exist.`);
            }

            // Perform filtration
            filtered = filtered.filter(row => {
                let cellVal = row[col];
                let compareVal = val;

                if (typeof cellVal === 'number' || !isNaN(cellVal)) {
                    cellVal = Number(cellVal);
                    compareVal = Number(compareVal);
                } else {
                    cellVal = String(cellVal).toLowerCase();
                    compareVal = String(compareVal).toLowerCase();
                }

                switch (op) {
                    case '==': return cellVal === compareVal;
                    case '!=': return cellVal !== compareVal;
                    case '>':  return cellVal > compareVal;
                    case '<':  return cellVal < compareVal;
                    case 'contains': return String(cellVal).toLowerCase().includes(String(val).toLowerCase());
                    default: return true;
                }
            });

            activeSet.rows = filtered;
            
            // Sync UI components
            renderGrid();
            updateDashboardOverview();
            break;

        case 'formula':
            const dataset = state.datasets[state.activeDataset];
            if (!dataset) throw new Error('No active dataset loaded.');

            const newColName = step.config.columnName;
            const expr = step.config.expression;

            let jsExpression = expr;
            dataset.headers.forEach(h => {
                const regex = new RegExp(`\\[${h.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\]`, 'g');
                jsExpression = jsExpression.replace(regex, `row['${h}']`);
            });

            const evalFn = new Function('row', `try { return (${jsExpression}); } catch(e) { return null; }`);

            dataset.rows.forEach(row => {
                const res = evalFn(row);
                if (typeof res === 'number' && !isNaN(res)) {
                    row[newColName] = Math.round(res * 100) / 100;
                } else {
                    row[newColName] = res === null ? '' : res;
                }
            });

            if (!dataset.headers.includes(newColName)) {
                dataset.headers.push(newColName);
            }

            renderGrid();
            updateDashboardOverview();
            break;

        case 'aggregate':
            const set = state.datasets[state.activeDataset];
            if (!set) throw new Error('No active dataset loaded.');

            const group = step.config.groupCol;
            const target = step.config.targetCol;
            const operation = step.config.operation;

            if (!set.headers.includes(group)) throw new Error(`Aggregation Group column "${group}" not found.`);
            if (!set.headers.includes(target)) throw new Error(`Aggregation Target column "${target}" not found.`);

            // Configure DOM controls to reflect choices
            const aggGroup = document.getElementById('agg-group-col');
            const aggTarget = document.getElementById('agg-target-col');
            const aggOp = document.getElementById('agg-operation');

            if (aggGroup) aggGroup.value = group;
            if (aggTarget) aggTarget.value = target;
            if (aggOp) aggOp.value = operation;

            // Compute aggregation and preview
            runAggregation();
            break;

        case 'report':
            // Configure report fields in the DOM
            const titleIn = document.getElementById('report-title-input');
            const summaryIn = document.getElementById('report-summary-text');

            if (titleIn) titleIn.value = step.config.title;
            if (summaryIn) summaryIn.value = step.config.summary;

            // Generate reports updates
            updateReportsUI();
            break;

        default:
            throw new Error(`Unknown step type: ${step.type}`);
    }
}
