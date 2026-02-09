/**
 * ChartController - Manages the hit rate visualization using Chart.js
 */
class ChartController {
    constructor() {
        this.chart = null;
        this.data = {
            labels: [],
            primary: [],
            comparison: []
        };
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
                    y: {
                        beginAtZero: true,
                        max: 100,
                        title: { display: true, text: 'Hit Rate (%)' }
                    },
                    x: {
                        title: { display: true, text: 'Access Number' }
                    }
                }
            }
        });
    }

    update(primaryStats, comparisonStats = null) {
        const primaryRate = primaryStats.total === 0 ? 0 : 
            ((primaryStats.hits / primaryStats.total) * 100);
        
        this.chart.data.labels.push(primaryStats.total);
        this.chart.data.datasets[0].data.push(primaryRate);
        
        if (comparisonStats) {
            const compRate = comparisonStats.total === 0 ? 0 : 
                ((comparisonStats.hits / comparisonStats.total) * 100);
            this.chart.data.datasets[1].data.push(compRate);
        }
        
        // Keep only last 50 points for performance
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

export default ChartController;
