/**
 * CacheBlock - Represents a single cache block with metadata for various policies
 */
class CacheBlock {
    constructor(index) {
        this.index = index;
        this.data = null;           // Stored memory address
        this.insertTime = 0;        // FIFO: Order of insertion
        this.lastAccess = 0;        // LRU: Timestamp of last access
        this.freq = 0;              // LFU: Access count
        this.qValue = 0.0;          // RL: Learned utility score
        this.referenceBit = false;  // Clock: Second chance bit
        this.arrivalTime = 0;       // General arrival timestamp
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

export default CacheBlock;
