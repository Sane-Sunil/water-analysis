// Global charts object to store chart instances
const charts = {};
const analyticsHistory = {
    labels: [],
    phData: [],
    tdsData: [],
    turbidityData: []
};
let availableDevices = [];
let selectedDeviceId = null;
const MAX_HISTORY_POINTS = 20;

// Export charts to window for access from other modules
window.charts = charts;
window.analyticsHistory = analyticsHistory;
window.availableDevices = availableDevices;
window.selectedDeviceId = selectedDeviceId;

function initializeCharts() {
    // Destroy existing charts if they exist
    if (charts.trends) {
        charts.trends.destroy();
        charts.trends = null;
    }
    if (charts.status) {
        charts.status.destroy();
        charts.status = null;
    }
    if (charts.ph) {
        charts.ph.destroy();
        charts.ph = null;
    }
    if (charts.tds) {
        charts.tds.destroy();
        charts.tds = null;
    }
    if (charts.turbidity) {
        charts.turbidity.destroy();
        charts.turbidity = null;
    }

    // Trends chart
    const trendsCtx = document.getElementById('trends-chart');
    if (trendsCtx) {
        charts.trends = new Chart(trendsCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'pH',
                        data: [],
                        borderColor: '#FF6384',
                        backgroundColor: 'rgba(255, 99, 132, 0.1)',
                        tension: 0.4,
                        fill: true
                    },
                    {
                        label: 'TDS',
                        data: [],
                        borderColor: '#36A2EB',
                        backgroundColor: 'rgba(54, 162, 235, 0.1)',
                        tension: 0.4,
                        yAxisID: 'y1',
                        fill: true
                    },
                    {
                        label: 'Turbidity',
                        data: [],
                        borderColor: '#FFCE56',
                        backgroundColor: 'rgba(255, 206, 86, 0.1)',
                        tension: 0.4,
                        yAxisID: 'y2',
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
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
    }

    // Status Chart
    const statusCtx = document.getElementById('status-chart');
    if (statusCtx) {
        charts.status = new Chart(statusCtx.getContext('2d'), {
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
    }
}

function initializeAnalyticsCharts(forceRecreate = false) {
    // Destroy existing analytics charts if force recreate is requested
    if (forceRecreate) {
        if (charts.ph) {
            charts.ph.destroy();
            charts.ph = null;
        }
        if (charts.tds) {
            charts.tds.destroy();
            charts.tds = null;
        }
        if (charts.turbidity) {
            charts.turbidity.destroy();
            charts.turbidity = null;
        }
    }
    
    // pH Chart - Line chart for time series
    const phCtx = document.getElementById('ph-chart');
    if (phCtx && !charts.ph) {
        charts.ph = new Chart(phCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'pH Levels',
                    data: [],
                    borderColor: '#FF6384',
                    backgroundColor: 'rgba(255, 99, 132, 0.1)',
                    tension: 0.3,
                    fill: true,
                    pointRadius: 3,
                    pointHoverRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 0 },
                plugins: {
                    legend: { display: true, position: 'top' }
                },
                scales: {
                    x: { 
                        title: { display: true, text: 'Time' }
                    },
                    y: {
                        beginAtZero: false,
                        min: 0,
                        max: 14,
                        title: { display: true, text: 'pH' }
                    }
                }
            }
        });
    }

    // TDS Chart - Line chart for time series
    const tdsCtx = document.getElementById('tds-chart');
    if (tdsCtx && !charts.tds) {
        charts.tds = new Chart(tdsCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'TDS Levels (ppm)',
                    data: [],
                    borderColor: '#36A2EB',
                    backgroundColor: 'rgba(54, 162, 235, 0.1)',
                    tension: 0.3,
                    fill: true,
                    pointRadius: 3,
                    pointHoverRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 0 },
                plugins: {
                    legend: { display: true, position: 'top' }
                },
                scales: {
                    x: { 
                        title: { display: true, text: 'Time' }
                    },
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'TDS (ppm)' }
                    }
                }
            }
        });
    }

    // Turbidity Chart - Line chart for time series
    const turbidityCtx = document.getElementById('turbidity-chart');
    if (turbidityCtx && !charts.turbidity) {
        charts.turbidity = new Chart(turbidityCtx.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Turbidity (NTU)',
                    data: [],
                    borderColor: '#FFCE56',
                    backgroundColor: 'rgba(255, 206, 86, 0.1)',
                    tension: 0.3,
                    fill: true,
                    pointRadius: 3,
                    pointHoverRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 0 },
                plugins: {
                    legend: { display: true, position: 'top' }
                },
                scales: {
                    x: { 
                        title: { display: true, text: 'Time' }
                    },
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Turbidity (NTU)' }
                    }
                }
            }
        });
    }
}

async function loadChartData() {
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

function updateTrendsChart(chartData) {
    if (charts.trends) {
        charts.trends.data.labels = chartData.labels;
        charts.trends.data.datasets[0].data = chartData.datasets[0].data;
        charts.trends.data.datasets[1].data = chartData.datasets[1].data;
        charts.trends.data.datasets[2].data = chartData.datasets[2].data;
        charts.trends.update();
    }
}

function updateStatusChart(overview) {
    if (charts.status) {
        const warning = overview.activeDevices - overview.healthyDevices - overview.criticalDevices;
        charts.status.data.datasets[0].data = [
            overview.healthyDevices,
            warning > 0 ? warning : 0,
            overview.criticalDevices
        ];
        charts.status.update();
    }
}

async function loadAnalyticsData() {
    try {
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success && overviewResult.overview.deviceSummaries.length > 0) {
            const devices = overviewResult.overview.deviceSummaries;
            
            console.log('Devices found:', devices.map(d => ({ id: d.deviceId, name: d.name, currentData: d.currentData, isActive: d.isActive })));
            
            // Update available devices list (only if needed)
            window.availableDevices = devices;
            populateDeviceDropdown(devices);
            
            // Get current sensor readings and add to history
            const now = new Date();
            const timeLabel = now.toLocaleTimeString();
            
            let totalPh = 0, totalTds = 0, totalTurbidity = 0, count = 0;
            let deviceFound = false;
            
            // If no specific device selected, use first device
            const targetDevice = window.selectedDeviceId || (devices.length > 0 ? devices[0].deviceId : null);
            
            for (const device of devices) {
                // Filter by selected device
                if (targetDevice && device.deviceId !== targetDevice) {
                    console.log('Skipping device (not selected):', device.deviceId, 'selected:', targetDevice);
                    continue;
                }
                
                deviceFound = true;
                console.log('Using device data:', device.deviceId, 'currentData:', device.currentData, 'isActive:', device.isActive);
                
                // Show data for all devices (not just active ones)
                if (device.currentData) {
                    totalPh += device.currentData.ph || 0;
                    totalTds += device.currentData.tds || 0;
                    totalTurbidity += device.currentData.turbidity || 0;
                    count++;
                }
            }
            
            console.log('Selected device:', targetDevice, 'Devices found:', deviceFound, 'Count:', count);
            
            if (count > 0) {
                // Add new data point to history
                analyticsHistory.labels.push(timeLabel);
                analyticsHistory.phData.push(totalPh / count);
                analyticsHistory.tdsData.push(totalTds / count);
                analyticsHistory.turbidityData.push(totalTurbidity / count);
                
                // Keep only last N points
                if (analyticsHistory.labels.length > MAX_HISTORY_POINTS) {
                    analyticsHistory.labels.shift();
                    analyticsHistory.phData.shift();
                    analyticsHistory.tdsData.shift();
                    analyticsHistory.turbidityData.shift();
                }
            } else {
                console.log('No active device data found for selected device:', window.selectedDeviceId);
            }
            
            updateAnalyticsChartsWithHistory();
        } else {
            console.log('No devices found in overview');
        }
    } catch (error) {
        console.error('Failed to load analytics data:', error);
    }
}

function populateDeviceDropdown(devices) {
    const select = document.getElementById('analytics-device-select');
    if (!select) return;
    
    // Get current selection before rebuilding
    const currentSelection = select.value;
    console.log('Populating dropdown with', devices.length, 'devices, current selection:', currentSelection);
    
    // Build dropdown without "All Devices" option
    select.innerHTML = '';
    
    devices.forEach(device => {
        const option = document.createElement('option');
        option.value = device.deviceId;
        // Show nickname if available, otherwise device ID
        option.textContent = device.name || device.nickname || device.deviceId;
        select.appendChild(option);
    });
    
    // Set selection to first device or current valid selection
    if (currentSelection && currentSelection !== '' && devices.some(d => d.deviceId === currentSelection)) {
        select.value = currentSelection;
        window.selectedDeviceId = currentSelection;
    } else if (devices.length > 0) {
        select.value = devices[0].deviceId;
        window.selectedDeviceId = devices[0].deviceId;
    }
    
    console.log('Dropdown set to:', select.value);
}

function onDeviceSelectChange() {
    const select = document.getElementById('analytics-device-select');
    if (!select) return;
    
    const newValue = select.value;
    console.log('Device selection changed to:', newValue);
    
    window.selectedDeviceId = newValue;
    
    // Clear history when device changes for fresh data
    analyticsHistory.labels = [];
    analyticsHistory.phData = [];
    analyticsHistory.tdsData = [];
    analyticsHistory.turbidityData = [];
    
    console.log('Cleared history, reloading data for device:', newValue);
    
    // Load data for new device
    loadAnalyticsData();
}

function updateAnalyticsChartsWithHistory() {
    if (charts.ph) {
        charts.ph.data.labels = [...analyticsHistory.labels];
        charts.ph.data.datasets[0].data = [...analyticsHistory.phData];
        charts.ph.update('none'); // Update without animation for smooth flow
    }

    if (charts.tds) {
        charts.tds.data.labels = [...analyticsHistory.labels];
        charts.tds.data.datasets[0].data = [...analyticsHistory.tdsData];
        charts.tds.update('none');
    }

    if (charts.turbidity) {
        charts.turbidity.data.labels = [...analyticsHistory.labels];
        charts.turbidity.data.datasets[0].data = [...analyticsHistory.turbidityData];
        charts.turbidity.update('none');
    }
}

function generateFallbackAnalyticsData(device) {
    const labels = [];
    const phData = [];
    const tdsData = [];
    const turbidityData = [];
    
    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        labels.push(date.toLocaleDateString());
        phData.push(6.8 + Math.random() * 1.2);
        tdsData.push(300 + Math.random() * 300);
        turbidityData.push(1 + Math.random() * 3);
    }
    
    return {
        labels,
        datasets: [
            { label: 'pH Level', data: phData },
            { label: 'TDS (ppm)', data: tdsData },
            { label: 'Turbidity (NTU)', data: turbidityData }
        ]
    };
}

function updateAnalyticsCharts(chartData) {
    if (!chartData || !chartData.labels || chartData.labels.length === 0) {
        console.warn('No chart data available');
        return;
    }

    if (charts.ph && chartData.datasets[0]) {
        charts.ph.data.labels = chartData.labels;
        charts.ph.data.datasets[0].data = chartData.datasets[0].data;
        charts.ph.update();
    }

    if (charts.tds && chartData.datasets[1]) {
        charts.tds.data.labels = chartData.labels;
        charts.tds.data.datasets[0].data = chartData.datasets[1].data;
        charts.tds.update();
    }

    if (charts.turbidity && chartData.datasets[2]) {
        charts.turbidity.data.labels = chartData.labels;
        charts.turbidity.data.datasets[0].data = chartData.datasets[2].data;
        charts.turbidity.update();
    }
}

// Export to window for global access
window.initializeCharts = initializeCharts;
window.initializeAnalyticsCharts = initializeAnalyticsCharts;
window.loadChartData = loadChartData;
window.updateTrendsChart = updateTrendsChart;
window.updateStatusChart = updateStatusChart;
window.loadAnalyticsData = loadAnalyticsData;
window.updateAnalyticsCharts = updateAnalyticsCharts;
window.onDeviceSelectChange = onDeviceSelectChange;
