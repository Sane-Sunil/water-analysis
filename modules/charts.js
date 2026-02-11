// Global charts object to store chart instances
const charts = {};

export function initializeCharts() {
    // Trends chart
    const trendsCtx = document.getElementById('trends-chart').getContext('2d');

    // Destroy existing charts if they exist
    if (charts.trends) {
        charts.trends.destroy();
    }
    if (charts.status) {
        charts.status.destroy();
    }
    if (charts.ph) {
        charts.ph.destroy();
    }
    if (charts.tds) {
        charts.tds.destroy();
    }
    if (charts.turbidity) {
        charts.turbidity.destroy();
    }

    charts.trends = new Chart(trendsCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'pH',
                    data: [],
                    borderColor: '#FF6384',
                    backgroundColor: 'rgba(255, 99, 132, 0.1)',
                    tension: 0.4
                },
                {
                    label: 'TDS',
                    data: [],
                    borderColor: '#36A2EB',
                    backgroundColor: 'rgba(54, 162, 235, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y1'
                },
                {
                    label: 'Turbidity',
                    data: [],
                    borderColor: '#FFCE56',
                    backgroundColor: 'rgba(255, 206, 86, 0.1)',
                    tension: 0.4,
                    yAxisID: 'y2'
                }
            ]
        },
        options: {
            responsive: true,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            stacked: false,
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: {
                        drawOnChartArea: false,
                    },
                },
                y2: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: {
                        drawOnChartArea: false,
                    },
                }
            }
        }
    });

    // Status Chart
    const statusCtx = document.getElementById('status-chart').getContext('2d');
    charts.status = new Chart(statusCtx, {
        type: 'doughnut',
        data: {
            labels: ['Healthy', 'Warning', 'Critical'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: ['#28a745', '#ffc107', '#dc3545']
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });

    // Initialize Analytics Charts if Analytics view is active
    if (document.getElementById('analytics-view').style.display !== 'none') {
        initializeAnalyticsCharts();
    }
}

export function initializeAnalyticsCharts() {
    // pH Chart
    const phCtx = document.getElementById('ph-chart');
    if (phCtx) {
        charts.ph = new Chart(phCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'pH Levels',
                    data: [],
                    borderColor: '#FF6384',
                    backgroundColor: 'rgba(255, 99, 132, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }

    // TDS Chart
    const tdsCtx = document.getElementById('tds-chart');
    if (tdsCtx) {
        charts.tds = new Chart(tdsCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'TDS Levels (ppm)',
                    data: [],
                    borderColor: '#36A2EB',
                    backgroundColor: 'rgba(54, 162, 235, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }

    // Turbidity Chart
    const turbidityCtx = document.getElementById('turbidity-chart');
    if (turbidityCtx) {
        charts.turbidity = new Chart(turbidityCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Turbidity (NTU)',
                    data: [],
                    borderColor: '#FFCE56',
                    backgroundColor: 'rgba(255, 206, 86, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }
}

export async function loadChartData() {
    try {
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success && overviewResult.overview.deviceSummaries.length > 0) {
            const firstDevice = overviewResult.overview.deviceSummaries[0];
            const chartResult = await dataVizModule.getDeviceChartData(firstDevice.deviceId, '24h');

            if (chartResult.success) {
                updateTrendsChart(chartResult.data);
            }

            updateStatusChart(overviewResult.overview);
        }
    } catch (error) {
        console.error('Failed to load chart data:', error);
    }
}

export function updateTrendsChart(chartData) {
    if (charts.trends) {
        charts.trends.data.labels = chartData.labels;
        charts.trends.data.datasets[0].data = chartData.datasets[0].data;
        charts.trends.data.datasets[1].data = chartData.datasets[1].data;
        charts.trends.data.datasets[2].data = chartData.datasets[2].data;
        charts.trends.update();
    }
}

export function updateStatusChart(overview) {
    if (charts.status) {
        charts.status.data.datasets[0].data = [
            overview.healthyDevices,
            overview.activeDevices - overview.healthyDevices - overview.criticalDevices,
            overview.criticalDevices,
            overview.totalDevices - overview.activeDevices
        ];
        charts.status.update();
    }
}

export async function loadAnalyticsData() {
    try {
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success && overviewResult.overview.deviceSummaries.length > 0) {
            const firstDevice = overviewResult.overview.deviceSummaries[0];
            const chartResult = await dataVizModule.getDeviceChartData(firstDevice.deviceId, '7d');

            if (chartResult.success) {
                updateAnalyticsCharts(chartResult.data);
            }
        }
    } catch (error) {
        console.error('Failed to load analytics data:', error);
    }
}

export function updateAnalyticsCharts(chartData) {
    if (charts.ph) {
        charts.ph.data.labels = chartData.labels;
        charts.ph.data.datasets[0].data = chartData.datasets[0].data;
        charts.ph.update();
    }

    if (charts.tds) {
        charts.tds.data.labels = chartData.labels;
        charts.tds.data.datasets[0].data = chartData.datasets[1].data;
        charts.tds.update();
    }

    if (charts.turbidity) {
        charts.turbidity.data.labels = chartData.labels;
        charts.turbidity.data.datasets[0].data = chartData.datasets[2].data;
        charts.turbidity.update();
    }
}

window.initializeCharts = initializeCharts;
window.initializeAnalyticsCharts = initializeAnalyticsCharts;
window.loadChartData = loadChartData;
window.updateTrendsChart = updateTrendsChart;
window.updateStatusChart = updateStatusChart;
window.loadAnalyticsData = loadAnalyticsData;
window.updateAnalyticsCharts = updateAnalyticsCharts;
