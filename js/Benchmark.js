/**
 * Benchmark - Runs performance comparisons across all policies
 */
import Simulator from './Simulator.js';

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
        
        // Sort by hit rate
        this.results.sort((a, b) => b.hitRate - a.hitRate);
        
        return this.results;
    }

    displayResults() {
        const modal = document.getElementById('benchmark-modal');
        const resultsDiv = document.getElementById('benchmark-results');
        const cacheSize = document.getElementById('cache-size').value;
        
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
        
        this.results.forEach((result, index) => {
            const winnerClass = index === 0 ? 'winner' : '';
            html += `
                <tr class="${winnerClass}">
                    <td>#${index + 1}</td>
                    <td>${result.policy}</td>
                    <td>${result.hits}</td>
                    <td>${result.misses}</td>
                    <td>${result.hitRate.toFixed(2)}%</td>
                </tr>
            `;
        });
        
        html += '</tbody></table>';
        html += `
            <p style="margin-top: 1rem; font-size: 0.9rem; color: var(--text-muted);">
                Tested on ${this.results[0].hits + this.results[0].misses} accesses with cache size ${cacheSize}.
            </p>
        `;
        
        resultsDiv.innerHTML = html;
        modal.style.display = 'flex';
    }
}

export default Benchmark;
