/**
 * UIController - Manages all DOM rendering and UI updates
 */
import { POLICY_INFO } from './config.js';

class UIController {
    constructor() {
        this.elements = {
            policyDesc: document.getElementById('policy-desc'),
            complexityInfo: document.getElementById('complexity-info'),
            explanationPanel: document.getElementById('explanation-panel'),
            logConsole: document.getElementById('log-console'),
            cacheGrid: document.getElementById('cache-container'),
            comparisonGrid: document.getElementById('comparison-container'),
            toastContainer: document.getElementById('toast-container'),
            mlControls: document.getElementById('ml-controls'),
            bypassContainer: document.getElementById('stat-bypass-container')
        };
    }

    updatePolicyInfo(policy) {
        const info = POLICY_INFO[policy];
        
        this.elements.policyDesc.innerHTML = info.desc;
        this.elements.complexityInfo.innerHTML = `
            <div class="complexity-item"><span>Time:</span><span>${info.timeComplexity}</span></div>
            <div class="complexity-item"><span>Space:</span><span>${info.spaceComplexity}</span></div>
            <div style="margin-top: 0.5rem; font-size: 0.75rem;">
                <strong>Pros:</strong> ${info.pros}<br>
                <strong>Cons:</strong> ${info.cons}
            </div>
        `;
        
        // Show/hide ML controls
        if (policy === 'RL') {
            this.elements.mlControls.style.display = 'flex';
            this.elements.bypassContainer.style.display = 'block';
            this.elements.policyDesc.classList.add('ml-info');
        } else {
            this.elements.mlControls.style.display = 'none';
            this.elements.bypassContainer.style.display = 'none';
            this.elements.policyDesc.classList.remove('ml-info');
        }
    }

    updateStats(sim) {
        document.getElementById('stat-hits').textContent = sim.stats.hits;
        document.getElementById('stat-misses').textContent = sim.stats.misses;
        document.getElementById('stat-bypass').textContent = sim.stats.bypass;
        document.getElementById('stat-total').textContent = sim.stats.total;
        
        const rate = sim.stats.total === 0 ? 0 : 
            ((sim.stats.hits / sim.stats.total) * 100).toFixed(1);
        document.getElementById('stat-rate').textContent = `${rate}%`;
    }

    updateExplanation(explanation) {
        this.elements.explanationPanel.innerHTML = `
            <h4>${explanation.title}</h4>
            <p>${explanation.description}</p>
            <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 0.5rem;">${explanation.details}</p>
        `;
    }

    addLogEntry(stepNum, message, type) {
        const entry = document.createElement('div');
        entry.className = 'log-entry';
        entry.innerHTML = `
            <span class="log-step">#${stepNum}</span>
            <span class="log-msg ${type}">${message}</span>
        `;
        this.elements.logConsole.prepend(entry);
    }

    renderCacheGrid(simulator, container = this.elements.cacheGrid) {
        simulator.blocks.forEach((block, i) => {
            if (i >= simulator.size) {
                const el = container.querySelector(`#block-${i}`);
                if (el) el.remove();
                return;
            }

            let el = container.querySelector(`#block-${i}`);
            if (!el) {
                el = document.createElement('div');
                el.id = `block-${i}`;
                container.appendChild(el);
            }
            
            let cssClass = `cache-block ${block.data === null ? 'empty' : 'occupied'}`;
            if (simulator.policy === 'RL') cssClass += ' ml-mode';
            el.className = cssClass;

            el.innerHTML = `
                <span class="block-index">${i}</span>
                ${this.getBlockMeta(block, simulator.policy)}
                <span class="block-data">${block.data === null ? 'Empty' : block.data}</span>
            `;
        });
    }

    getBlockMeta(block, policy) {
        if (block.data === null) return '';
        
        switch(policy) {
            case 'FIFO': return `<span class="policy-badge">In: ${block.insertTime}</span>`;
            case 'LRU': return `<span class="policy-badge">Time: ${block.lastAccess}</span>`;
            case 'LFU': return `<span class="policy-badge">Freq: ${block.freq}</span>`;
            case 'CLOCK': return `<span class="policy-badge">Ref: ${block.referenceBit ? 1 : 0}</span>`;
            case 'OPTIMAL': return `<span class="policy-badge">OPT</span>`;
            case 'RL': {
                const percent = (block.qValue * 100).toFixed(0);
                return `
                    <div class="utility-bar"><div class="utility-fill" style="width: ${percent}%"></div></div>
                    <span class="policy-badge q-badge">Q: ${block.qValue.toFixed(2)}</span>
                `;
            }
            default: return '';
        }
    }

    highlightBlock(index, type, container = this.elements.cacheGrid) {
        const el = container.querySelector(`#block-${index}`);
        if (!el) return;
        
        el.classList.remove('anim-hit', 'anim-miss');
        void el.offsetWidth; // Trigger reflow
        el.classList.add(type === 'hit' ? 'anim-hit' : 'anim-miss');
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        
        const colors = {
            error: 'var(--danger)',
            success: 'var(--success)',
            warning: 'var(--warning)'
        };
        
        if (colors[type]) toast.style.borderLeftColor = colors[type];
        
        this.elements.toastContainer.appendChild(toast);
        
        setTimeout(() => { 
            toast.style.opacity = '0'; 
            setTimeout(() => toast.remove(), 300); 
        }, 3000);
    }

    resetExplanation() {
        this.elements.explanationPanel.innerHTML = 
            '<p>Start simulating to see detailed explanations of each decision.</p>';
    }

    toggleComparisonMode(enabled) {
        const wrapper = document.getElementById('cache-wrapper');
        const compGrid = this.elements.comparisonGrid;
        const compSelect = document.getElementById('comparison-policy');
        
        if (enabled) {
            compSelect.style.display = 'block';
            compGrid.style.display = 'grid';
            wrapper.classList.add('comparison-mode');
        } else {
            compSelect.style.display = 'none';
            compGrid.style.display = 'none';
            wrapper.classList.remove('comparison-mode');
        }
    }
}

export default UIController;
