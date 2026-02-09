/**
 * Configuration and constants for the Cache Simulator
 */

// Policy information with descriptions and complexity analysis
export const POLICY_INFO = {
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

// Help content for tooltips
export const HELP_CONTENT = {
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

// Workload generators
export const WORKLOADS = {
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
