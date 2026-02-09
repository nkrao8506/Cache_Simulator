/**
 * App - Main application controller
 * Coordinates all modules and handles user interactions
 */
import Simulator from './Simulator.js';
import UIController from './UIController.js';
import ChartController from './ChartController.js';
import ThemeManager from './ThemeManager.js';
import ModalManager from './ModalManager.js';
import Benchmark from './Benchmark.js';
import { WORKLOADS } from './config.js';

class App {
    constructor() {
        // Core components
        this.sim = new Simulator('Primary');
        this.comparisonSim = null;
        this.ui = new UIController();
        this.chart = new ChartController();
        this.theme = new ThemeManager();
        this.modals = new ModalManager();
        this.benchmark = new Benchmark();
        
        // Workload sequence for optimal policy
        this.currentWorkload = [];
        this.workloadIndex = 0;
        
        this.init();
    }

    init() {
        // Setup theme
        this.theme.init();
        this.theme.onThemeChange((isDark) => this.chart.updateTheme(isDark));
        
        // Setup chart
        this.chart.init();
        
        // Setup simulator callbacks
        this.sim.updateStatsUI = () => this.ui.updateStats(this.sim);
        this.sim.render = () => this.ui.renderCacheGrid(this.sim);
        
        // Bind event listeners
        this.bindEvents();
        
        // Initial render
        this.ui.updatePolicyInfo(this.sim.policy);
        this.ui.updateStats(this.sim);
        this.sim.render();
    }

    bindEvents() {
        // Theme toggle
        document.getElementById('theme-toggle').addEventListener('click', () => {
            this.theme.toggle();
        });

        // Policy selection
        document.getElementById('policy-select').addEventListener('change', (e) => {
            this.sim.setPolicy(e.target.value);
            this.ui.updatePolicyInfo(e.target.value);
            this.sim.render();
        });

        // Cache size
        document.getElementById('cache-size').addEventListener('change', (e) => {
            let val = parseInt(e.target.value);
            val = Math.max(1, Math.min(16, val));
            e.target.value = val;
            this.sim.setCacheSize(val);
            if (this.comparisonSim) this.comparisonSim.setCacheSize(val);
        });

        // Bypass toggle
        document.getElementById('bypass-toggle').addEventListener('change', (e) => {
            this.sim.setBypass(e.target.checked);
        });

        // Reset button
        document.getElementById('btn-reset').addEventListener('click', () => {
            this.reset();
        });

        // Access buttons
        document.getElementById('btn-access').addEventListener('click', () => this.runAccess());
        document.getElementById('block-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.runAccess();
        });
        document.getElementById('btn-random').addEventListener('click', () => {
            const randomBlock = Math.floor(Math.random() * 20);
            document.getElementById('block-input').value = randomBlock;
            this.runAccess(randomBlock);
        });

        // Workload buttons
        document.getElementById('workload-seq').addEventListener('click', () => this.runWorkload('sequential'));
        document.getElementById('workload-loop').addEventListener('click', () => this.runWorkload('loop'));
        document.getElementById('workload-random').addEventListener('click', () => this.runWorkload('random'));
        document.getElementById('workload-zipf').addEventListener('click', () => this.runWorkload('zipf'));
        document.getElementById('workload-stack').addEventListener('click', () => this.runWorkload('stack'));

        // Comparison mode
        document.getElementById('comparison-toggle').addEventListener('change', () => {
            this.toggleComparisonMode();
        });
        document.getElementById('comparison-policy').addEventListener('change', (e) => {
            if (this.comparisonSim) {
                this.comparisonSim.setPolicy(e.target.value);
                this.comparisonSim.render();
            }
        });

        // Benchmark
        document.getElementById('btn-benchmark').addEventListener('click', () => {
            const workload = WORKLOADS.random();
            const cacheSize = parseInt(document.getElementById('cache-size').value);
            this.benchmark.run(workload, cacheSize);
            this.benchmark.displayResults();
        });
    }

    runAccess(address = null) {
        if (address === null) {
            address = parseInt(document.getElementById('block-input').value);
        }
        
        if (isNaN(address)) {
            this.ui.showToast('Enter valid integer', 'error');
            return;
        }

        // Set future accesses for optimal policy if running workload
        if (this.sim.policy === 'OPTIMAL' && this.currentWorkload.length > 0) {
            this.sim.setFutureAccesses([...this.currentWorkload]);
        }
        if (this.comparisonSim?.policy === 'OPTIMAL' && this.currentWorkload.length > 0) {
            this.comparisonSim.setFutureAccesses([...this.currentWorkload]);
        }

        const result = this.sim.access(address);
        this.processResult(result, 'primary');
        
        if (this.comparisonSim) {
            const compResult = this.comparisonSim.access(address);
            this.processResult(compResult, 'comparison');
        }

        this.chart.update(this.sim.stats, this.comparisonSim?.stats);
        this.sim.render();
        if (this.comparisonSim) this.comparisonSim.render();
        this.ui.updateStats(this.sim);
    }

    processResult(result, type) {
        let msg = `Block ${result.data}`;
        let cssClass = '';

        if (result.status === 'HIT') {
            msg += ` -> HIT [${result.blockIndex}]`;
            cssClass = 'log-hit';
            if (type === 'primary') {
                this.ui.showToast('Cache Hit!', 'success');
                this.ui.highlightBlock(result.blockIndex, 'hit');
            }
        } else if (result.status === 'BYPASS') {
            msg += ' -> BYPASSED';
            cssClass = 'log-bypass';
            if (type === 'primary') {
                this.ui.showToast('Prediction: Low Value, Bypassed', 'warning');
            }
        } else if (result.status.includes('Load')) {
            msg += ` -> MISS (Load [${result.blockIndex}])`;
            cssClass = 'log-miss';
            if (type === 'primary') {
                this.ui.showToast('Cache Miss (Free Slot)', 'warning');
                this.ui.highlightBlock(result.blockIndex, 'miss');
            }
        } else {
            msg += ` -> MISS (Evicted ${result.evictedData})`;
            cssClass = 'log-miss';
            if (type === 'primary') {
                this.ui.showToast('Cache Miss (Eviction)', 'warning');
                this.ui.highlightBlock(result.blockIndex, 'miss');
            }
        }

        if (type === 'primary') {
            this.ui.updateExplanation(result.explanation);
            this.ui.addLogEntry(this.sim.stats.total, msg, cssClass);
        }
    }

    runWorkload(type) {
        this.currentWorkload = WORKLOADS[type]();
        this.workloadIndex = 0;

        // Set future accesses for optimal policy
        if (this.sim.policy === 'OPTIMAL') {
            this.sim.setFutureAccesses([...this.currentWorkload]);
        }
        if (this.comparisonSim?.policy === 'OPTIMAL') {
            this.comparisonSim.setFutureAccesses([...this.currentWorkload]);
        }

        // Run with delay for visualization
        const interval = setInterval(() => {
            if (this.workloadIndex >= this.currentWorkload.length) {
                clearInterval(interval);
                this.ui.showToast(`Completed ${type} workload!`, 'success');
                this.currentWorkload = [];
                return;
            }

            const address = this.currentWorkload[this.workloadIndex];
            document.getElementById('block-input').value = address;
            this.runAccess(address);
            this.workloadIndex++;
        }, 300);
    }

    toggleComparisonMode() {
        const enabled = document.getElementById('comparison-toggle').checked;
        this.ui.toggleComparisonMode(enabled);
        this.chart.toggleComparison(enabled);

        if (enabled) {
            this.comparisonSim = new Simulator('Comparison');
            this.comparisonSim.setCacheSize(this.sim.size);
            this.comparisonSim.setPolicy(document.getElementById('comparison-policy').value);
            this.comparisonSim.updateStatsUI = () => {};
            this.comparisonSim.render = () => this.ui.renderCacheGrid(this.comparisonSim, this.ui.elements.comparisonGrid);
            this.comparisonSim.render();
            this.ui.showToast('Comparison mode enabled', 'info');
        } else {
            this.comparisonSim = null;
        }
    }

    reset() {
        this.sim.resetStats();
        if (this.comparisonSim) this.comparisonSim.resetStats();
        this.chart.reset();
        this.ui.resetExplanation();
        this.ui.showToast('Simulation Reset', 'info');
    }
}

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
