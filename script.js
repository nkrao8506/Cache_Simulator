// ==========================================
// 1. DATA MODELS
// ==========================================

class CacheBlock {
    constructor(index) {
        this.index = index;
        this.data = null;
        this.insertTime = 0;
        this.lastAccess = 0;
        this.freq = 0;
        this.qValue = 0.0;
        this.referenceBit = false; // For Clock policy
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
// 2. SIMULATOR ENGINE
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
        this.clockHand = 0; // For Clock policy
        
        // ML Specifics
        this.qTable = {};
        this.bypassEnabled = true;
        this.learningRate = 0.2;
        this.discountFactor = 0.99;
        
        // For Optimal policy - need to know future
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
        this.render();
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
        this.updateStatsUI();
        this.render();
    }

    access(address) {
        this.accessCounter++;
        this.stats.total++;
        this.currentPosition++;

        // ML Decay Step
        if (this.policy === 'RL') {
            for(let i = 0; i < this.size; i++) {
                if(this.blocks[i].data !== null) {
                    this.blocks[i].qValue *= this.discountFactor;
                    this.qTable[this.blocks[i].data] = this.blocks[i].qValue;
                }
            }
        }

        // Check for HIT
        const block = this.blocks.find(b => b.data === address);
        
        if (block) {
            this.handleHit(block);
            return { 
                status: 'HIT', 
                blockIndex: block.index, 
                data: address,
                explanation: this.getExplanation('HIT', block)
            };
        }

        // Handle MISS
        this.stats.misses++;

        // ML Bypass Logic
        if (this.policy === 'RL' && this.bypassEnabled) {
            const incomingQ = this.qTable[address] || 0.0;
            const currentBlocks = this.blocks.slice(0, this.size).filter(b => b.data !== null);
            
            if (currentBlocks.length > 0) {
                const minCacheQ = Math.min(...currentBlocks.map(b => b.qValue));
                
                if (incomingQ < minCacheQ && minCacheQ > 0.05) {
                    this.stats.bypass++;
                    this.qTable[address] = (this.qTable[address] || 0) + 0.01;
                    return { 
                        status: 'BYPASS', 
                        data: address,
                        explanation: this.getExplanation('BYPASS', null, incomingQ, minCacheQ)
                    };
                }
            }
        }

        // Insert (Free Slot)
        const emptyBlock = this.blocks.find(b => b.data === null && b.index < this.size);
        if (emptyBlock) {
            this.handleInsert(emptyBlock, address);
            return { 
                status: 'MISS (Load)', 
                blockIndex: emptyBlock.index, 
                data: address,
                explanation: this.getExplanation('LOAD', emptyBlock)
            };
        }

        // Evict (Cache Full)
        const victimIndex = this.getVictimIndex();
        const evictedData = this.blocks[victimIndex].data;
        this.handleEviction(this.blocks[victimIndex], address);
        return { 
            status: 'MISS (Replace)', 
            blockIndex: victimIndex, 
            evictedData: evictedData, 
            newData: address,
            explanation: this.getExplanation('REPLACE', this.blocks[victimIndex], evictedData)
        };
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
            case 'FIFO':
                return this.getFIFOVictim(validBlocks);
            case 'LRU':
                return this.getLRUVictim(validBlocks);
            case 'LFU':
                return this.getLFUVictim(validBlocks);
            case 'CLOCK':
                return this.getClockVictim(validBlocks);
            case 'OPTIMAL':
                return this.getOptimalVictim(validBlocks);
            case 'RL':
                return this.getRLVictim(validBlocks);
            default:
                return 0;
        }
    }

    getFIFOVictim(blocks) {
        let minTime = Infinity;
        let victimIndex = -1;
        blocks.forEach(b => {
            if (b.insertTime < minTime) { 
                minTime = b.insertTime; 
                victimIndex = b.index; 
            }
        });
        return victimIndex;
    }

    getLRUVictim(blocks) {
        let minTime = Infinity;
        let victimIndex = -1;
        blocks.forEach(b => {
            if (b.lastAccess < minTime) { 
                minTime = b.lastAccess; 
                victimIndex = b.index; 
            }
        });
        return victimIndex;
    }

    getLFUVictim(blocks) {
        let minFreq = Infinity;
        let candidates = [];
        blocks.forEach(b => {
            if (b.freq < minFreq) { 
                minFreq = b.freq; 
                candidates = [b.index]; 
            } else if (b.freq === minFreq) { 
                candidates.push(b.index); 
            }
        });
        // Tie-break with LRU
        if (candidates.length > 1) {
            let minTime = Infinity;
            let victimIndex = -1;
            candidates.forEach(idx => {
                if (this.blocks[idx].lastAccess < minTime) { 
                    minTime = this.blocks[idx].lastAccess; 
                    victimIndex = idx; 
                }
            });
            return victimIndex;
        }
        return candidates[0];
    }

    getClockVictim(blocks) {
        while (true) {
            const block = blocks[this.clockHand];
            if (!block.referenceBit) {
                const victim = this.clockHand;
                this.clockHand = (this.clockHand + 1) % this.size;
                return victim;
            }
            block.referenceBit = false;
            this.clockHand = (this.clockHand + 1) % this.size;
        }
    }

    getOptimalVictim(blocks) {
        // Belady's Optimal: Evict the block that won't be used for the longest time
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
        let minQ = Infinity;
        let victimIndex = -1;
        blocks.forEach(b => {
            if (b.qValue < minQ) { 
                minQ = b.qValue; 
                victimIndex = b.index; 
            }
        });
        return victimIndex;
    }

    getExplanation(type, block, extra = null) {
        switch(type) {
            case 'HIT':
                return {
                    title: 'Cache Hit!',
                    description: `Block ${block.data} was found in cache at index ${block.index}.`,
                    details: this.policy === 'LRU' ? `Last access time updated to ${block.lastAccess}.` :
                             this.policy === 'LFU' ? `Frequency incremented to ${block.freq}.` :
                             this.policy === 'CLOCK' ? `Reference bit set to true.` :
                             this.policy === 'RL' ? `Q-value increased to ${block.qValue.toFixed(3)} (learning from hit).` :
                             'No metadata update needed for FIFO.'
                };
            case 'BYPASS':
                return {
                    title: 'Intelligent Bypass',
                    description: `Block bypassed - low utility score (${extra.toFixed(3)}) compared to cache minimum (${extra.toFixed(3)}).`,
                    details: 'ML model predicts this block has low value. Saving cache space for higher-value data.'
                };
            case 'LOAD':
                return {
                    title: 'Cache Miss - Free Slot',
                    description: `Block loaded into empty slot ${block.index}.`,
                    details: 'No eviction needed. Cache was not full.'
                };
            case 'REPLACE':
                const victimBlock = this.blocks.find(b => b.data === extra);
                return {
                    title: 'Cache Miss - Eviction',
                    description: `Evicted block ${extra} from index ${victimBlock?.index} to make room.`,
                    details: this.getEvictionReason(victimBlock)
                };
            default:
                return { title: 'Unknown', description: '', details: '' };
        }
    }

    getEvictionReason(block) {
        switch(this.policy) {
            case 'FIFO':
                return `FIFO: Block ${block.data} was the oldest (inserted at step ${block.insertTime}).`;
            case 'LRU':
                return `LRU: Block ${block.data} was least recently used (last access: step ${block.lastAccess}).`;
            case 'LFU':
                return `LFU: Block ${block.data} had lowest frequency (${block.freq}).`;
            case 'CLOCK':
                return `Clock: Block ${block.data} had reference bit = false (not recently accessed).`;
            case 'OPTIMAL':
                return `Optimal: Block ${block.data} won't be needed for the longest time.`;
            case 'RL':
                return `RL: Block ${block.data} had lowest Q-value (${block.qValue.toFixed(3)}).`;
            default:
                return '';
        }
    }

    updateStatsUI() {
        // This will be overridden by the main controller
    }

    render() {
        // This will be overridden by the main controller
    }
}

// ==========================================
// 3. MAIN CONTROLLER
// ==========================================

const sim = new Simulator('Primary');
let comparisonSim = null;
let hitRateChart = null;
let chartData = {
    labels: [],
    primary: [],
    comparison: []
};

// Policy Information
const policyInfo = {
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
        desc: '<strong>Q-Learning (ML):</strong> Assigns a "Utility Score" to every address. Hits increase score; time decays it.',
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(m) where m = unique addresses',
        pros: 'Adapts to workload, learns patterns, can bypass low-value data',
        cons: 'Higher overhead, needs training, more memory for Q-table'
    }
};

// Help Content
const helpContent = {
    'policy': `
        <h3>Cache Replacement Policies</h3>
        <p>Different strategies for deciding which block to evict when the cache is full:</p>
        <ul>
            <li><strong>FIFO:</strong> First-In-First-Out - evicts the oldest block</li>
            <li><strong>LRU:</strong> Least Recently Used - evicts least recently accessed</li>
            <li><strong>LFU:</strong> Least Frequently Used - evicts least accessed overall</li>
            <li><strong>Clock:</strong> Approximates LRU using reference bits</li>
            <li><strong>Optimal:</strong> Theoretical best (requires future knowledge)</li>
            <li><strong>RL:</strong> Reinforcement Learning - learns utility scores</li>
        </ul>
    `,
    'workloads': `
        <h3>Preset Workloads</h3>
        <p>Common memory access patterns:</p>
        <ul>
            <li><strong>Sequential:</strong> 0, 1, 2, 3... - tests streaming performance</li>
            <li><strong>Loop:</strong> Repeating pattern - tests temporal locality</li>
            <li><strong>Random:</strong> Random accesses - no locality</li>
            <li><strong>Zipf:</strong> 80/20 rule - some blocks accessed much more</li>
            <li><strong>Stack:</strong> Push/pop pattern - tests stack locality</li>
        </ul>
    `,
    'comparison': `
        <h3>Comparison Mode</h3>
        <p>Run two different policies side-by-side with the same access sequence to compare performance.</p>
        <p>This helps visualize how different algorithms handle the same workload.</p>
    `,
    'benchmark': `
        <h3>Benchmark Mode</h3>
        <p>Runs all policies on the same workload to compare hit rates and find the best performer.</p>
        <p>Tests each policy with 100 random accesses to get statistically meaningful results.</p>
    `,
    'explanation': `
        <h3>Decision Explanation</h3>
        <p>This panel shows why each decision was made:</p>
        <ul>
            <li>Why a particular block was chosen for eviction</li>
            <li>How metadata (timestamps, frequencies, Q-values) influenced the decision</li>
            <li>The logic behind hits, misses, and bypasses</li>
        </ul>
    `
};

// DOM Elements
const elPolicy = document.getElementById('policy-select');
const elSize = document.getElementById('cache-size');
const elInput = document.getElementById('block-input');
const elCacheGrid = document.getElementById('cache-container');
const elComparisonGrid = document.getElementById('comparison-container');
const elLog = document.getElementById('log-console');
const elBypassContainer = document.getElementById('ml-controls');
const elBypassToggle = document.getElementById('bypass-toggle');
const elStatBypassContainer = document.getElementById('stat-bypass-container');
const elComparisonToggle = document.getElementById('comparison-toggle');
const elComparisonPolicy = document.getElementById('comparison-policy');
const elExplanationPanel = document.getElementById('explanation-panel');
const elComplexityInfo = document.getElementById('complexity-info');

// Initialize Chart
function initChart() {
    const ctx = document.getElementById('hitRateChart').getContext('2d');
    hitRateChart = new Chart(ctx, {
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
                legend: {
                    display: true,
                    position: 'top'
                },
                title: {
                    display: true,
                    text: 'Hit Rate Over Time'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    title: {
                        display: true,
                        text: 'Hit Rate (%)'
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Access Number'
                    }
                }
            }
        }
    });
}

// Update Policy Info
function updatePolicyInfo() {
    const policy = elPolicy.value;
    const info = policyInfo[policy];
    
    document.getElementById('policy-desc').innerHTML = info.desc;
    
    // Update complexity info
    elComplexityInfo.innerHTML = `
        <div class="complexity-item"><span>Time:</span><span>${info.timeComplexity}</span></div>
        <div class="complexity-item"><span>Space:</span><span>${info.spaceComplexity}</span></div>
        <div style="margin-top: 0.5rem; font-size: 0.75rem;">
            <strong>Pros:</strong> ${info.pros}<br>
            <strong>Cons:</strong> ${info.cons}
        </div>
    `;
    
    // Show/hide ML controls
    if (policy === 'RL') {
        elBypassContainer.style.display = 'flex';
        elStatBypassContainer.style.display = 'block';
        document.getElementById('policy-desc').classList.add('ml-info');
    } else {
        elBypassContainer.style.display = 'none';
        elStatBypassContainer.style.display = 'none';
        document.getElementById('policy-desc').classList.remove('ml-info');
    }
}

// Theme Toggle
function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    
    // Update chart colors for dark mode
    if (hitRateChart) {
        const isDark = newTheme === 'dark';
        hitRateChart.options.scales.x.grid.color = isDark ? '#334155' : '#e2e8f0';
        hitRateChart.options.scales.y.grid.color = isDark ? '#334155' : '#e2e8f0';
        hitRateChart.options.scales.x.ticks.color = isDark ? '#94a3b8' : '#64748b';
        hitRateChart.options.scales.y.ticks.color = isDark ? '#94a3b8' : '#64748b';
        hitRateChart.update();
    }
}

// Load saved theme
function loadTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
}

// Comparison Mode
function toggleComparisonMode() {
    const enabled = elComparisonToggle.checked;
    const wrapper = document.getElementById('cache-wrapper');
    
    if (enabled) {
        elComparisonPolicy.style.display = 'block';
        elComparisonGrid.style.display = 'grid';
        wrapper.classList.add('comparison-mode');
        
        // Create comparison simulator
        comparisonSim = new Simulator('Comparison');
        comparisonSim.setCacheSize(parseInt(elSize.value));
        comparisonSim.setPolicy(elComparisonPolicy.value);
        comparisonSim.updateStatsUI = updateComparisonStatsUI;
        comparisonSim.render = renderComparison;
        
        // Enable comparison dataset in chart
        hitRateChart.data.datasets[1].hidden = false;
        hitRateChart.update();
        
        renderComparison();
        showToast('Comparison mode enabled', 'info');
    } else {
        elComparisonPolicy.style.display = 'none';
        elComparisonGrid.style.display = 'none';
        wrapper.classList.remove('comparison-mode');
        comparisonSim = null;
        
        // Hide comparison dataset
        hitRateChart.data.datasets[1].hidden = true;
        hitRateChart.update();
    }
}

// Workload Generators
const workloads = {
    sequential: () => {
        const seq = [];
        for (let i = 0; i < 20; i++) seq.push(i);
        return seq;
    },
    loop: () => {
        const loop = [];
        for (let j = 0; j < 3; j++) {
            for (let i = 0; i < 8; i++) loop.push(i);
        }
        return loop;
    },
    random: () => {
        const rand = [];
        for (let i = 0; i < 20; i++) rand.push(Math.floor(Math.random() * 20));
        return rand;
    },
    zipf: () => {
        // 80/20 rule - 80% of accesses to 20% of blocks
        const zipf = [];
        for (let i = 0; i < 30; i++) {
            const r = Math.random();
            if (r < 0.8) zipf.push(Math.floor(Math.random() * 4)); // 80% to blocks 0-3
            else zipf.push(Math.floor(Math.random() * 16) + 4); // 20% to rest
        }
        return zipf;
    },
    stack: () => {
        const stack = [];
        // Push phase
        for (let i = 0; i < 10; i++) stack.push(i);
        // Pop phase (access in reverse)
        for (let i = 9; i >= 0; i--) stack.push(i);
        return stack;
    }
};

function runWorkload(type) {
    const sequence = workloads[type]();
    
    // For optimal policy, set future accesses
    if (sim.policy === 'OPTIMAL') {
        sim.setFutureAccesses([...sequence]);
    }
    if (comparisonSim && comparisonSim.policy === 'OPTIMAL') {
        comparisonSim.setFutureAccesses([...sequence]);
    }
    
    // Run sequence with delay for visualization
    let index = 0;
    const interval = setInterval(() => {
        if (index >= sequence.length) {
            clearInterval(interval);
            showToast(`Completed ${type} workload!`, 'success');
            return;
        }
        
        elInput.value = sequence[index];
        runAccess(sequence[index]);
        index++;
    }, 300);
}

// Access Logic
function runAccess(address) {
    if (typeof address !== 'number') {
        address = parseInt(elInput.value);
    }
    if (isNaN(address)) { showToast("Enter valid integer", "error"); return; }
    
    const result = sim.access(address);
    processResult(result, 'primary');
    
    if (comparisonSim) {
        const compResult = comparisonSim.access(address);
        processResult(compResult, 'comparison');
    }
    
    updateChart();
    sim.render();
    if (comparisonSim) comparisonSim.render();
    sim.updateStatsUI();
    if (comparisonSim) comparisonSim.updateStatsUI();
}

function processResult(res, type) {
    let msg = `Block ${res.data}`;
    let cssClass = '';

    if (res.status === 'HIT') {
        msg += ` -> HIT [${res.blockIndex}]`;
        cssClass = 'log-hit';
        if (type === 'primary') {
            showToast("Cache Hit!", "success");
            highlightBlock(res.blockIndex, 'hit', type);
        }
    } else if (res.status === 'BYPASS') {
        msg += ` -> BYPASSED`;
        cssClass = 'log-bypass';
        if (type === 'primary') {
            showToast("Prediction: Low Value, Bypassed", "warning");
        }
    } else if (res.status.includes('Load')) {
        msg += ` -> MISS (Load [${res.blockIndex}])`;
        cssClass = 'log-miss';
        if (type === 'primary') {
            showToast("Cache Miss (Free Slot)", "warning");
            highlightBlock(res.blockIndex, 'miss', type);
        }
    } else {
        msg += ` -> MISS (Evicted ${res.evictedData})`;
        cssClass = 'log-miss';
        if (type === 'primary') {
            showToast("Cache Miss (Eviction)", "warning");
            highlightBlock(res.blockIndex, 'miss', type);
        }
    }
    
    // Update explanation panel only for primary
    if (type === 'primary' && res.explanation) {
        updateExplanation(res.explanation);
    }
    
    if (type === 'primary') {
        updateLog(msg, cssClass);
    }
}

function updateExplanation(explanation) {
    elExplanationPanel.innerHTML = `
        <h4>${explanation.title}</h4>
        <p>${explanation.description}</p>
        <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 0.5rem;">${explanation.details}</p>
    `;
}

function highlightBlock(index, type, simType) {
    const container = simType === 'comparison' ? elComparisonGrid : elCacheGrid;
    const el = container.querySelector(`#block-${index}`);
    if (!el) return;
    el.classList.remove('anim-hit', 'anim-miss');
    void el.offsetWidth;
    if (type === 'hit') el.classList.add('anim-hit');
    if (type === 'miss') el.classList.add('anim-miss');
}

function updateLog(msg, type) {
    const step = document.createElement('div');
    step.className = 'log-entry';
    step.innerHTML = `<span class="log-step">#${sim.stats.total}</span><span class="log-msg ${type}">${msg}</span>`;
    elLog.prepend(step);
}

function updateChart() {
    const primaryRate = sim.stats.total === 0 ? 0 : ((sim.stats.hits / sim.stats.total) * 100);
    
    chartData.labels.push(sim.stats.total);
    chartData.primary.push(primaryRate);
    
    hitRateChart.data.labels.push(sim.stats.total);
    hitRateChart.data.datasets[0].data.push(primaryRate);
    
    if (comparisonSim) {
        const compRate = comparisonSim.stats.total === 0 ? 0 : ((comparisonSim.stats.hits / comparisonSim.stats.total) * 100);
        chartData.comparison.push(compRate);
        hitRateChart.data.datasets[1].data.push(compRate);
    }
    
    // Keep only last 50 points for performance
    if (hitRateChart.data.labels.length > 50) {
        hitRateChart.data.labels.shift();
        hitRateChart.data.datasets[0].data.shift();
        if (comparisonSim) hitRateChart.data.datasets[1].data.shift();
    }
    
    hitRateChart.update('none'); // Update without animation for performance
}

// Stats UI
sim.updateStatsUI = function() {
    document.getElementById('stat-hits').textContent = this.stats.hits;
    document.getElementById('stat-misses').textContent = this.stats.misses;
    document.getElementById('stat-bypass').textContent = this.stats.bypass;
    document.getElementById('stat-total').textContent = this.stats.total;
    const rate = this.stats.total === 0 ? 0 : ((this.stats.hits / this.stats.total) * 100).toFixed(1);
    document.getElementById('stat-rate').textContent = `${rate}%`;
};

function updateComparisonStatsUI() {
    // Could add a separate stats display for comparison
}

// Render Functions
sim.render = function() {
    renderGrid(elCacheGrid, this, 'primary');
};

function renderComparison() {
    if (comparisonSim) {
        renderGrid(elComparisonGrid, comparisonSim, 'comparison');
    }
}

function renderGrid(container, simulator, type) {
    const wasEmpty = container.children.length === 0;
    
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

        let metaHtml = '';
        if (block.data !== null) {
            if (simulator.policy === 'FIFO') metaHtml = `<span class="policy-badge">In: ${block.insertTime}</span>`;
            else if (simulator.policy === 'LRU') metaHtml = `<span class="policy-badge">Time: ${block.lastAccess}</span>`;
            else if (simulator.policy === 'LFU') metaHtml = `<span class="policy-badge">Freq: ${block.freq}</span>`;
            else if (simulator.policy === 'CLOCK') metaHtml = `<span class="policy-badge">Ref: ${block.referenceBit ? 1 : 0}</span>`;
            else if (simulator.policy === 'OPTIMAL') metaHtml = `<span class="policy-badge">OPT</span>`;
            else if (simulator.policy === 'RL') {
                const percent = (block.qValue * 100).toFixed(0);
                metaHtml = `
                    <div class="utility-bar"><div class="utility-fill" style="width: ${percent}%"></div></div>
                    <span class="policy-badge q-badge">Q: ${block.qValue.toFixed(2)}</span>
                `;
            }
        }

        el.innerHTML = `
            <span class="block-index">${i}</span>
            ${metaHtml}
            <span class="block-data">${block.data === null ? 'Empty' : block.data}</span>
        `;
    });
}

// Benchmark Function
function runBenchmark() {
    const size = parseInt(elSize.value);
    const workload = workloads.random();
    const results = [];
    
    const policies = ['FIFO', 'LRU', 'LFU', 'CLOCK', 'OPTIMAL', 'RL'];
    
    policies.forEach(policy => {
        const testSim = new Simulator();
        testSim.setCacheSize(size);
        testSim.setPolicy(policy);
        
        if (policy === 'OPTIMAL') {
            testSim.setFutureAccesses([...workload]);
        }
        
        workload.forEach(addr => testSim.access(addr));
        
        const hitRate = (testSim.stats.hits / testSim.stats.total * 100).toFixed(2);
        results.push({
            policy: policy,
            hits: testSim.stats.hits,
            misses: testSim.stats.misses,
            hitRate: parseFloat(hitRate)
        });
    });
    
    // Sort by hit rate
    results.sort((a, b) => b.hitRate - a.hitRate);
    
    // Display results
    showBenchmarkResults(results);
}

function showBenchmarkResults(results) {
    const modal = document.getElementById('benchmark-modal');
    const resultsDiv = document.getElementById('benchmark-results');
    
    let html = `
        <table class="benchmark-table">
            <thead>
                <tr>
                    <th>Rank</th>
                    <th>Policy</th>
                    <th>Hits</th>
                    <th>Misses</th>
                    <th>Hit Rate</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    results.forEach((result, index) => {
        const winnerClass = index === 0 ? 'winner' : '';
        html += `
            <tr class="${winnerClass}">
                <td>#${index + 1}</td>
                <td>${result.policy}</td>
                <td>${result.hits}</td>
                <td>${result.misses}</td>
                <td>${result.hitRate}%</td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    html += `<p style="margin-top: 1rem; font-size: 0.9rem; color: var(--text-muted);">
        Tested on ${results[0].hits + results[0].misses} random accesses with cache size ${elSize.value}.
    </p>`;
    
    resultsDiv.innerHTML = html;
    modal.style.display = 'flex';
}

// Help Modal
function showHelp(topic) {
    const modal = document.getElementById('help-modal');
    document.getElementById('help-title').textContent = topic.charAt(0).toUpperCase() + topic.slice(1);
    document.getElementById('help-content').innerHTML = helpContent[topic] || '<p>No help available.</p>';
    modal.style.display = 'flex';
}

// Toast Notification
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    if (type === 'error') toast.style.borderLeftColor = 'var(--danger)';
    if (type === 'success') toast.style.borderLeftColor = 'var(--success)';
    if (type === 'warning') toast.style.borderLeftColor = 'var(--warning)';
    container.appendChild(toast);
    setTimeout(() => { 
        toast.style.opacity = '0'; 
        setTimeout(() => toast.remove(), 300); 
    }, 3000);
}

// Event Listeners
document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

elPolicy.addEventListener('change', () => {
    sim.setPolicy(elPolicy.value);
    updatePolicyInfo();
    sim.render();
});

elSize.addEventListener('change', (e) => {
    let val = parseInt(e.target.value);
    if(val < 1) val = 1; if(val > 16) val = 16;
    elSize.value = val;
    sim.setCacheSize(val);
    if (comparisonSim) comparisonSim.setCacheSize(val);
});

elBypassToggle.addEventListener('change', (e) => {
    sim.setBypass(e.target.checked);
});

document.getElementById('btn-reset').addEventListener('click', () => {
    sim.resetStats();
    if (comparisonSim) comparisonSim.resetStats();
    
    // Reset chart
    hitRateChart.data.labels = [];
    hitRateChart.data.datasets[0].data = [];
    hitRateChart.data.datasets[1].data = [];
    hitRateChart.update();
    
    // Reset explanation
    elExplanationPanel.innerHTML = '<p>Start simulating to see detailed explanations of each decision.</p>';
    
    showToast('Simulation Reset', 'info');
});

document.getElementById('btn-access').addEventListener('click', () => runAccess());
elInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') runAccess(); });
document.getElementById('btn-random').addEventListener('click', () => {
    const randomBlock = Math.floor(Math.random() * 20);
    elInput.value = randomBlock;
    runAccess(randomBlock);
});

// Workload buttons
document.getElementById('workload-seq').addEventListener('click', () => runWorkload('sequential'));
document.getElementById('workload-loop').addEventListener('click', () => runWorkload('loop'));
document.getElementById('workload-random').addEventListener('click', () => runWorkload('random'));
document.getElementById('workload-zipf').addEventListener('click', () => runWorkload('zipf'));
document.getElementById('workload-stack').addEventListener('click', () => runWorkload('stack'));

// Comparison mode
elComparisonToggle.addEventListener('change', toggleComparisonMode);
elComparisonPolicy.addEventListener('change', () => {
    if (comparisonSim) {
        comparisonSim.setPolicy(elComparisonPolicy.value);
        renderComparison();
    }
});

// Benchmark
document.getElementById('btn-benchmark').addEventListener('click', runBenchmark);

// Help icons
document.querySelectorAll('.help-icon').forEach(icon => {
    icon.addEventListener('click', () => showHelp(icon.dataset.help));
});

// Modal close buttons
document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.target.closest('.modal').style.display = 'none';
    });
});

// Close modals on outside click
window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.style.display = 'none';
    }
});

// Initialization
loadTheme();
initChart();
updatePolicyInfo();
sim.updateStatsUI();
sim.render();
