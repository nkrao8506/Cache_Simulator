# ML-Enhanced Cache Simulator

A web-based cache simulator demonstrating various cache replacement policies, featuring a machine learning-enhanced Reinforcement Learning (RL) policy with intelligent bypass capabilities.

![Cache Simulator](https://img.shields.io/badge/Cache-Simulator-blue)
![ML](https://img.shields.io/badge/ML-Reinforcement%20Learning-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

## Features

- **Six Cache Replacement Policies**: FIFO, LRU, LFU, CLOCK, OPTIMAL, and ML-enhanced RL
- **Machine Learning Component**: Q-learning based policy that adapts to workload patterns
- **Intelligent Bypass**: RL policy can skip caching low-utility blocks to optimize cache efficiency
- **Real-time Visualization**: Live hit rate charts and cache state display
- **Comparison Mode**: Side-by-side comparison of any two policies
- **Benchmarking**: Systematic comparison of all policies on identical workloads
- **Educational Design**: Detailed explanations for each cache decision and algorithm complexity
- **Dark/Light Mode**: Theme support with localStorage persistence

## Quick Start

### Option 1: Open Directly in Browser
Simply open `index.html` in any modern web browser. No build step or server required.

```bash
# On macOS
open index.html

# On Linux
xdg-open index.html

# On Windows
start index.html
```

### Option 2: Use a Local Server (Recommended for Development)
```bash
# Using Python 3
python -m http.server 8000

# Using Node.js
npx serve .

# Then open http://localhost:8000
```

## Usage

### Selecting a Policy
1. Choose a replacement policy from the dropdown menu:
   - **FIFO**: First-In-First-Out
   - **LRU**: Least Recently Used
   - **LFU**: Least Frequently Used
   - **CLOCK**: Second Chance approximation
   - **OPTIMAL**: Belady's algorithm (requires future knowledge)
   - **RL**: ML-enhanced Q-Learning with adaptive bypass

### Running Workloads
1. Click a preset workload button (Sequential, Loop, Random, Zipf, Stack)
2. Or manually enter block addresses and click "Access"
3. Watch the cache state update in real-time

### Comparing Policies
1. Enable "Comparison Mode" in the top right
2. Select a second policy to compare
3. Both simulators run simultaneously on identical access sequences

### Running Benchmarks
1. Click "Run Benchmark" to test all policies
2. Results display ranked by hit rate percentage

## Project Structure

```
cache_simulator/
├── index.html              # Main HTML structure
├── style.css               # Styling
├── script.js               # Legacy script (unused)
├── js/                     # Main JavaScript modules
│   ├── app.js             # Main application controller
│   ├── Simulator.js       # Core cache simulation engine
│   ├── CacheBlock.js      # Cache block representation
│   ├── UIController.js    # DOM manipulation and UI updates
│   ├── ChartController.js # Hit rate visualization (Chart.js)
│   ├── ThemeManager.js    # Dark/light mode handling
│   ├── Benchmark.js       # Policy comparison benchmarking
│   ├── ModalManager.js    # Help and benchmark modals
│   └── config.js          # Configuration and workload generators
└── install.sh             # OpenAgents installer (not for this project)
```

## Core Components

### Simulator.js
Core cache simulation engine implementing all replacement policies:
- **FIFO**: Evicts the oldest block (first inserted)
- **LRU**: Evicts the least recently accessed block
- **LFU**: Evicts the least frequently used block
- **CLOCK**: Circular scan with reference bits (Second Chance)
- **OPTIMAL**: Perfect algorithm using future knowledge (academic benchmark)
- **RL**: Q-learning with intelligent bypass

### CacheBlock.js
Represents a single cache block with metadata for each policy:
- `data`: Cached memory address
- `insertTime`: FIFO tracking
- `lastAccess`: LRU tracking
- `freq`: LFU tracking
- `qValue`: RL utility score
- `referenceBit`: CLOCK policy bit
- `arrivalTime`: General timestamp

### ChartController.js
Real-time hit rate visualization using Chart.js:
- Rolling window of last 50 data points
- Dark/light theme support
- Comparison mode with dual datasets

## Machine Learning Component (RL Policy)

The RL policy implements Q-learning with the following mechanics:

### Q-Value System
Each memory address has a Q-value (utility score) that represents its cache value:
- **Cache Hit**: Q-value increases (positive reward)
- **Cache Miss**: Q-value decreases (negative reward)
- **Time Decay**: All Q-values decay over time (forgetting old accesses)

### Intelligent Bypass
When enabled, the RL policy:
1. Compares incoming block's Q-value with minimum Q-value in cache
2. If incoming value is significantly lower, bypasses cache entirely
3. Saves cache space for higher-value data
4. Still updates Q-value slightly for bypassed blocks (learning)

### Parameters
- **Learning Rate**: 0.2 (how quickly Q-values adapt)
- **Discount Factor**: 0.99 (time decay rate)
- **Bypass Threshold**: Dynamic based on cache contents

### Why Q-Learning for Caching?
- **Adaptivity**: Learns access patterns over time
- **Efficiency**: Intelligent bypass saves cache space
- **No Future Knowledge**: Unlike OPTIMAL, RL works in real-time

## Configuration (config.js)

### Workload Generators
- **Sequential**: Addresses 0,1,2,3... in order
- **Loop**: Repeating patterns (0,1,2,3,0,1,2,3...)
- **Random**: Uniform random distribution
- **Zipf**: 80/20 distribution (some addresses accessed frequently)
- **Stack**: Push/pop pattern simulation

### Policy Information
Each policy includes:
- Algorithm description
- Time complexity (O(1), O(n), etc.)
- Space complexity
- Pros and cons
- Educational notes

## Technical Implementation

### Architecture
- **Event-Driven**: DOM events trigger simulator methods
- **Modular Design**: Loose coupling through callback interfaces
- **No Build Step**: Pure ES6 modules with CDN dependencies

### Performance Considerations
- Chart data rolling window (50 points max)
- Efficient cache lookup using `Array.find()`
- Minimal DOM updates (changed elements only)
- CDN-loaded Chart.js for visualization

### Dependencies
- **Chart.js**: Hit rate visualization (via CDN)
- **No other external dependencies**

## Extending the Simulator

### Adding a New Policy
1. Add the policy to `config.js` POLICY_INFO object
2. Implement `getVictimIndex()` logic in `Simulator.js`
3. Add any required metadata tracking in `CacheBlock.js`
4. UI automatically adapts via POLICY_INFO

### Adding a New Workload
Add a generator function to `config.js` WORKLOADS object:
```javascript
WORKLOADS.myPattern = {
    name: 'My Pattern',
    generator: (size) => { /* return array of addresses */ }
};
```

## Browser Compatibility

Works in all modern browsers supporting ES6 modules:
- Chrome 61+
- Firefox 60+
- Safari 11+
- Edge 16+

## License

MIT License - See LICENSE file for details

## Acknowledgments

This simulator was created as an educational tool for understanding:
- Cache replacement policies
- Reinforcement learning concepts
- Q-learning applications
- System-level performance optimization

## Rust RL Cache Core (offline/oracle experimentation)

This repository now also includes a small Rust crate for RL-based cache replacement experiments:

- `src/cache.rs`: cache block/set/cache structures and cache access flow
- `src/agent.rs`: Q-table RL agent with epsilon-greedy action selection and bypass action
- `src/belady.rs`: offline Belady oracle preprocessing with backward next-use-distance annotation

Run the Rust tests with:

```bash
cargo test
```
