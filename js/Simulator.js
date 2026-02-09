import CacheBlock from './CacheBlock.js';

/**
 * Simulator - Core cache simulation engine
 * Supports FIFO, LRU, LFU, Clock, Optimal, and RL policies
 */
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
        
        // ML/Q-Learning parameters
        this.qTable = {};
        this.bypassEnabled = true;
        this.learningRate = 0.2;
        this.discountFactor = 0.99;
        
        // Optimal policy needs future knowledge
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
            this.applyDecay();
        }

        // Check for HIT
        const block = this.blocks.find(b => b.data === address);
        
        if (block) {
            this.handleHit(block);
            return this.createResult('HIT', block, address);
        }

        // Handle MISS
        this.stats.misses++;

        // ML Bypass Logic
        if (this.policy === 'RL' && this.bypassEnabled) {
            const bypassResult = this.checkBypass(address);
            if (bypassResult) return bypassResult;
        }

        // Insert (Free Slot)
        const emptyBlock = this.blocks.find(b => b.data === null && b.index < this.size);
        if (emptyBlock) {
            this.handleInsert(emptyBlock, address);
            return this.createResult('MISS (Load)', emptyBlock, address);
        }

        // Evict (Cache Full)
        const victimIndex = this.getVictimIndex();
        const evictedData = this.blocks[victimIndex].data;
        this.handleEviction(this.blocks[victimIndex], address);
        return this.createResult('MISS (Replace)', this.blocks[victimIndex], address, evictedData);
    }

    applyDecay() {
        for (let i = 0; i < this.size; i++) {
            if (this.blocks[i].data !== null) {
                this.blocks[i].qValue *= this.discountFactor;
                this.qTable[this.blocks[i].data] = this.blocks[i].qValue;
            }
        }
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
        return blocks.reduce((min, b) => 
            b.insertTime < blocks[min].insertTime ? blocks.indexOf(b) : min, 0);
    }

    getLRUVictim(blocks) {
        return blocks.reduce((min, b) => 
            b.lastAccess < blocks[min].lastAccess ? blocks.indexOf(b) : min, 0);
    }

    getLFUVictim(blocks) {
        let minFreq = Math.min(...blocks.map(b => b.freq));
        let candidates = blocks.filter(b => b.freq === minFreq);
        
        if (candidates.length > 1) {
            return candidates.reduce((min, b) => 
                b.lastAccess < candidates[min].lastAccess ? candidates.indexOf(b) : min, 0);
        }
        return blocks.indexOf(candidates[0]);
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
        return blocks.reduce((min, b) => 
            b.qValue < blocks[min].qValue ? blocks.indexOf(b) : min, 0);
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

    getExplanation(type, block, evictedData = null, incomingQ = null, minCacheQ = null) {
        switch(type) {
            case 'HIT':
                return {
                    title: 'Cache Hit!',
                    description: `Block ${block.data} was found in cache at index ${block.index}.`,
                    details: this.getHitDetails(block)
                };
            case 'BYPASS':
                return {
                    title: 'Intelligent Bypass',
                    description: `Block bypassed - low utility score (${incomingQ.toFixed(3)}) vs cache min (${minCacheQ.toFixed(3)}).`,
                    details: 'ML model predicts this block has low value. Saving cache space for higher-value data.'
                };
            case 'MISS (Load)':
                return {
                    title: 'Cache Miss - Free Slot',
                    description: `Block loaded into empty slot ${block.index}.`,
                    details: 'No eviction needed. Cache was not full.'
                };
            case 'MISS (Replace)':
                return {
                    title: 'Cache Miss - Eviction',
                    description: `Evicted block ${evictedData} from index ${block.index} to make room.`,
                    details: this.getEvictionReason(block)
                };
            default:
                return { title: 'Unknown', description: '', details: '' };
        }
    }

    getHitDetails(block) {
        switch(this.policy) {
            case 'LRU': return `Last access time updated to ${block.lastAccess}.`;
            case 'LFU': return `Frequency incremented to ${block.freq}.`;
            case 'CLOCK': return `Reference bit set to true.`;
            case 'RL': return `Q-value increased to ${block.qValue.toFixed(3)} (learning from hit).`;
            default: return 'No metadata update needed for FIFO.';
        }
    }

    getEvictionReason(block) {
        switch(this.policy) {
            case 'FIFO': return `FIFO: Block ${block.data} was the oldest (inserted at step ${block.insertTime}).`;
            case 'LRU': return `LRU: Block ${block.data} was least recently used (last access: step ${block.lastAccess}).`;
            case 'LFU': return `LFU: Block ${block.data} had lowest frequency (${block.freq}).`;
            case 'CLOCK': return `Clock: Block ${block.data} had reference bit = false.`;
            case 'OPTIMAL': return `Optimal: Block ${block.data} won't be needed for the longest time.`;
            case 'RL': return `RL: Block ${block.data} had lowest Q-value (${block.qValue.toFixed(3)}).`;
            default: return '';
        }
    }

    // Override in controller
    updateStatsUI() {}
    render() {}
}

export default Simulator;
