// ==========================================
// 1. DATA MODELS
// ==========================================

/**
 * Represents a single block of memory inside the cache.
 */
class CacheBlock {
    constructor(index) {
        this.index = index;
        this.data = null; // The memory address stored here
        
        // --- Traditional Policies Metadata ---
        this.insertTime = 0;   // FIFO: Order of insertion
        this.lastAccess = 0;   // LRU: Timestamp of last access
        this.freq = 0;         // LFU: Access count
        
        // --- ML / RL Policy Metadata ---
        this.qValue = 0.0;     // Learned Utility (0.0 to 1.0)
    }

    reset() {
        this.data = null;
        this.insertTime = 0;
        this.lastAccess = 0;
        this.freq = 0;
        this.qValue = 0.0;
    }
}

// ==========================================
// 2. SIMULATOR ENGINE
// ==========================================

class Simulator {
    constructor() {
        this.size = 4;
        this.policy = 'FIFO';
        this.blocks = [];
        this.stats = { hits: 0, misses: 0, bypass: 0, total: 0 };
        
        // Counters
        this.accessCounter = 0;
        this.insertCounter = 0;
        
        // ML Specifics (Q-Learning)
        this.qTable = {}; // Global memory: { address: utilityScore }
        this.bypassEnabled = true;
        this.learningRate = 0.2; // Alpha
        this.discountFactor = 0.99; // Gamma (Time decay)
        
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
        render();
    }

    setPolicy(policy) {
        this.policy = policy;
        this.resetStats();
    }

    setBypass(val) {
        this.bypassEnabled = val;
    }

    resetStats() {
        this.stats = { hits: 0, misses: 0, bypass: 0, total: 0 };
        this.accessCounter = 0;
        this.insertCounter = 0;
        this.qTable = {}; // Clear learned memory
        this.blocks.forEach(b => b.reset());
        updateStatsUI();
        updateLog("Simulation reset.", "neutral");
        render();
    }

    /**
     * Main logic for accessing a memory address.
     */
    access(address) {
        this.accessCounter++;
        this.stats.total++;

        // --- ML Decay Step ---
        // If using RL, slightly decay Q-values of all blocks in cache to prioritize recency
        if (this.policy === 'RL') {
            for(let i = 0; i < this.size; i++) {
                if(this.blocks[i].data !== null) {
                    this.blocks[i].qValue *= this.discountFactor;
                    this.qTable[this.blocks[i].data] = this.blocks[i].qValue;
                }
            }
        }

        // 1. Check for HIT
        const block = this.blocks.find(b => b.data === address);
        
        if (block) {
            this.handleHit(block);
            return { status: 'HIT', blockIndex: block.index, data: address };
        }

        // 2. Handle MISS
        this.stats.misses++;

        // --- ML Bypass Logic (Research Paper 1) ---
        // If incoming block has low utility compared to what is in cache, skip caching it.
        if (this.policy === 'RL' && this.bypassEnabled) {
            const incomingQ = this.qTable[address] || 0.0;
            
            const currentBlocks = this.blocks.slice(0, this.size).filter(b => b.data !== null);
            
            if (currentBlocks.length > 0) {
                const minCacheQ = Math.min(...currentBlocks.map(b => b.qValue));
                
                // If incoming value is significantly lower than the worst item in cache, bypass.
                if (incomingQ < minCacheQ && minCacheQ > 0.05) {
                    this.stats.bypass++;
                    // Slight reward for bypassed item so we might cache it if it comes back immediately
                    this.qTable[address] = (this.qTable[address] || 0) + 0.01;
                    return { status: 'BYPASS', data: address };
                }
            }
        }

        // 3. Insert (Free Slot)
        const emptyBlock = this.blocks.find(b => b.data === null && b.index < this.size);
        if (emptyBlock) {
            this.handleInsert(emptyBlock, address);
            return { status: 'MISS (Load)', blockIndex: emptyBlock.index, data: address };
        }

        // 4. Evict (Cache Full)
        const victimIndex = this.getVictimIndex();
        this.handleEviction(this.blocks[victimIndex], address);
        return { status: 'MISS (Replace)', blockIndex: victimIndex, evictedData: this.blocks[victimIndex].data, newData: address };
    }

    handleHit(block) {
        this.stats.hits++;
        block.lastAccess = this.accessCounter;
        block.freq++;
        
        if (this.policy === 'RL') {
            // Reward: Move Q-value towards 1.0
            // Q(s,a) = Q(s,a) + alpha * (Reward - Q(s,a))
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

        if (this.policy === 'RL') {
            // Initialize with prior knowledge if exists, else 0
            block.qValue = this.qTable[address] || 0.0;
        }
    }

    handleEviction(block, newAddress) {
        block.data = newAddress;
        block.lastAccess = this.accessCounter;
        block.freq = 1;
        block.insertTime = this.insertCounter++;
        
        if (this.policy === 'RL') {
            block.qValue = this.qTable[newAddress] || 0.0;
        }
    }

    getVictimIndex() {
        const validBlocks = this.blocks.slice(0, this.size);

        if (this.policy === 'FIFO') {
            let minTime = Infinity;
            let victimIndex = -1;
            validBlocks.forEach(b => {
                if (b.insertTime < minTime) { minTime = b.insertTime; victimIndex = b.index; }
            });
            return victimIndex;
        } 
        else if (this.policy === 'LRU') {
            let minTime = Infinity;
            let victimIndex = -1;
            validBlocks.forEach(b => {
                if (b.lastAccess < minTime) { minTime = b.lastAccess; victimIndex = b.index; }
            });
            return victimIndex;
        } 
        else if (this.policy === 'LFU') {
            let minFreq = Infinity;
            let candidates = [];
            validBlocks.forEach(b => {
                if (b.freq < minFreq) { minFreq = b.freq; candidates = [b.index]; }
                else if (b.freq === minFreq) { candidates.push(b.index); }
            });
            // Tie-break LRU
            if (candidates.length > 1) {
                let minTime = Infinity;
                let victimIndex = -1;
                candidates.forEach(idx => {
                    if (this.blocks[idx].lastAccess < minTime) { minTime = this.blocks[idx].lastAccess; victimIndex = idx; }
                });
                return victimIndex;
            }
            return candidates[0];
        }
        else if (this.policy === 'RL') {
            // Evict the block with the lowest Q-Value (Learned Utility)
            let minQ = Infinity;
            let victimIndex = -1;
            validBlocks.forEach(b => {
                if (b.qValue < minQ) { minQ = b.qValue; victimIndex = b.index; }
            });
            return victimIndex;
        }
        return 0;
    }
}

// ==========================================
// 3. UI CONTROLLER
// ==========================================

// Initialize Simulator
const sim = new Simulator();

// DOM Elements
const elPolicy = document.getElementById('policy-select');
const elSize = document.getElementById('cache-size');
const elInput = document.getElementById('block-input');
const elCacheGrid = document.getElementById('cache-container');
const elLog = document.getElementById('log-console');
const elBypassContainer = document.getElementById('ml-controls');
const elBypassToggle = document.getElementById('bypass-toggle');
const elStatBypassContainer = document.getElementById('stat-bypass-container');
const elStatBypass = document.getElementById('stat-bypass');

// Policy Descriptions
const policyDescriptions = {
    'FIFO': 'Replaces the oldest block first. Simple, fast, but ignores recent popularity.',
    'LRU': 'Replaces the block not used for the longest time. Assumes history repeats.',
    'LFU': 'Replaces the block with the fewest hits. Good for stable workloads.',
    'RL': '<strong>Q-Learning (ML):</strong> Assigns a "Utility Score" to every address. Hits increase score; time decays it. Evicts lowest score. Uses global history to make intelligent decisions.'
};

// Helper to update Policy Description UI
function updatePolicyDesc() {
    const p = elPolicy.value;
    const infoDiv = document.getElementById('policy-desc');
    infoDiv.innerHTML = policyDescriptions[p];
    
    // Show/Hide ML Controls
    if (p === 'RL') {
        elBypassContainer.style.display = 'flex';
        elStatBypassContainer.style.display = 'block';
        infoDiv.classList.add('ml-info');
    } else {
        elBypassContainer.style.display = 'none';
        elStatBypassContainer.style.display = 'none';
        infoDiv.classList.remove('ml-info');
    }
    render(); // Re-render to change colors
}

// Event Listeners for Configuration
elPolicy.addEventListener('change', updatePolicyDesc);
updatePolicyDesc(); // Init

elSize.addEventListener('change', (e) => {
    let val = parseInt(e.target.value);
    if(val < 1) val = 1; if(val > 16) val = 16;
    elSize.value = val;
    sim.setCacheSize(val);
});

elBypassToggle.addEventListener('change', (e) => {
    sim.setBypass(e.target.checked);
});

document.getElementById('btn-reset').addEventListener('click', () => {
    sim.resetStats();
    showToast('Simulation Reset', 'info');
});

// Access Logic
const runAccess = () => {
    const val = parseInt(elInput.value);
    if (isNaN(val)) { showToast("Enter valid integer", "error"); return; }
    const result = sim.access(val);
    processResult(result);
    render();
    updateStatsUI();
};

document.getElementById('btn-access').addEventListener('click', runAccess);
elInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') runAccess(); });
document.getElementById('btn-random').addEventListener('click', () => {
    const randomBlock = Math.floor(Math.random() * 20);
    elInput.value = randomBlock;
    runAccess();
});

// UI Feedback Functions
function processResult(res) {
    let msg = `Block ${res.data}`;
    let cssClass = '';

    if (res.status === 'HIT') {
        msg += ` -> HIT [${res.blockIndex}]`;
        cssClass = 'log-hit';
        showToast("Cache Hit!", "success");
        highlightBlock(res.blockIndex, 'hit');
    } else if (res.status === 'BYPASS') {
        msg += ` -> BYPASSED (Low Utility)`;
        cssClass = 'log-bypass';
        showToast("Prediction: Low Value, Bypassed", "warning");
    } else if (res.status.includes('Load')) {
        msg += ` -> MISS (Load [${res.blockIndex}])`;
        cssClass = 'log-miss';
        showToast("Cache Miss (Free Slot)", "warning");
        highlightBlock(res.blockIndex, 'miss');
    } else {
        msg += ` -> MISS (Evicted ${res.evictedData})`;
        cssClass = 'log-miss';
        showToast("Cache Miss (Eviction)", "warning");
        highlightBlock(res.blockIndex, 'miss');
    }
    updateLog(msg, cssClass);
}

function highlightBlock(index, type) {
    const el = document.getElementById(`block-${index}`);
    if (!el) return;
    el.classList.remove('anim-hit', 'anim-miss');
    void el.offsetWidth; // Trigger reflow to restart animation
    if (type === 'hit') el.classList.add('anim-hit');
    if (type === 'miss') el.classList.add('anim-miss');
}

function updateStatsUI() {
    document.getElementById('stat-hits').textContent = sim.stats.hits;
    document.getElementById('stat-misses').textContent = sim.stats.misses;
    document.getElementById('stat-bypass').textContent = sim.stats.bypass;
    document.getElementById('stat-total').textContent = sim.stats.total;
    const rate = sim.stats.total === 0 ? 0 : ((sim.stats.hits / sim.stats.total) * 100).toFixed(1);
    document.getElementById('stat-rate').textContent = `${rate}%`;
}

function updateLog(msg, type) {
    const step = document.createElement('div');
    step.className = 'log-entry';
    step.innerHTML = `<span class="log-step">#${sim.stats.total}</span><span class="log-msg ${type}">${msg}</span>`;
    elLog.prepend(step);
}

function render() {
    elCacheGrid.innerHTML = '';
    
    sim.blocks.forEach((block, i) => {
        if (i >= sim.size) return;

        const el = document.createElement('div');
        el.id = `block-${i}`;
        
        let cssClass = `cache-block ${block.data === null ? 'empty' : 'occupied'}`;
        if (sim.policy === 'RL') cssClass += ' ml-mode';
        el.className = cssClass;

        let metaHtml = '';
        if (block.data !== null) {
            if (sim.policy === 'FIFO') metaHtml = `<span class="policy-badge">In: ${block.insertTime}</span>`;
            else if (sim.policy === 'LRU') metaHtml = `<span class="policy-badge">Time: ${block.lastAccess}</span>`;
            else if (sim.policy === 'LFU') metaHtml = `<span class="policy-badge">Freq: ${block.freq}</span>`;
            else if (sim.policy === 'RL') {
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
        elCacheGrid.appendChild(el);
    });
}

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

// Initial Render
render();