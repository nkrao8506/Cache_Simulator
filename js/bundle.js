// ==========================================
// CacheBlock - Data Model
// ==========================================
class CacheBlock {
    constructor(index) {
        this.index = index;
        this.data = null;
        this.insertTime = 0;
        this.lastAccess = 0;
        this.freq = 0;
        this.qValue = 0.0;
        this.referenceBit = false;
        this.arrivalTime = 0;
    }

    reset() {
        this.data = null;
        this.insertTime = 0;
        this.lastAccess = 0;
        this.freq = 0;
        this.qValue = 0.0;
        this.referenceBit = false;
        this.arrivalTime = 0;
    }
}

// ==========================================
// Configuration
// ==========================================
const POLICY_INFO = {
    'FIFO': {
        desc: 'Replaces the oldest block first. Simple, fast, but ignores recent popularity.',
        timeComplexity: 'O(1)',
        spaceComplexity: 'O(1)',
        pros: 'Simple, fast, no hardware support needed',
        cons: 'Ignores access patterns, can perform poorly on loops'
    },
    'LRU': {
        desc: 'Replaces the block not used for the longest time. Assumes history repeats.',
        timeComplexity: 'O(1)*',
        spaceComplexity: 'O(n)',
        pros: 'Adapts to locality, good for most workloads',
        cons: 'Requires timestamps or stack, expensive to implement in hardware'
    },
    'LFU': {
        desc: 'Replaces the block with the fewest hits. Good for stable workloads.',
        timeComplexity: 'O(1)*',
        spaceComplexity: 'O(n)',
        pros: 'Captures frequency patterns, good for stable access patterns',
        cons: 'Doesn\'t adapt to changes, aging problem'
    },
    'CLOCK': {
        desc: 'Approximates LRU with a circular buffer and reference bits (Second Chance).',
        timeComplexity: 'O(1) amortized',
        spaceComplexity: 'O(1)',
        pros: 'Hardware-friendly, approximates LRU well',
        cons: 'Slightly worse than true LRU, sequential scans can pollute'
    },
    'OPTIMAL': {
        desc: 'Belady\'s Optimal: Evicts block not needed for longest time. Theoretical best.',
        timeComplexity: 'O(n) per access',
        spaceComplexity: 'O(n)',
        pros: 'Optimal hit rate, theoretical upper bound',
        cons: 'Requires future knowledge, impossible to implement in practice'
    },
    'RL': {
        desc: 'Q-Learning (ML): Assigns a "Utility Score" to every address. Hits increase score; time decays it.',
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(m) where m = unique addresses',
        pros: 'Adapts to workload, learns patterns, can bypass low-value data',
        cons: 'Higher overhead, needs training, more memory for Q-table'
    }
};

const HELP_CONTENT = {
    'policy': '<h3>Cache Replacement Policies</h3><p>Different strategies for deciding which block to evict when the cache is full:</p><ul><li><strong>FIFO:</strong> First-In-First-Out - evicts the oldest block</li><li><strong>LRU:</strong> Least Recently Used - evicts least recently accessed</li><li><strong>LFU:</strong> Least Frequently Used - evicts least accessed overall</li><li><strong>Clock:</strong> Approximates LRU using reference bits</li><li><strong>Optimal:</strong> Theoretical best (requires future knowledge)</li><li><strong>RL:</strong> Reinforcement Learning - learns utility scores</li></ul>',
    'workloads': '<h3>Preset Workloads</h3><p>Common memory access patterns:</p><ul><li><strong>Sequential:</strong> 0, 1, 2, 3... - tests streaming performance</li><li><strong>Loop:</strong> Repeating pattern - tests temporal locality</li><li><strong>Random:</strong> Random accesses - no locality</li><li><strong>Zipf:</strong> 80/20 rule - some blocks accessed much more</li><li><strong>Stack:</strong> Push/pop pattern - tests stack locality</li></ul>',
    'comparison': '<h3>Comparison Mode</h3><p>Run two different policies side-by-side with the same access sequence to compare performance.</p><p>This helps visualize how different algorithms handle the same workload.</p>',
    'benchmark': '<h3>Benchmark Mode</h3><p>Runs all policies on the same workload to compare hit rates and find the best performer.</p><p>Tests each policy with random accesses to get statistically meaningful results.</p>',
    'explanation': '<h3>Decision Explanation</h3><p>This panel shows why each decision was made:</p><ul><li>Why a particular block was chosen for eviction</li><li>How metadata (timestamps, frequencies, Q-values) influenced the decision</li><li>The logic behind hits, misses, and bypasses</li></ul>'
};

const WORKLOADS = {
    sequential: () => Array.from({ length: 20 }, (_, i) => i),
    loop: () => {
        const loop = [];
        for (let j = 0; j < 3; j++) {
            for (let i = 0; i < 8; i++) loop.push(i);
        }
        return loop;
    },
    random: () => Array.from({ length: 20 }, () => Math.floor(Math.random() * 20)),
    zipf: () => {
        const zipf = [];
        for (let i = 0; i < 30; i++) {
            const r = Math.random();
            if (r < 0.8) zipf.push(Math.floor(Math.random() * 4));
            else zipf.push(Math.floor(Math.random() * 16) + 4);
        }
        return zipf;
    },
    stack: () => {
        const stack = [];
        for (let i = 0; i < 10; i++) stack.push(i);
        for (let i = 9; i >= 0; i--) stack.push(i);
        return stack;
    }
};

// ==========================================
// Simulator - Core Engine
// ==========================================
class Simulator {
    constructor(name = 'Main') {
        this.name = name;
        this.size = 4;
        this.policy = 'FIFO';
        this.blocks = [];
        this.stats = { hits: 0, misses: 0, bypass: 0, total: 0 };
        this.accessCounter = 0;
        this.insertCounter = 0;
        this.clockHand = 0;
        this.qTable = {};
        this.bypassEnabled = true;
        this.learningRate = 0.2;
        this.discountFactor = 0.99;
        this.futureAccesses = [];
        this.currentPosition = 0;
        this.initBlocks();
    }

    initBlocks() {
        this.blocks = [];
        for (let i = 0; i < 16; i++) {
            this.blocks.push(new CacheBlock(i));
        }
    }

    setCacheSize(size) {
        this.size = size;
        this.resetStats();
        if (this.render) this.render();
    }

    setPolicy(policy) {
        this.policy = policy;
        this.resetStats();
    }

    setBypass(val) {
        this.bypassEnabled = val;
    }

    setFutureAccesses(accesses) {
        this.futureAccesses = accesses;
        this.currentPosition = 0;
    }

    resetStats() {
        this.stats = { hits: 0, misses: 0, bypass: 0, total: 0 };
        this.accessCounter = 0;
        this.insertCounter = 0;
        this.clockHand = 0;
        this.qTable = {};
        this.blocks.forEach(b => b.reset());
        if (this.updateStatsUI) this.updateStatsUI();
        if (this.render) this.render();
    }

    access(address) {
        this.accessCounter++;
        this.stats.total++;
        this.currentPosition++;

        if (this.policy === 'RL') {
            for (let i = 0; i < this.size; i++) {
                if (this.blocks[i].data !== null) {
                    this.blocks[i].qValue *= this.discountFactor;
                    this.qTable[this.blocks[i].data] = this.blocks[i].qValue;
                }
            }
        }

        const block = this.blocks.find(b => b.data === address);
        if (block) {
            this.handleHit(block);
            return this.createResult('HIT', block, address);
        }

        this.stats.misses++;

        if (this.policy === 'RL' && this.bypassEnabled) {
            const bypassResult = this.checkBypass(address);
            if (bypassResult) return bypassResult;
        }

        const emptyBlock = this.blocks.find(b => b.data === null && b.index < this.size);
        if (emptyBlock) {
            this.handleInsert(emptyBlock, address);
            return this.createResult('MISS (Load)', emptyBlock, address);
        }

        const victimIndex = this.getVictimIndex();
        const evictedData = this.blocks[victimIndex].data;
        this.handleEviction(this.blocks[victimIndex], address);
        return this.createResult('MISS (Replace)', this.blocks[victimIndex], address, evictedData);
    }

    checkBypass(address) {
        const incomingQ = this.qTable[address] || 0.0;
        const currentBlocks = this.blocks.slice(0, this.size).filter(b => b.data !== null);
        if (currentBlocks.length > 0) {
            const minCacheQ = Math.min(...currentBlocks.map(b => b.qValue));
            if (incomingQ < minCacheQ && minCacheQ > 0.05) {
                this.stats.bypass++;
                this.qTable[address] = (this.qTable[address] || 0) + 0.01;
                return this.createResult('BYPASS', null, address, null, incomingQ, minCacheQ);
            }
        }
        return null;
    }

    handleHit(block) {
        this.stats.hits++;
        block.lastAccess = this.accessCounter;
        block.freq++;
        block.referenceBit = true;
        if (this.policy === 'RL') {
            const reward = 1.0;
            block.qValue += this.learningRate * (reward - block.qValue);
            this.qTable[block.data] = block.qValue;
        }
    }

    handleInsert(block, address) {
        block.data = address;
        block.lastAccess = this.accessCounter;
        block.freq = 1;
        block.insertTime = this.insertCounter++;
        block.referenceBit = true;
        block.arrivalTime = Date.now();
        if (this.policy === 'RL') {
            block.qValue = this.qTable[address] || 0.0;
        }
    }

    handleEviction(block, newAddress) {
        block.data = newAddress;
        block.lastAccess = this.accessCounter;
        block.freq = 1;
        block.insertTime = this.insertCounter++;
        block.referenceBit = true;
        block.arrivalTime = Date.now();
        if (this.policy === 'RL') {
            block.qValue = this.qTable[newAddress] || 0.0;
        }
    }

    getVictimIndex() {
        const validBlocks = this.blocks.slice(0, this.size);
        switch(this.policy) {
            case 'FIFO': return this.getFIFOVictim(validBlocks);
            case 'LRU': return this.getLRUVictim(validBlocks);
            case 'LFU': return this.getLFUVictim(validBlocks);
            case 'CLOCK': return this.getClockVictim(validBlocks);
            case 'OPTIMAL': return this.getOptimalVictim(validBlocks);
            case 'RL': return this.getRLVictim(validBlocks);
            default: return 0;
        }
    }

    getFIFOVictim(blocks) {
        let minIdx = 0;
        let minTime = blocks[0].insertTime;
        for (let i = 1; i < blocks.length; i++) {
            if (blocks[i].insertTime < minTime) {
                minTime = blocks[i].insertTime;
                minIdx = i;
            }
        }
        return blocks[minIdx].index;
    }

    getLRUVictim(blocks) {
        let minIdx = 0;
        let minTime = blocks[0].lastAccess;
        for (let i = 1; i < blocks.length; i++) {
            if (blocks[i].lastAccess < minTime) {
                minTime = blocks[i].lastAccess;
                minIdx = i;
            }
        }
        return blocks[minIdx].index;
    }

    getLFUVictim(blocks) {
        let minFreq = blocks[0].freq;
        let candidates = [blocks[0]];
        for (let i = 1; i < blocks.length; i++) {
            if (blocks[i].freq < minFreq) {
                minFreq = blocks[i].freq;
                candidates = [blocks[i]];
            } else if (blocks[i].freq === minFreq) {
                candidates.push(blocks[i]);
            }
        }
        if (candidates.length > 1) {
            let minTime = candidates[0].lastAccess;
            let victim = candidates[0];
            for (let i = 1; i < candidates.length; i++) {
                if (candidates[i].lastAccess < minTime) {
                    minTime = candidates[i].lastAccess;
                    victim = candidates[i];
                }
            }
            return victim.index;
        }
        return candidates[0].index;
    }

    getClockVictim(blocks) {
        while (true) {
            const block = blocks[this.clockHand];
            if (!block.referenceBit) {
                const victim = this.clockHand;
                this.clockHand = (this.clockHand + 1) % this.size;
                return blocks[victim].index;
            }
            block.referenceBit = false;
            this.clockHand = (this.clockHand + 1) % this.size;
        }
    }

    getOptimalVictim(blocks) {
        let maxDistance = -1;
        let victimIndex = -1;
        blocks.forEach(block => {
            const nextUse = this.futureAccesses.indexOf(block.data, this.currentPosition);
            const distance = nextUse === -1 ? Infinity : nextUse - this.currentPosition;
            if (distance > maxDistance) {
                maxDistance = distance;
                victimIndex = block.index;
            }
        });
        return victimIndex;
    }

    getRLVictim(blocks) {
        let minIdx = 0;
        let minQ = blocks[0].qValue;
        for (let i = 1; i < blocks.length; i++) {
            if (blocks[i].qValue < minQ) {
                minQ = blocks[i].qValue;
                minIdx = i;
            }
        }
        return blocks[minIdx].index;
    }

    createResult(status, block, address, evictedData = null, incomingQ = null, minCacheQ = null) {
        return {
            status,
            blockIndex: block ? block.index : null,
            data: address,
            evictedData,
            explanation: this.getExplanation(status, block, evictedData, incomingQ, minCacheQ)
        };
    }

    getExplanation(type, block, evictedData, incomingQ, minCacheQ) {
        switch(type) {
            case 'HIT':
                return {
                    title: 'Cache Hit!',
                    description: 'Block ' + block.data + ' was found in cache at index ' + block.index + '.',
                    details: this.getHitDetails(block)
                };
            case 'BYPASS':
                return {
                    title: 'Intelligent Bypass',
                    description: 'Block bypassed - low utility score (' + (incomingQ ? incomingQ.toFixed(3) : 0) + ') vs cache min (' + (minCacheQ ? minCacheQ.toFixed(3) : 0) + ').',
                    details: 'ML model predicts this block has low value. Saving cache space for higher-value data.'
                };
            case 'MISS (Load)':
                return {
                    title: 'Cache Miss - Free Slot',
                    description: 'Block loaded into empty slot ' + block.index + '.',
                    details: 'No eviction needed. Cache was not full.'
                };
            case 'MISS (Replace)':
                return {
                    title: 'Cache Miss - Eviction',
                    description: 'Evicted block ' + evictedData + ' from index ' + block.index + ' to make room.',
                    details: this.getEvictionReason(block)
                };
            default:
                return { title: 'Unknown', description: '', details: '' };
        }
    }

    getHitDetails(block) {
        switch(this.policy) {
            case 'LRU': return 'Last access time updated to ' + block.lastAccess + '.';
            case 'LFU': return 'Frequency incremented to ' + block.freq + '.';
            case 'CLOCK': return 'Reference bit set to true.';
            case 'RL': return 'Q-value increased to ' + block.qValue.toFixed(3) + ' (learning from hit).';
            default: return 'No metadata update needed for FIFO.';
        }
    }

    getEvictionReason(block) {
        switch(this.policy) {
            case 'FIFO': return 'FIFO: Block ' + block.data + ' was the oldest (inserted at step ' + block.insertTime + ').';
            case 'LRU': return 'LRU: Block ' + block.data + ' was least recently used (last access: step ' + block.lastAccess + ').';
            case 'LFU': return 'LFU: Block ' + block.data + ' had lowest frequency (' + block.freq + ').';
            case 'CLOCK': return 'Clock: Block ' + block.data + ' had reference bit = false.';
            case 'OPTIMAL': return 'Optimal: Block ' + block.data + ' won\'t be needed for the longest time.';
            case 'RL': return 'RL: Block ' + block.data + ' had lowest Q-value (' + block.qValue.toFixed(3) + ').';
            default: return '';
        }
    }

    updateStatsUI() {}
    render() {}
}

// ==========================================
// UI Controller
// ==========================================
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
        const rate = sim.stats.total === 0 ? 0 : ((sim.stats.hits / sim.stats.total) * 100).toFixed(1);
        document.getElementById('stat-rate').textContent = rate + '%';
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
        entry.innerHTML = `<span class="log-step">#${stepNum}</span><span class="log-msg ${type}">${message}</span>`;
        this.elements.logConsole.prepend(entry);
    }

    renderCacheGrid(simulator, container = this.elements.cacheGrid) {
        simulator.blocks.forEach((block, i) => {
            if (i >= simulator.size) {
                const el = container.querySelector('#block-' + i);
                if (el) el.remove();
                return;
            }
            let el = container.querySelector('#block-' + i);
            if (!el) {
                el = document.createElement('div');
                el.id = 'block-' + i;
                container.appendChild(el);
            }
            let cssClass = 'cache-block ' + (block.data === null ? 'empty' : 'occupied');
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
            case 'RL': 
                const percent = (block.qValue * 100).toFixed(0);
                return `<div class="utility-bar"><div class="utility-fill" style="width: ${percent}%"></div></div>
                        <span class="policy-badge q-badge">Q: ${block.qValue.toFixed(2)}</span>`;
            default: return '';
        }
    }

    highlightBlock(index, type, container = this.elements.cacheGrid) {
        const el = container.querySelector('#block-' + index);
        if (!el) return;
        el.classList.remove('anim-hit', 'anim-miss');
        void el.offsetWidth;
        el.classList.add(type === 'hit' ? 'anim-hit' : 'anim-miss');
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        const colors = { error: 'var(--danger)', success: 'var(--success)', warning: 'var(--warning)' };
        if (colors[type]) toast.style.borderLeftColor = colors[type];
        this.elements.toastContainer.appendChild(toast);
        setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
    }

    resetExplanation() {
        this.elements.explanationPanel.innerHTML = '<p>Start simulating to see detailed explanations of each decision.</p>';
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

// ==========================================
// Chart Controller
// ==========================================
class ChartController {
    constructor() {
        this.chart = null;
    }

    init() {
        const ctx = document.getElementById('hitRateChart').getContext('2d');
        this.chart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Primary Policy',
                    data: [],
                    borderColor: '#2563eb',
                    backgroundColor: 'rgba(37, 99, 235, 0.1)',
                    tension: 0.4,
                    fill: true
                }, {
                    label: 'Comparison Policy',
                    data: [],
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    tension: 0.4,
                    fill: true,
                    hidden: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, position: 'top' },
                    title: { display: true, text: 'Hit Rate Over Time' }
                },
                scales: {
                    y: { beginAtZero: true, max: 100, title: { display: true, text: 'Hit Rate (%)' } },
                    x: { title: { display: true, text: 'Access Number' } }
                }
            }
        });
    }

    update(primaryStats, comparisonStats = null) {
        const primaryRate = primaryStats.total === 0 ? 0 : ((primaryStats.hits / primaryStats.total) * 100);
        this.chart.data.labels.push(primaryStats.total);
        this.chart.data.datasets[0].data.push(primaryRate);
        if (comparisonStats) {
            const compRate = comparisonStats.total === 0 ? 0 : ((comparisonStats.hits / comparisonStats.total) * 100);
            this.chart.data.datasets[1].data.push(compRate);
        }
        if (this.chart.data.labels.length > 50) {
            this.chart.data.labels.shift();
            this.chart.data.datasets[0].data.shift();
            if (comparisonStats) this.chart.data.datasets[1].data.shift();
        }
        this.chart.update('none');
    }

    reset() {
        this.chart.data.labels = [];
        this.chart.data.datasets[0].data = [];
        this.chart.data.datasets[1].data = [];
        this.chart.update();
    }

    toggleComparison(enabled) {
        this.chart.data.datasets[1].hidden = !enabled;
        this.chart.update();
    }

    updateTheme(isDark) {
        const gridColor = isDark ? '#334155' : '#e2e8f0';
        const textColor = isDark ? '#94a3b8' : '#64748b';
        this.chart.options.scales.x.grid.color = gridColor;
        this.chart.options.scales.y.grid.color = gridColor;
        this.chart.options.scales.x.ticks.color = textColor;
        this.chart.options.scales.y.ticks.color = textColor;
        this.chart.update();
    }
}

// ==========================================
// Theme Manager
// ==========================================
class ThemeManager {
    constructor() {
        this.currentTheme = 'light';
        this.callbacks = [];
    }

    init() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
    }

    setTheme(theme) {
        this.currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        this.callbacks.forEach(cb => cb(theme === 'dark'));
    }

    toggle() {
        const newTheme = this.currentTheme === 'dark' ? 'light' : 'dark';
        this.setTheme(newTheme);
        return newTheme;
    }

    onThemeChange(callback) {
        this.callbacks.push(callback);
    }
}

// ==========================================
// Modal Manager
// ==========================================
class ModalManager {
    constructor() {
        this.modals = {
            benchmark: document.getElementById('benchmark-modal'),
            help: document.getElementById('help-modal')
        };
        this.elements = {
            helpTitle: document.getElementById('help-title'),
            helpContent: document.getElementById('help-content')
        };
        this.initEventListeners();
    }

    initEventListeners() {
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.target.closest('.modal').style.display = 'none';
            });
        });
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });
        document.querySelectorAll('.help-icon').forEach(icon => {
            icon.addEventListener('click', () => this.showHelp(icon.dataset.help));
        });
    }

    showHelp(topic) {
        const content = HELP_CONTENT[topic] || '<p>No help available.</p>';
        this.elements.helpTitle.textContent = topic.charAt(0).toUpperCase() + topic.slice(1);
        this.elements.helpContent.innerHTML = content;
        this.modals.help.style.display = 'flex';
    }

    showBenchmark() {
        this.modals.benchmark.style.display = 'flex';
    }
}

// ==========================================
// Benchmark
// ==========================================
class Benchmark {
    constructor() {
        this.results = [];
    }

    run(workload, cacheSize) {
        const policies = ['FIFO', 'LRU', 'LFU', 'CLOCK', 'OPTIMAL', 'RL'];
        this.results = [];
        policies.forEach(policy => {
            const sim = new Simulator();
            sim.setCacheSize(cacheSize);
            sim.setPolicy(policy);
            if (policy === 'OPTIMAL') {
                sim.setFutureAccesses([...workload]);
            }
            workload.forEach(addr => sim.access(addr));
            const hitRate = (sim.stats.hits / sim.stats.total * 100);
            this.results.push({
                policy: policy,
                hits: sim.stats.hits,
                misses: sim.stats.misses,
                hitRate: hitRate
            });
        });
        this.results.sort((a, b) => b.hitRate - a.hitRate);
        return this.results;
    }

    displayResults() {
        const modal = document.getElementById('benchmark-modal');
        const resultsDiv = document.getElementById('benchmark-results');
        const cacheSize = document.getElementById('cache-size').value;
        let html = '<table class="benchmark-table"><thead><tr><th>Rank</th><th>Policy</th><th>Hits</th><th>Misses</th><th>Hit Rate</th></tr></thead><tbody>';
        this.results.forEach((result, index) => {
            const winnerClass = index === 0 ? 'winner' : '';
            html += `<tr class="${winnerClass}"><td>#${index + 1}</td><td>${result.policy}</td><td>${result.hits}</td><td>${result.misses}</td><td>${result.hitRate.toFixed(2)}%</td></tr>`;
        });
        html += '</tbody></table>';
        html += `<p style="margin-top: 1rem; font-size: 0.9rem; color: var(--text-muted);">Tested on ${this.results[0].hits + this.results[0].misses} accesses with cache size ${cacheSize}.</p>`;
        resultsDiv.innerHTML = html;
        modal.style.display = 'flex';
    }
}

// ==========================================
// Main App
// ==========================================
class App {
    constructor() {
        this.sim = new Simulator('Primary');
        this.comparisonSim = null;
        this.ui = new UIController();
        this.chart = new ChartController();
        this.theme = new ThemeManager();
        this.modals = new ModalManager();
        this.benchmark = new Benchmark();
        this.currentWorkload = [];
        this.workloadIndex = 0;
        this.init();
    }

    init() {
        this.theme.init();
        this.theme.onThemeChange((isDark) => this.chart.updateTheme(isDark));
        this.chart.init();
        this.sim.updateStatsUI = () => this.ui.updateStats(this.sim);
        this.sim.render = () => this.ui.renderCacheGrid(this.sim);
        this.bindEvents();
        this.ui.updatePolicyInfo(this.sim.policy);
        this.ui.updateStats(this.sim);
        this.sim.render();
    }

    bindEvents() {
        document.getElementById('theme-toggle').addEventListener('click', () => this.theme.toggle());
        document.getElementById('policy-select').addEventListener('change', (e) => {
            this.sim.setPolicy(e.target.value);
            this.ui.updatePolicyInfo(e.target.value);
            this.sim.render();
        });
        document.getElementById('cache-size').addEventListener('change', (e) => {
            let val = parseInt(e.target.value);
            val = Math.max(1, Math.min(16, val));
            e.target.value = val;
            this.sim.setCacheSize(val);
            if (this.comparisonSim) this.comparisonSim.setCacheSize(val);
        });
        document.getElementById('bypass-toggle').addEventListener('change', (e) => {
            this.sim.setBypass(e.target.checked);
        });
        document.getElementById('btn-reset').addEventListener('click', () => this.reset());
        document.getElementById('btn-access').addEventListener('click', () => this.runAccess());
        document.getElementById('block-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.runAccess();
        });
        document.getElementById('btn-random').addEventListener('click', () => {
            const randomBlock = Math.floor(Math.random() * 20);
            document.getElementById('block-input').value = randomBlock;
            this.runAccess(randomBlock);
        });
        document.getElementById('workload-seq').addEventListener('click', () => this.runWorkload('sequential'));
        document.getElementById('workload-loop').addEventListener('click', () => this.runWorkload('loop'));
        document.getElementById('workload-random').addEventListener('click', () => this.runWorkload('random'));
        document.getElementById('workload-zipf').addEventListener('click', () => this.runWorkload('zipf'));
        document.getElementById('workload-stack').addEventListener('click', () => this.runWorkload('stack'));
        document.getElementById('comparison-toggle').addEventListener('change', () => this.toggleComparisonMode());
        document.getElementById('comparison-policy').addEventListener('change', (e) => {
            if (this.comparisonSim) {
                this.comparisonSim.setPolicy(e.target.value);
                this.comparisonSim.render();
            }
        });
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
        let msg = 'Block ' + result.data;
        let cssClass = '';
        if (result.status === 'HIT') {
            msg += ' -> HIT [' + result.blockIndex + ']';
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
            msg += ' -> MISS (Load [' + result.blockIndex + '])';
            cssClass = 'log-miss';
            if (type === 'primary') {
                this.ui.showToast('Cache Miss (Free Slot)', 'warning');
                this.ui.highlightBlock(result.blockIndex, 'miss');
            }
        } else {
            msg += ' -> MISS (Evicted ' + result.evictedData + ')';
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
        if (this.sim.policy === 'OPTIMAL') {
            this.sim.setFutureAccesses([...this.currentWorkload]);
        }
        if (this.comparisonSim?.policy === 'OPTIMAL') {
            this.comparisonSim.setFutureAccesses([...this.currentWorkload]);
        }
        const interval = setInterval(() => {
            if (this.workloadIndex >= this.currentWorkload.length) {
                clearInterval(interval);
                this.ui.showToast('Completed ' + type + ' workload!', 'success');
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

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
