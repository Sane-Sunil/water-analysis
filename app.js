// Water Analysis Dashboard JavaScript
// Note: Firebase modules will be loaded dynamically

// Global variables
let firebaseCore;
let authModule;
let dataVizModule;
let deviceModule;
let permissionModule;
let superadminModule;
let adminModule;
let deviceFlasherModule;
let espControlModule;

let currentUser = null;
let charts = {};

// Firebase configuration - Replace with your actual config
const firebaseConfig = {
    apiKey: "AIzaSyCpMdyCXZ4SPGCzQEnGrHPLU92mjsYB3UM",
    authDomain: "water-analysis-6e4af.firebaseapp.com",
    databaseURL: "https://water-analysis-6e4af-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "water-analysis-6e4af",
    storageBucket: "water-analysis-6e4af.firebasestorage.app",
    messagingSenderId: "208459059031",
    appId: "1:208459059031:web:2c6dd9f6219f0f4c9ef812",
    measurementId: "G-M35QSFEHNQ"
};

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', function () {
    initializeApp();
});

async function initializeApp() {
    try {
        // Initialize Firebase
        firebase.initializeApp(firebaseConfig);

        // Check if modules are available, otherwise create fallback implementations
        if (typeof FirebaseCore !== 'undefined') {
            firebaseCore = new FirebaseCore(firebaseConfig);
            firebaseCore.init();
        } else {
            firebaseCore = firebase.database(); // Fallback to direct Firebase
        }

        if (typeof AuthModule !== 'undefined') {
            authModule = new AuthModule(firebaseCore);
        } else {
            authModule = createFallbackAuthModule();
        }

        if (typeof PermissionModule !== 'undefined') {
            permissionModule = new PermissionModule(firebaseCore, authModule);
        } else {
            permissionModule = createFallbackPermissionModule();
        }

        if (typeof DeviceManagementModule !== 'undefined') {
            deviceModule = new DeviceManagementModule(firebaseCore, authModule, permissionModule);
        } else {
            deviceModule = createFallbackDeviceModule();
        }

        if (typeof DataVisualizationModule !== 'undefined') {
            dataVizModule = new DataVisualizationModule(firebaseCore, authModule, permissionModule);
        } else {
            dataVizModule = createFallbackDataVizModule();
        }

        if (typeof SuperAdminModule !== 'undefined') {
            superadminModule = new SuperAdminModule(firebaseCore, authModule, permissionModule);
        } else {
            superadminModule = createFallbackSuperAdminModule();
        }

        if (typeof AdminModule !== 'undefined') {
            adminModule = new AdminModule(firebaseCore, authModule, permissionModule);
        }

        if (typeof DeviceFlasherModule !== 'undefined') {
            deviceFlasherModule = new DeviceFlasherModule();
        }

        if (typeof ESPControlModule !== 'undefined') {
            espControlModule = new ESPControlModule(firebaseCore, authModule, permissionModule);
        }


        // Set up auth state listener
        firebase.auth().onAuthStateChanged(handleAuthStateChange);

    } catch (error) {
        console.error('App initialization failed:', error);
        showAuthError('Failed to initialize application');
    }
}

async function handleAuthStateChange(user) {
    currentUser = user;

    // Sync AuthModule state for permission checks
    if (authModule) {
        await authModule.syncState(user);
    }

    if (user) {
        showDashboard();
        loadUserData().then(() => {
            // Log user info for debugging after role is determined
            getUserRole().then(role => {
                console.log('=== USER INFO ===');
                console.log('User UID:', user.uid);
                console.log('Email:', user.email);
                console.log('Display Name:', user.displayName);
                console.log('Role:', role);
                console.log('================');
            });
        });
    } else {
        showAuth();
    }
}

// Authentication functions
function showAuth() {
    document.getElementById('auth-container').style.display = 'flex';
    document.getElementById('dashboard').style.display = 'none';
}

const VIEWS = ['dashboard', 'devices', 'analytics', 'alerts', 'settings', 'superadmin'];

function showView(viewName) {
    // Hide all views
    VIEWS.forEach(view => {
        const el = document.getElementById(view + '-view');
        if (el) el.style.display = 'none';
    });

    // Show selected view
    const selectedEl = document.getElementById(viewName + '-view');
    if (selectedEl) selectedEl.style.display = 'block';

    // Update nav active state
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('onclick')?.includes(`'${viewName}'`)) {
            link.classList.add('active');
        }
    });

    // Handle special view initialization
    if (viewName === 'superadmin') {
        loadSuperAdminData();
    } else if (viewName === 'dashboard') {
        loadDashboardData();
    }
}

// Make globally available
window.showView = showView;

function showDashboard() {
    document.getElementById('auth-container').style.display = 'none';
    document.getElementById('dashboard').style.display = 'flex';

    // Always reset to dashboard view on login
    showView('dashboard');
}

function showLoginForm() {
    document.getElementById('login-form').style.display = 'block';
    document.getElementById('register-form').style.display = 'none';
}

function showRegisterForm() {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('register-form').style.display = 'block';
}

async function login() {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
        showAuthError('Please enter email and password');
        return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showAuthError('Please enter a valid email address');
        return;
    }

    try {
        await firebase.auth().signInWithEmailAndPassword(email, password);
        hideAuthError();
    } catch (error) {
        showAuthError(error.message);
    }
}

async function register() {
    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const password = document.getElementById('register-password').value;

    if (!name || !email || !password) {
        showAuthError('Please fill all fields');
        return;
    }

    if (password.length < 6) {
        showAuthError('Password must be at least 6 characters');
        return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showAuthError('Please enter a valid email address');
        return;
    }

    try {
        const result = await firebase.auth().createUserWithEmailAndPassword(email, password);
        await result.user.updateProfile({ displayName: name });

        // Create user record in database
        await firebase.database().ref(`/users/${result.user.uid}`).set({
            name: name,
            email: email,
            role: 'user',
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            devices: []
        });

        hideAuthError();
    } catch (error) {
        showAuthError(error.message);
    }
}

function logout() {
    firebase.auth().signOut()
        .then(() => {
            // Reset UI state
            document.getElementById('superadmin-nav').style.display = 'none';
            showView('dashboard'); // Reset to default view
            document.getElementById('user-name').textContent = 'User Name';
            document.getElementById('user-role').textContent = 'User';
            currentUser = null;
        });
}

function showAuthError(message) {
    const errorDiv = document.getElementById('auth-error');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
}

function hideAuthError() {
    document.getElementById('auth-error').style.display = 'none';
}

// Dashboard functions
async function loadUserData() {
    if (!currentUser) return;

    // Update user info in sidebar
    document.getElementById('user-name').textContent = currentUser.displayName || 'User';

    const userRole = await getUserRole();
    document.getElementById('user-role').textContent = userRole || 'User';

    // Show/hide superadmin navigation
    if (userRole === 'superadmin') {
        document.getElementById('superadmin-nav').style.display = 'block';
        document.getElementById('admin-users-nav').style.display = 'none';
    } else if (userRole === 'admin') {
        document.getElementById('superadmin-nav').style.display = 'none';
        document.getElementById('admin-users-nav').style.display = 'block';
    } else {
        document.getElementById('superadmin-nav').style.display = 'none';
        document.getElementById('admin-users-nav').style.display = 'none';
    }

    // Load dashboard data
    await loadDashboardData();
}

async function getUserRole() {
    try {
        const uid = currentUser.uid;
        const email = currentUser.email;

        // First check if user is the superadmin (by email)
        const superadminSnapshot = await firebase.database().ref('/superadmin').once('value');
        const superadminData = superadminSnapshot.val();
        if (superadminData && superadminData.email === email) {
            return 'superadmin';
        }

        // Then check if user is an admin
        const adminSnapshot = await firebase.database().ref(`/admins/${uid}`).once('value');
        if (adminSnapshot.exists()) {
            return 'admin';
        }

        // Finally check regular users
        const userSnapshot = await firebase.database().ref(`/users/${uid}`).once('value');
        const userData = userSnapshot.val();
        return userData?.role || 'user';
    } catch (error) {
        console.error('Failed to get user role:', error);
        return 'user';
    }
}

async function loadDashboardData() {
    try {
        // Get devices overview
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success) {
            updateDashboardStats(overviewResult.overview);
            renderDeviceCards(overviewResult.overview.deviceSummaries);
        }

        // Initialize charts
        initializeCharts();

        // Load recent data for charts
        await loadChartData();

    } catch (error) {
        console.error('Failed to load dashboard data:', error);
    }
}

function updateDashboardStats(overview) {
    document.getElementById('total-devices').textContent = overview.totalDevices;
    document.getElementById('healthy-devices').textContent = overview.healthyDevices;
    document.getElementById('warning-devices').textContent = overview.activeDevices - overview.healthyDevices - overview.criticalDevices;
    document.getElementById('critical-devices').textContent = overview.criticalDevices;
}

function renderDeviceCards(devices) {
    const grid = document.getElementById('devices-grid');
    grid.innerHTML = '';

    devices.forEach(device => {
        const card = createDeviceCard(device);
        grid.innerHTML += card;
    });
}

function createDeviceCard(device) {
    const statusClass = getStatusClass(device.status);
    const lastUpdate = formatTimestamp(device.lastUpdate);

    return `
        <div class="col-md-6 col-lg-4">
            <div class="device-card fade-in">
                <div class="device-header">
                    <span class="device-name">${device.name}</span>
                    <span class="device-status ${statusClass}">${device.status || 'unknown'}</span>
                </div>
                <div class="device-metrics">
                    <div class="metric">
                        <div class="metric-value">${device.currentData?.ph || '--'}</div>
                        <div class="metric-label">pH</div>
                    </div>
                    <div class="metric">
                        <div class="metric-value">${device.currentData?.tds || '--'}</div>
                        <div class="metric-label">TDS</div>
                    </div>
                    <div class="metric">
                        <div class="metric-value">${device.currentData?.turbidity || '--'}</div>
                        <div class="metric-label">Turbidity</div>
                    </div>
                </div>
                <div class="device-footer">
                    <span>Last: ${lastUpdate}</span>
                    <div class="device-actions">
                        <button class="btn-action" onclick="viewDeviceDetails('${device.deviceId}')">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="btn-action" onclick="toggleDevice('${device.deviceId}')">
                            <i class="fas fa-power-off"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function getStatusClass(status) {
    switch (status) {
        case 'healthy':
        case 'good':
            return 'status-healthy';
        case 'warning':
        case 'acceptable':
            return 'status-warning';
        case 'critical':
        case 'poor':
            return 'status-critical';
        default:
            return 'status-offline';
    }
}

function formatTimestamp(timestamp) {
    if (!timestamp) return 'Never';

    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
}

// View management
function showView(viewName) {
    // Hide all views
    document.querySelectorAll('.view-content').forEach(view => {
        view.style.display = 'none';
    });

    // Show selected view
    const selectedView = document.getElementById(`${viewName}-view`);
    if (selectedView) {
        selectedView.style.display = 'block';
    }

    // Update navigation
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        // Check if this link corresponds to the view
        if (link.getAttribute('onclick')?.includes(`'${viewName}'`)) {
            link.classList.add('active');
        }
    });

    // Update page title
    const titles = {
        'dashboard': { title: 'Dashboard', subtitle: 'Real-time water quality monitoring' },
        'devices': { title: 'Device Management', subtitle: 'Monitor and control your devices' },
        'analytics': { title: 'Analytics', subtitle: 'Historical data and trends' },
        'alerts': { title: 'Alerts', subtitle: 'System notifications and warnings' },
        'settings': { title: 'Settings', subtitle: 'Configure your preferences' },
        'superadmin': { title: 'SuperAdmin Control', subtitle: 'Manage admins and system settings' },
        'admin-users': { title: 'User Management', subtitle: 'Manage your assigned users' }
    };

    const pageInfo = titles[viewName];
    if (pageInfo) {
        document.getElementById('page-title').textContent = pageInfo.title;
        document.getElementById('page-subtitle').textContent = pageInfo.subtitle;
    }

    // Load view-specific data
    loadViewData(viewName);
}

async function loadViewData(viewName) {
    switch (viewName) {
        case 'dashboard':
            await loadDashboardData();
            break;
        case 'devices':
            await loadDevicesTable();
            break;
        case 'analytics':
            await loadAnalyticsCharts();
            break;
        case 'alerts':
            await loadAlerts();
            break;
        case 'superadmin':
            await loadSuperAdminData();
            break;
        case 'admin-users':
            await loadAdminUsersView();
            break;
    }
}

async function loadDevicesTable() {
    try {
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success) {
            const tbody = document.getElementById('devices-table');
            tbody.innerHTML = '';

            overviewResult.overview.deviceSummaries.forEach(device => {
                const row = createDeviceTableRow(device);
                tbody.innerHTML += row;
            });
        }
    } catch (error) {
        console.error('Failed to load devices table:', error);
    }
}

function createDeviceTableRow(device) {
    const statusClass = getStatusClass(device.status);
    const lastUpdate = formatTimestamp(device.lastUpdate);

    return `
        <tr>
            <td><code>${device.deviceId}</code></td>
            <td>${device.name}</td>
            <td><span class="device-status ${statusClass}">${device.status || 'unknown'}</span></td>
            <td>${lastUpdate}</td>
            <td>${device.currentData?.ph || '--'}</td>
            <td>${device.currentData?.tds || '--'}</td>
            <td>${device.currentData?.turbidity || '--'}</td>
            <td>
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-outline-primary" onclick="viewDeviceDetails('${device.deviceId}')">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-outline-secondary" onclick="editDevice('${device.deviceId}')">
                        <i class="fas fa-edit"></i>
                    </button>
                </div>
            </td>
        </tr>
    `;
}

async function loadAnalyticsCharts() {
    // Initialize analytics charts
    initializeAnalyticsCharts();
    await loadAnalyticsData();
}

async function loadAlerts() {
    const alertsList = document.getElementById('alerts-list');
    alertsList.innerHTML = '<div class="loading">Loading alerts...</div>';

    try {
        // Get recent alerts from all accessible devices
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success) {
            const alerts = [];

            for (const device of overviewResult.overview.deviceSummaries) {
                const dashboardResult = await dataVizModule.getDeviceDashboard(device.deviceId);
                if (dashboardResult.success) {
                    alerts.push(...dashboardResult.dashboard.alerts.map(alert => ({
                        ...alert,
                        deviceName: device.name,
                        deviceId: device.deviceId
                    })));
                }
            }

            renderAlerts(alerts);
        }
    } catch (error) {
        console.error('Failed to load alerts:', error);
        alertsList.innerHTML = '<div class="alert alert-warning">Failed to load alerts</div>';
    }
}

function renderAlerts(alerts) {
    const alertsList = document.getElementById('alerts-list');

    if (alerts.length === 0) {
        alertsList.innerHTML = '<div class="alert alert-info">No alerts at this time</div>';
        return;
    }

    alerts.sort((a, b) => b.timestamp - a.timestamp);

    alertsList.innerHTML = alerts.map(alert => {
        const alertClass = alert.severity === 'high' ? 'alert-high' :
            alert.severity === 'medium' ? 'alert-medium' : 'alert-low';
        const time = formatTimestamp(alert.timestamp);

        return `
            <div class="alert-item ${alertClass}">
                <div class="alert-header">
                    <span class="alert-title">${alert.deviceName} - ${alert.type.toUpperCase()}</span>
                    <span class="alert-time">${time}</span>
                </div>
                <div class="alert-message">${alert.message}</div>
            </div>
        `;
    }).join('');
}

// Device management
async function viewDeviceDetails(deviceId) {
    try {
        const result = await dataVizModule.getDeviceDashboard(deviceId);
        if (result.success) {
            showDeviceModal(result.dashboard);
        }
    } catch (error) {
        console.error('Failed to load device details:', error);
    }
}

function showDeviceModal(device) {
    const modalBody = document.getElementById('deviceModalBody');
    modalBody.innerHTML = `
        <div class="row">
            <div class="col-md-6">
                <h6>Device Information</h6>
                <p><strong>ID:</strong> ${device.deviceId}</p>
                <p><strong>Name:</strong> ${device.name}</p>
                <p><strong>Status:</strong> <span class="device-status ${getStatusClass(device.status)}">${device.status}</span></p>
                <p><strong>Last Update:</strong> ${formatTimestamp(device.lastUpdate)}</p>
            </div>
            <div class="col-md-6">
                <h6>Current Readings</h6>
                <p><strong>pH:</strong> ${device.currentData.ph}</p>
                <p><strong>TDS:</strong> ${device.currentData.tds} ppm</p>
                <p><strong>Turbidity:</strong> ${device.currentData.turbidity} NTU</p>
            </div>
        </div>
        ${device.alerts.length > 0 ? `
            <div class="mt-3">
                <h6>Active Alerts</h6>
                ${device.alerts.map(alert => `
                    <div class="alert alert-warning alert-sm">
                        ${alert.message}
                    </div>
                `).join('')}
            </div>
        ` : ''}
    `;

    const modal = new bootstrap.Modal(document.getElementById('deviceModal'));
    modal.show();
}

// Charts initialization
function initializeCharts() {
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

function initializeAnalyticsCharts() {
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
        charts.status.data.datasets[0].data = [
            overview.healthyDevices,
            overview.activeDevices - overview.healthyDevices - overview.criticalDevices,
            overview.criticalDevices,
            overview.totalDevices - overview.activeDevices
        ];
        charts.status.update();
    }
}

async function loadAnalyticsData() {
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

function updateAnalyticsCharts(chartData) {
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

// Utility functions
async function refreshData() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Refreshing...';
    button.disabled = true;

    try {
        await loadDashboardData();
        setTimeout(() => {
            button.innerHTML = originalHTML;
            button.disabled = false;
        }, 1000);
    } catch (error) {
        button.innerHTML = originalHTML;
        button.disabled = false;
        console.error('Failed to refresh data:', error);
    }
}

async function toggleDevice(deviceId) {
    if (!espControlModule) {
        showNotification('ESP Control Module not loaded', 'error');
        return;
    }

    try {
        showNotification(`Toggling device ${deviceId}...`, 'info');
        const result = await espControlModule.toggleDevice(deviceId);

        if (result.success) {
            showNotification('Device toggled successfully', 'success');
            await refreshData();
        } else {
            showNotification('Failed to toggle device: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Failed to toggle device:', error);
        showNotification('Error toggling device: ' + error.message, 'error');
    }
}

function showAddDeviceModal() {
    // Implementation for adding new device
    console.log('Show add device modal');
}

function editDevice(deviceId) {
    // Implementation for editing device
    console.log(`Edit device ${deviceId}`);
}

function saveDeviceChanges() {
    // Implementation for saving device changes
    console.log('Save device changes');
}

// SuperAdmin Functions
async function loadSuperAdminData() {
    try {
        await loadSuperAdminStats();
        await loadAdminsTable();
        await loadUsersTable();
    } catch (error) {
        console.error('Failed to load superadmin data:', error);
    }
}

async function loadSuperAdminStats() {
    try {
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const usersSnapshot = await firebase.database().ref('/users').once('value');
        const devicesSnapshot = await firebase.database().ref('/devices').once('value');

        const admins = adminsSnapshot.val() || {};
        const users = usersSnapshot.val() || {};
        const devices = devicesSnapshot.val() || {};

        const activeAdmins = Object.values(admins).filter(admin => admin.enabled).length;
        const adminCount = Object.keys(admins).length;
        const userCount = Object.keys(users).filter(uid => users[uid].role === 'user').length;
        const deviceCount = Object.keys(devices).length;

        document.getElementById('total-admins').textContent = adminCount;
        document.getElementById('active-admins').textContent = activeAdmins;
        document.getElementById('total-users').textContent = userCount;
        document.getElementById('total-devices').textContent = deviceCount;
    } catch (error) {
        console.error('Failed to load stats:', error);
    }
}

async function loadAdminsTable() {
    try {
        const snapshot = await firebase.database().ref('/admins').once('value');
        const admins = snapshot.val() || {};

        const tbody = document.getElementById('admins-table');
        tbody.innerHTML = '';

        // Store admins data for search/filter functionality
        window.currentAdmins = admins;

        for (const adminId in admins) {
            const admin = admins[adminId];
            const usersCount = Object.keys(admin.users || {}).length;
            const createdDate = admin.createdAt ? new Date(admin.createdAt).toLocaleDateString() : 'Unknown';
            const lastActive = admin.lastActive ? formatTimestamp(admin.lastActive) : 'Never';
            const statusClass = admin.enabled ? 'success' : 'secondary';
            const statusText = admin.enabled ? 'Active' : 'Disabled';

            // Calculate device count
            let deviceCount = 0;
            if (admin.users) {
                for (const userId in admin.users) {
                    const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
                    const userDevices = userSnapshot.val() || {};
                    deviceCount += Object.keys(userDevices).length;
                }
            }

            const row = `
                <tr>
                    <td>
                        <input type="checkbox" class="form-check-input admin-checkbox" data-admin-id="${adminId}">
                    </td>
                    <td><code>${adminId}</code></td>
                    <td>${admin.name}</td>
                    <td>${admin.email}</td>
                    <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                    <td>${usersCount}</td>
                    <td>${deviceCount}</td>
                    <td>${lastActive}</td>
                    <td>
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-primary" onclick="showAdminDetail('${adminId}')">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn btn-outline-${admin.enabled ? 'warning' : 'success'}" 
                                    onclick="toggleAdmin('${adminId}', ${!admin.enabled})">
                                <i class="fas fa-${admin.enabled ? 'ban' : 'check'}"></i>
                            </button>
                            <button class="btn btn-outline-danger" onclick="deleteAdmin('${adminId}')">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        }

        // Setup event listeners for checkboxes and search/filter
        setupAdminTableListeners();
    } catch (error) {
        console.error('Failed to load admins table:', error);
    }
}

async function loadUsersTable() {
    try {
        const snapshot = await firebase.database().ref('/users').once('value');
        const users = snapshot.val() || {};
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};

        const tbody = document.getElementById('users-table');
        tbody.innerHTML = '';

        for (const userId in users) {
            const user = users[userId];

            if (user.role === 'user') {
                // Find which admin this user belongs to
                let assignedAdmin = 'Unassigned';
                for (const adminId in admins) {
                    if (admins[adminId].users && admins[adminId].users[userId]) {
                        assignedAdmin = admins[adminId].name;
                        break;
                    }
                }

                const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
                const createdDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown';

                const row = `
                    <tr>
                        <td><code>${userId}</code></td>
                        <td>${user.name}</td>
                        <td>${user.email}</td>
                        <td>${assignedAdmin}</td>
                        <td>${devicesCount}</td>
                        <td>${createdDate}</td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" onclick="viewUser('${userId}')">
                                    <i class="fas fa-eye"></i>
                                </button>
                                <button class="btn btn-outline-secondary" onclick="assignUserToAdminFromTable('${userId}')">
                                    <i class="fas fa-user-cog"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }
        }
    } catch (error) {
        console.error('Failed to load users table:', error);
    }
}

function showCreateAdminModal() {
    const modal = new bootstrap.Modal(document.getElementById('createAdminModal'));
    modal.show();
}

async function createNewAdmin() {
    const name = document.getElementById('admin-create-name').value.trim();
    const email = document.getElementById('admin-create-email').value.trim();
    const password = document.getElementById('admin-create-password').value;
    const role = document.getElementById('admin-create-role').value;

    if (!name || !email || !password) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    // Helper to create admin data in DB
    const setupAdminData = async (uid) => {
        // Create admin record in database
        await firebase.database().ref(`/admins/${uid}`).set({
            name: name,
            email: email,
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            enabled: true,
            users: {}
        });

        // Also create user record
        await firebase.database().ref(`/users/${uid}`).set({
            name: name,
            email: email,
            role: 'admin',
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            devices: []
        });

        // Log activity
        await logAdminActivity(uid, 'admin_created', 'Admin account created/restored', `Admin ${name} was created or restored`);
    };

    try {
        // Try creating standard new user
        // We use a secondary app instance so we don't log out the SuperAdmin!
        const secondaryApp = firebase.initializeApp(firebaseConfig, "Secondary");

        try {
            const result = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
            const newUser = result.user;
            await newUser.updateProfile({ displayName: name });

            // Setup DB data using the new UID
            await setupAdminData(newUser.uid);

            showNotification('Admin created successfully!', 'success');
        } catch (createError) {
            if (createError.code === 'auth/email-already-in-use') {
                // Account exists! Try to "login" to verify ownership and restore
                try {
                    const loginResult = await secondaryApp.auth().signInWithEmailAndPassword(email, password);
                    const existingUser = loginResult.user;

                    // Success! We found the old account. Restore its data.
                    await setupAdminData(existingUser.uid);

                    showNotification('Existing account restored successfully!', 'success');
                } catch (loginError) {
                    console.error('Login to existing account failed:', loginError);
                    if (loginError.code === 'auth/wrong-password') {
                        showNotification('Email exists! The password you entered does not match the old account.', 'error');
                    } else {
                        showNotification('Email exists but could not restore: ' + loginError.message, 'error');
                    }
                    // Clean up and exit
                    await secondaryApp.delete();
                    return;
                }
            } else {
                throw createError; // Rethrow other errors
            }
        }

        // Clean up secondary app
        await secondaryApp.delete();

        // Close modal and refresh data
        bootstrap.Modal.getInstance(document.getElementById('createAdminModal')).hide();
        document.getElementById('createAdminForm').reset();
        await loadSuperAdminData();

    } catch (error) {
        console.error('Error creating admin:', error);
        showNotification('Failed to create admin: ' + error.message, 'error');
    }
}

async function toggleAdmin(adminId, enable) {
    if (!confirm(`Are you sure you want to ${enable ? 'enable' : 'disable'} this admin?`)) {
        return;
    }

    try {
        await firebase.database().ref(`/admins/${adminId}`).update({ enabled: enable });

        // Log activity
        await logAdminActivity(adminId, 'status_changed', `Admin ${enable ? 'enabled' : 'disabled'}`, `Admin status changed to ${enable ? 'active' : 'disabled'}`);

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification(`Admin ${enable ? 'enabled' : 'disabled'} successfully`, 'success');
    } catch (error) {
        showNotification('Failed to toggle admin: ' + error.message, 'error');
    }
}

async function deleteAdmin(adminId) {
    if (!confirm('Are you sure you want to delete this admin? This action cannot be undone.')) {
        return;
    }

    try {
        // Get admin name before deleting
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const adminName = adminSnapshot.val()?.name || 'Unknown';

        await firebase.database().ref(`/admins/${adminId}`).remove();
        await firebase.database().ref(`/users/${adminId}`).remove();

        await loadSuperAdminData();
        showNotification(`Admin ${adminName} deleted successfully`, 'success');
    } catch (error) {
        showNotification('Failed to delete admin: ' + error.message, 'error');
    }
}

function setupAdminTableListeners() {
    // Search functionality
    const searchInput = document.getElementById('admin-search');
    if (searchInput) {
        searchInput.addEventListener('input', filterAdmins);
    }

    // Filter functionality
    const filterSelect = document.getElementById('admin-filter');
    if (filterSelect) {
        filterSelect.addEventListener('change', filterAdmins);
    }

    // Select all checkbox
    const selectAllCheckbox = document.getElementById('select-all-admins');
    if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', toggleAllAdminCheckboxes);
    }

    // Individual admin checkboxes
    document.querySelectorAll('.admin-checkbox').forEach(checkbox => {
        checkbox.addEventListener('change', updateBulkActions);
    });
}

function filterAdmins() {
    const searchTerm = document.getElementById('admin-search').value.toLowerCase();
    const filterValue = document.getElementById('admin-filter').value;
    const rows = document.querySelectorAll('#admins-table tr');

    rows.forEach(row => {
        const adminId = row.cells[1]?.textContent.toLowerCase() || '';
        const name = row.cells[2]?.textContent.toLowerCase() || '';
        const email = row.cells[3]?.textContent.toLowerCase() || '';
        const status = row.cells[4]?.textContent.toLowerCase() || '';

        const matchesSearch = adminId.includes(searchTerm) ||
            name.includes(searchTerm) ||
            email.includes(searchTerm);

        let matchesFilter = true;
        if (filterValue === 'enabled') {
            matchesFilter = status.includes('active');
        } else if (filterValue === 'disabled') {
            matchesFilter = status.includes('disabled');
        }

        row.style.display = matchesSearch && matchesFilter ? '' : 'none';
    });
}

function toggleAllAdminCheckboxes() {
    const selectAll = document.getElementById('select-all-admins');
    const checkboxes = document.querySelectorAll('.admin-checkbox');

    checkboxes.forEach(checkbox => {
        checkbox.checked = selectAll.checked;
    });

    updateBulkActions();
}

function updateBulkActions() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');
    const bulkActions = document.getElementById('bulk-admin-actions');
    const countSpan = document.getElementById('selected-admins-count');

    if (checkedBoxes.length > 0) {
        bulkActions.classList.remove('d-none');
        countSpan.textContent = `${checkedBoxes.length} admin${checkedBoxes.length > 1 ? 's' : ''} selected`;
    } else {
        bulkActions.classList.add('d-none');
    }
}

async function bulkEnableAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to enable ${checkedBoxes.length} admin(s)?`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            await firebase.database().ref(`/admins/${adminId}`).update({ enabled: true });
            await logAdminActivity(adminId, 'status_changed', 'Admin enabled (bulk)', 'Admin status changed to active via bulk action');
        }

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification('Admins enabled successfully', 'success');
    } catch (error) {
        showNotification('Failed to enable admins: ' + error.message, 'error');
    }
}

async function bulkDisableAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to disable ${checkedBoxes.length} admin(s)?`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            await firebase.database().ref(`/admins/${adminId}`).update({ enabled: false });
            await logAdminActivity(adminId, 'status_changed', 'Admin disabled (bulk)', 'Admin status changed to disabled via bulk action');
        }

        await loadAdminsTable();
        await loadSuperAdminStats();
        showNotification('Admins disabled successfully', 'success');
    } catch (error) {
        showNotification('Failed to disable admins: ' + error.message, 'error');
    }
}

async function bulkDeleteAdmins() {
    const checkedBoxes = document.querySelectorAll('.admin-checkbox:checked');

    if (!confirm(`Are you sure you want to delete ${checkedBoxes.length} admin(s)? This action cannot be undone.`)) {
        return;
    }

    try {
        for (const checkbox of checkedBoxes) {
            const adminId = checkbox.dataset.adminId;
            // Get admin name before deleting
            const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
            const adminName = adminSnapshot.val()?.name || 'Unknown';

            await firebase.database().ref(`/admins/${adminId}`).remove();
            await firebase.database().ref(`/users/${adminId}`).remove();
            await logAdminActivity(adminId, 'admin_deleted', 'Admin deleted (bulk)', `Admin ${adminName} deleted via bulk action`);
        }

        await loadSuperAdminData();
        showNotification('Admins deleted successfully', 'success');
    } catch (error) {
        showNotification('Failed to delete admins: ' + error.message, 'error');
    }
}

async function refreshAdmins() {
    const button = event.target.closest('button');
    const originalHTML = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    button.disabled = true;

    try {
        await loadAdminsTable();
        setTimeout(() => {
            button.innerHTML = originalHTML;
            button.disabled = false;
        }, 1000);
    } catch (error) {
        button.innerHTML = originalHTML;
        button.disabled = false;
        console.error('Failed to refresh admins:', error);
    }
}

async function showAdminDetail(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        if (!admin) {
            showNotification('Admin not found', 'error');
            return;
        }

        // Update modal with admin details
        document.getElementById('admin-detail-name').textContent = admin.name;
        document.getElementById('admin-detail-id').textContent = adminId;

        const statusBadge = document.getElementById('admin-detail-status');
        if (admin.enabled) {
            statusBadge.className = 'badge bg-success';
            statusBadge.textContent = 'Active';
        } else {
            statusBadge.className = 'badge bg-secondary';
            statusBadge.textContent = 'Disabled';
        }

        // Load admin statistics
        await loadAdminStats(adminId);

        // Load admin users
        await loadAdminUsers(adminId);

        // Load admin devices
        await loadAdminDevices(adminId);

        // Load admin activity
        await loadAdminActivity(adminId);

        // Store current admin ID for other functions
        window.currentAdminId = adminId;

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('adminDetailModal'));
        modal.show();

    } catch (error) {
        console.error('Failed to load admin details:', error);
        showNotification('Failed to load admin details', 'error');
    }
}

async function loadAdminStats(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        const usersCount = Object.keys(admin.users || {}).length;

        // Calculate device count
        let deviceCount = 0;
        if (admin.users) {
            for (const userId in admin.users) {
                const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
                const userDevices = userSnapshot.val() || {};
                deviceCount += Object.keys(userDevices).length;
            }
        }

        document.getElementById('admin-users-count').textContent = usersCount;
        document.getElementById('admin-devices-count').textContent = deviceCount;

    } catch (error) {
        console.error('Failed to load admin stats:', error);
    }
}

async function loadAdminUsers(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();
        const tbody = document.getElementById('admin-users-table');
        tbody.innerHTML = '';

        if (!admin.users || Object.keys(admin.users).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No users assigned to this admin</td></tr>';
            return;
        }

        for (const userId in admin.users) {
            const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
            const user = userSnapshot.val();

            if (user) {
                const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
                const statusClass = user.enabled !== false ? 'success' : 'secondary';
                const statusText = user.enabled !== false ? 'Active' : 'Disabled';

                const row = `
                    <tr>
                        <td><code>${userId}</code></td>
                        <td>${user.name}</td>
                        <td>${devicesCount}</td>
                        <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-danger" onclick="revokeUserFromAdmin('${userId}')">
                                    <i class="fas fa-user-minus"></i> Revoke
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }
        }

    } catch (error) {
        console.error('Failed to load admin users:', error);
    }
}

async function loadAdminDevices(adminId) {
    try {
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();
        const tbody = document.getElementById('admin-devices-table');
        tbody.innerHTML = '';

        if (!admin.users || Object.keys(admin.users).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No devices under this admin</td></tr>';
            return;
        }

        const allDevices = {};

        // Collect all devices from all users
        for (const userId in admin.users) {
            const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
            const user = userSnapshot.val();

            if (user && user.devices) {
                for (const deviceId in user.devices) {
                    const deviceSnapshot = await firebase.database().ref(`/devices/${deviceId}`).once('value');
                    const device = deviceSnapshot.val();

                    if (device) {
                        allDevices[deviceId] = {
                            ...device,
                            userName: user.name,
                            userId: userId
                        };
                    }
                }
            }
        }

        if (Object.keys(allDevices).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No devices under this admin</td></tr>';
            return;
        }

        for (const deviceId in allDevices) {
            const device = allDevices[deviceId];
            const statusClass = device.enabled !== false ? 'success' : 'secondary';
            const statusText = device.enabled !== false ? 'Active' : 'Inactive';
            const lastUpdate = device.lastUpdate ? formatTimestamp(device.lastUpdate) : 'Never';

            const row = `
                <tr>
                    <td><code>${deviceId}</code></td>
                    <td>${device.name || 'Unnamed Device'}</td>
                    <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                    <td>${lastUpdate}</td>
                    <td>${device.userName}</td>
                </tr>
            `;
            tbody.innerHTML += row;
        }

    } catch (error) {
        console.error('Failed to load admin devices:', error);
    }
}

async function loadAdminActivity(adminId) {
    try {
        const activitySnapshot = await firebase.database().ref(`/admins/${adminId}/activity`).orderByChild('timestamp').limitToLast(20).once('value');
        const container = document.getElementById('admin-activity-log');
        container.innerHTML = '';

        if (!activitySnapshot.exists()) {
            container.innerHTML = '<div class="text-center text-muted py-4">No activity recorded yet</div>';
            return;
        }

        const activities = [];
        activitySnapshot.forEach(snap => {
            activities.push({ id: snap.key, ...snap.val() });
        });

        // Reverse to show newest first
        activities.reverse();

        activities.forEach(activity => {
            const activityItem = document.createElement('div');
            activityItem.className = 'activity-item border-bottom pb-3 mb-3';

            const icon = getActivityIcon(activity.type);
            const color = getActivityColor(activity.type);
            const timestamp = activity.timestamp ? formatTimestamp(activity.timestamp) : 'Unknown time';

            activityItem.innerHTML = `
                <div class="d-flex align-items-start">
                    <div class="activity-icon me-3">
                        <i class="fas ${icon} text-${color}"></i>
                    </div>
                    <div class="flex-grow-1">
                        <div class="fw-bold">${activity.action}</div>
                        <div class="text-muted small">${activity.details || ''}</div>
                        <div class="text-muted small mt-1">
                            <i class="fas fa-clock"></i> ${timestamp}
                        </div>
                    </div>
                </div>
            `;

            container.appendChild(activityItem);
        });

    } catch (error) {
        console.error('Failed to load admin activity:', error);
        const container = document.getElementById('admin-activity-log');
        container.innerHTML = '<div class="text-center text-danger py-4">Failed to load activity log</div>';
    }
}

function getActivityIcon(type) {
    const icons = {
        'user_assigned': 'fa-user-plus',
        'user_revoked': 'fa-user-minus',
        'status_changed': 'fa-toggle-on',
        'info_updated': 'fa-edit',
        'admin_created': 'fa-user-shield',
        'admin_deleted': 'fa-trash',
        'device_assigned': 'fa-microchip'
    };
    return icons[type] || 'fa-info-circle';
}

function getActivityColor(type) {
    const colors = {
        'user_assigned': 'success',
        'user_revoked': 'warning',
        'status_changed': 'info',
        'info_updated': 'primary',
        'admin_created': 'success',
        'admin_deleted': 'danger',
        'device_assigned': 'info'
    };
    return colors[type] || 'secondary';
}

async function logAdminActivity(adminId, type, action, details = '') {
    try {
        const activityRef = firebase.database().ref(`/admins/${adminId}/activity`).push();
        await activityRef.set({
            type: type,
            action: action,
            details: details,
            timestamp: firebase.database.ServerValue.TIMESTAMP,
            performedBy: firebase.auth().currentUser?.uid || 'system'
        });
    } catch (error) {
        console.error('Failed to log activity:', error);
    }
}

async function showAssignUserModal() {
    try {
        const adminId = window.currentAdminId;
        if (!adminId) {
            showNotification('No admin selected', 'error');
            return;
        }

        // Get unassigned users
        const usersSnapshot = await firebase.database().ref('/users').once('value');
        const users = usersSnapshot.val() || {};
        const adminSnapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = adminSnapshot.val();

        const assignedUserIds = Object.keys(admin.users || {});
        const unassignedUsers = [];

        for (const userId in users) {
            const user = users[userId];
            if (user.role === 'user' && !assignedUserIds.includes(userId)) {
                unassignedUsers.push({ id: userId, ...user });
            }
        }

        const selectElement = document.getElementById('unassigned-users-select');
        selectElement.innerHTML = '<option value="">Select a user...</option>';

        unassignedUsers.forEach(user => {
            const option = document.createElement('option');
            option.value = user.id;
            option.textContent = `${user.name} (${user.email})`;
            selectElement.appendChild(option);
        });

        // Load available devices
        await loadAvailableDevicesCheckboxes();

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('assignUserModal'));
        modal.show();

    } catch (error) {
        console.error('Failed to load assign user modal:', error);
        showNotification('Failed to load users', 'error');
    }
}

async function loadAvailableDevicesCheckboxes() {
    try {
        const devicesSnapshot = await firebase.database().ref('/devices').once('value');
        const devices = devicesSnapshot.val() || {};
        const container = document.getElementById('available-devices-checkboxes');
        container.innerHTML = '';

        for (const deviceId in devices) {
            const device = devices[deviceId];
            const checkboxDiv = document.createElement('div');
            checkboxDiv.className = 'form-check';
            checkboxDiv.innerHTML = `
                <input class="form-check-input" type="checkbox" value="${deviceId}" id="device-${deviceId}">
                <label class="form-check-label" for="device-${deviceId}">
                    ${device.name || deviceId} (${device.enabled !== false ? 'Active' : 'Inactive'})
                </label>
            `;
            container.appendChild(checkboxDiv);
        }

    } catch (error) {
        console.error('Failed to load available devices:', error);
    }
}

async function assignUserToAdmin() {
    try {
        const adminId = window.currentAdminId;
        const userId = document.getElementById('unassigned-users-select').value;

        if (!userId) {
            showNotification('Please select a user', 'error');
            return;
        }

        // Get selected devices
        const selectedDevices = [];
        document.querySelectorAll('#available-devices-checkboxes input:checked').forEach(checkbox => {
            selectedDevices.push(checkbox.value);
        });

        // Assign user to admin
        await firebase.database().ref(`/admins/${adminId}/users/${userId}`).set(true);

        // Assign devices to user if any selected
        for (const deviceId of selectedDevices) {
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).set(true);
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).set(true);
        }

        // Log activity
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown User';
        await logAdminActivity(adminId, 'user_assigned', `User ${userName} assigned`, `User ${userName} (ID: ${userId}) assigned to this admin. ${selectedDevices.length} devices assigned.`);

        // Close modal and refresh
        bootstrap.Modal.getInstance(document.getElementById('assignUserModal')).hide();
        await loadAdminUsers(adminId);
        await loadAdminStats(adminId);

        showNotification('User assigned successfully', 'success');

    } catch (error) {
        console.error('Failed to assign user:', error);
        showNotification('Failed to assign user: ' + error.message, 'error');
    }
}

async function revokeUserFromAdmin(userId) {
    if (!confirm('Are you sure you want to revoke this user from the admin?')) {
        return;
    }

    try {
        const adminId = window.currentAdminId;

        // Get user's devices before revoking
        const userSnapshot = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        const userDevices = userSnapshot.val() || {};

        // Remove user from admin
        await firebase.database().ref(`/admins/${adminId}/users/${userId}`).remove();

        // Remove device assignments
        for (const deviceId in userDevices) {
            await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).remove();
            await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).remove();
        }

        // Log activity
        const revokedUserSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const revokedUserName = revokedUserSnapshot.val()?.name || 'Unknown User';
        await logAdminActivity(adminId, 'user_revoked', `User ${revokedUserName} revoked`, `User ${revokedUserName} (ID: ${userId}) revoked from this admin. All their devices unassigned.`);

        // Refresh admin users and stats
        await loadAdminUsers(adminId);
        await loadAdminStats(adminId);

        showNotification('User revoked successfully', 'success');

    } catch (error) {
        console.error('Failed to revoke user:', error);
        showNotification('Failed to revoke user: ' + error.message, 'error');
    }
}

function editAdminInfo() {
    const adminId = window.currentAdminId;
    if (!adminId) {
        showNotification('No admin selected', 'error');
        return;
    }

    // Get current admin info
    firebase.database().ref(`/admins/${adminId}`).once('value')
        .then(snapshot => {
            const admin = snapshot.val();
            if (!admin) {
                showNotification('Admin not found', 'error');
                return;
            }

            // Create edit form modal
            const modal = document.createElement('div');
            modal.className = 'modal fade';
            modal.innerHTML = `
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Edit Admin Info</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <form id="editAdminForm">
                                <div class="mb-3">
                                    <label class="form-label">Name</label>
                                    <input type="text" id="edit-admin-name" class="form-control" value="${admin.name}" required>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Email</label>
                                    <input type="email" id="edit-admin-email" class="form-control" value="${admin.email}" required>
                                </div>
                            </form>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" onclick="saveAdminInfoEdit()">Save Changes</button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            const bsModal = new bootstrap.Modal(modal);
            bsModal.show();

            // Clean up modal after hidden
            modal.addEventListener('hidden.bs.modal', () => {
                document.body.removeChild(modal);
            });
        })
        .catch(error => {
            console.error('Failed to load admin info:', error);
            showNotification('Failed to load admin info', 'error');
        });
}

async function saveAdminInfoEdit() {
    const adminId = window.currentAdminId;
    const name = document.getElementById('edit-admin-name').value.trim();
    const email = document.getElementById('edit-admin-email').value.trim();

    if (!name || !email) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    // Check if user is trying to make the SuperAdmin an admin
    try {
        const superadminSnapshot = await firebase.database().ref('/superadmin').once('value');
        const superadminData = superadminSnapshot.val();
        if (superadminData && superadminData.email === email) {
            showNotification('This email is the SuperAdmin account! Use a DIFFERENT email for the Admin account.', 'error');
            return;
        }
    } catch (e) {
        console.error('Error checking superadmin email', e);
    }

    try {
        // Update admin record
        await firebase.database().ref(`/admins/${adminId}`).update({ name, email });

        // Also update user record
        await firebase.database().ref(`/users/${adminId}`).update({ name, email });

        // Log activity
        await logAdminActivity(adminId, 'info_updated', 'Admin information updated', `Name and email updated`);

        showNotification('Admin info updated successfully', 'success');
        bootstrap.Modal.getInstance(document.querySelector('.modal.show')).hide();
        await loadAdminsTable(); // Refresh the table
        if (window.currentAdminId === adminId) {
            await showAdminDetail(adminId); // Refresh detail view if open
        }
    } catch (error) {
        console.error('Failed to update admin:', error);
        showNotification('Failed to update admin: ' + error.message, 'error');
    }
}

async function toggleAdminStatus() {
    const adminId = window.currentAdminId;
    if (!adminId) {
        showNotification('No admin selected', 'error');
        return;
    }

    try {
        const snapshot = await firebase.database().ref(`/admins/${adminId}`).once('value');
        const admin = snapshot.val();
        const newStatus = !admin.enabled;
        const actionText = newStatus ? 'enable' : 'disable';

        if (!confirm(`Are you sure you want to ${actionText} this admin?`)) {
            return;
        }

        await firebase.database().ref(`/admins/${adminId}`).update({ enabled: newStatus });

        // Log activity
        await logAdminActivity(adminId, 'status_changed', `Admin ${actionText}d`, `Admin status changed to ${newStatus ? 'active' : 'disabled'}`);

        showNotification('Admin status updated successfully', 'success');
        await loadAdminsTable(); // Refresh the table
        await loadSuperAdminStats();
        await showAdminDetail(adminId); // Refresh detail view
    } catch (error) {
        console.error('Failed to toggle admin status:', error);
        showNotification('Failed to update admin status: ' + error.message, 'error');
    }
}

function saveAdminChanges() {
    // This function is for saving changes from the admin detail modal
    // For now, just close the modal and refresh data
    const modal = document.getElementById('adminDetailModal');
    if (modal) {
        bootstrap.Modal.getInstance(modal).hide();
    }

    // Refresh data
    if (window.currentAdminId) {
        showAdminDetail(window.currentAdminId);
    }

    loadAdminsTable();
    showNotification('Changes saved successfully', 'success');
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `alert alert-${type === 'error' ? 'danger' : type} alert-dismissible fade show position-fixed`;
    notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
    notification.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;

    document.body.appendChild(notification);

    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 5000);
}

function viewAdmin(adminId) {
    showAdminDetail(adminId);
}

async function viewUser(userId) {
    try {
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const user = userSnapshot.val();

        if (!user) {
            showNotification('User not found', 'error');
            return;
        }

        // Find which admin this user belongs to
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};
        let assignedAdmin = 'Unassigned';
        let assignedAdminId = null;

        for (const adminId in admins) {
            if (admins[adminId].users && admins[adminId].users[userId]) {
                assignedAdmin = admins[adminId].name;
                assignedAdminId = adminId;
                break;
            }
        }

        // Get user's devices
        const devicesCount = user.devices ? Object.keys(user.devices).length : 0;
        const createdDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown';

        // Create user detail modal
        const modalHTML = `
            <div class="modal fade" id="userDetailModal" tabindex="-1">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">
                                <i class="fas fa-user text-primary"></i> User Details
                            </h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="row">
                                <div class="col-md-6">
                                    <div class="mb-3">
                                        <label class="text-muted small">User ID</label>
                                        <div><code>${userId}</code></div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Name</label>
                                        <div class="fw-bold">${user.name}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Email</label>
                                        <div>${user.email}</div>
                                    </div>
                                </div>
                                <div class="col-md-6">
                                    <div class="mb-3">
                                        <label class="text-muted small">Assigned Admin</label>
                                        <div>${assignedAdmin}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Devices Count</label>
                                        <div>${devicesCount}</div>
                                    </div>
                                    <div class="mb-3">
                                        <label class="text-muted small">Created</label>
                                        <div>${createdDate}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                            ${assignedAdminId ? `<button type="button" class="btn btn-primary" onclick="showAdminDetail('${assignedAdminId}')">View Admin</button>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Remove existing modal if any
        const existingModal = document.getElementById('userDetailModal');
        if (existingModal) {
            existingModal.remove();
        }

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('userDetailModal'));
        modal.show();

        // Clean up modal after hidden
        document.getElementById('userDetailModal').addEventListener('hidden.bs.modal', function () {
            this.remove();
        });

    } catch (error) {
        console.error('Failed to view user:', error);
        showNotification('Failed to load user details', 'error');
    }
}

async function assignUserToAdminFromTable(userId) {
    try {
        // Get all admins
        const adminsSnapshot = await firebase.database().ref('/admins').once('value');
        const admins = adminsSnapshot.val() || {};

        // Create admin selection modal
        const modalHTML = `
            <div class="modal fade" id="assignAdminModal" tabindex="-1">
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Assign User to Admin</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="mb-3">
                                <label class="form-label">Select Admin</label>
                                <select id="admin-select-for-user" class="form-select">
                                    <option value="">Choose an admin...</option>
                                    ${Object.entries(admins).map(([adminId, admin]) =>
            `<option value="${adminId}">${admin.name} (${admin.email})</option>`
        ).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" onclick="performUserAssignment('${userId}')">Assign</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Remove existing modal if any
        const existingModal = document.getElementById('assignAdminModal');
        if (existingModal) {
            existingModal.remove();
        }

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Show modal
        const modal = new bootstrap.Modal(document.getElementById('assignAdminModal'));
        modal.show();

        // Clean up modal after hidden
        document.getElementById('assignAdminModal').addEventListener('hidden.bs.modal', function () {
            this.remove();
        });

    } catch (error) {
        console.error('Failed to show assign admin modal:', error);
        showNotification('Failed to load admins', 'error');
    }
}

async function performUserAssignment(userId) {
    try {
        const adminId = document.getElementById('admin-select-for-user').value;

        if (!adminId) {
            showNotification('Please select an admin', 'error');
            return;
        }

        // Assign user to admin
        await firebase.database().ref(`/admins/${adminId}/users/${userId}`).set(true);

        // Log activity
        const userSnapshot = await firebase.database().ref(`/users/${userId}`).once('value');
        const userName = userSnapshot.val()?.name || 'Unknown User';
        await logAdminActivity(adminId, 'user_assigned', `User ${userName} assigned`, `User ${userName} (ID: ${userId}) assigned to this admin from users table.`);

        // Close modal
        bootstrap.Modal.getInstance(document.getElementById('assignAdminModal')).hide();

        // Refresh users table
        await loadUsersTable();

        showNotification('User assigned successfully', 'success');

    } catch (error) {
        console.error('Failed to assign user:', error);
        showNotification('Failed to assign user: ' + error.message, 'error');
    }
}

// Auto-refresh functionality
let autoRefreshInterval;
function startAutoRefresh() {
    autoRefreshInterval = setInterval(() => {
        if (document.getElementById('dashboard-view').style.display !== 'none') {
            loadDashboardData();
        }
    }, 30000); // Refresh every 30 seconds
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    stopAutoRefresh();
});

// Fallback implementations for when modules are not available
function createFallbackAuthModule() {
    return {
        getCurrentUser: () => firebase.auth().currentUser,
        getUserRole: async () => {
            try {
                const uid = firebase.auth().currentUser?.uid;
                if (!uid) return 'user';
                const snapshot = await firebase.database().ref(`/users/${uid}`).once('value');
                const userData = snapshot.val();
                return userData?.role || 'user';
            } catch (error) {
                return 'user';
            }
        },
        login: async (email, password) => {
            return await firebase.auth().signInWithEmailAndPassword(email, password);
        },
        register: async (email, password, name) => {
            const result = await firebase.auth().createUserWithEmailAndPassword(email, password);
            await result.user.updateProfile({ displayName: name });
            return result;
        }
    };
}

function createFallbackPermissionModule() {
    return {
        canViewDeviceData: async () => true,
        getAccessibleDevices: async () => ['demo-device-1', 'demo-device-2']
    };
}

function createFallbackDeviceModule() {
    return {
        getDeviceData: async (deviceId) => {
            return {
                ph: 7.2,
                tds: 450,
                turbidity: 2.1,
                timestamp: Date.now()
            };
        }
    };
}

function createFallbackDataVizModule() {
    return {
        getAllDevicesOverview: async () => {
            return {
                success: true,
                overview: {
                    totalDevices: 3,
                    activeDevices: 2,
                    healthyDevices: 2,
                    criticalDevices: 0,
                    deviceSummaries: [
                        {
                            deviceId: 'demo-device-1',
                            name: 'Water Sensor 1',
                            status: 'healthy',
                            isActive: true,
                            lastUpdate: Date.now(),
                            currentData: { ph: 7.2, tds: 450, turbidity: 2.1 }
                        },
                        {
                            deviceId: 'demo-device-2',
                            name: 'Water Sensor 2',
                            status: 'warning',
                            isActive: true,
                            lastUpdate: Date.now() - 300000,
                            currentData: { ph: 8.8, tds: 1200, turbidity: 4.5 }
                        },
                        {
                            deviceId: 'demo-device-3',
                            name: 'Water Sensor 3',
                            status: 'offline',
                            isActive: false,
                            lastUpdate: Date.now() - 3600000,
                            currentData: null
                        }
                    ]
                }
            };
        },
        getDeviceChartData: async (deviceId, timeRange) => {
            const labels = [];
            const phData = [];
            const tdsData = [];
            const turbidityData = [];

            for (let i = 0; i < 24; i++) {
                labels.push(`${i}:00`);
                phData.push(7 + Math.random() * 1.5);
                tdsData.push(300 + Math.random() * 400);
                turbidityData.push(1 + Math.random() * 4);
            }

            return {
                success: true,
                data: {
                    labels,
                    datasets: [
                        { label: 'pH', data: phData },
                        { label: 'TDS', data: tdsData },
                        { label: 'Turbidity', data: turbidityData }
                    ]
                }
            };
        },
        getDeviceDashboard: async (deviceId) => {
            return {
                success: true,
                dashboard: {
                    deviceId,
                    name: `Device ${deviceId}`,
                    status: 'healthy',
                    lastUpdate: Date.now(),
                    currentData: { ph: 7.2, tds: 450, turbidity: 2.1 },
                    alerts: []
                }
            };
        }
    };
}

function createFallbackSuperAdminModule() {
    return {
        createAdmin: async (adminId, name) => ({ success: true, adminId }),
        removeAdmin: async (adminId) => ({ success: true }),
        enableAdmin: async (adminId) => ({ success: true }),
        disableAdmin: async (adminId) => ({ success: true }),
        getAllAdmins: async () => ({
            success: true,
            admins: {}
        })
    };
}

// Export functions for global access
window.login = login;
window.register = register;
window.logout = logout;
window.showLoginForm = showLoginForm;
window.showRegisterForm = showRegisterForm;
window.showView = showView;
window.viewDeviceDetails = viewDeviceDetails;
window.toggleDevice = toggleDevice;
window.refreshData = refreshData;
window.showAddDeviceModal = showAddDeviceModal;
window.editDevice = editDevice;
window.saveDeviceChanges = saveDeviceChanges;

// Superadmin functions
window.loadSuperAdminData = loadSuperAdminData;
window.showCreateAdminModal = showCreateAdminModal;
window.createNewAdmin = createNewAdmin;
window.toggleAdmin = toggleAdmin;
window.deleteAdmin = deleteAdmin;
window.viewAdmin = viewAdmin;
window.viewUser = viewUser;
window.assignUserToAdmin = assignUserToAdmin;

/* Admin Dashboard Functions */
async function loadAdminUsersView() {
    try {
        const result = await adminModule.getAssignedUsers();
        if (!result.success) throw new Error(result.error);

        const tbody = document.getElementById('admin-users-list');
        tbody.innerHTML = '';

        const users = result.users || {};

        if (Object.keys(users).length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center">No users found. Create one to get started.</td></tr>';
            return;
        }

        Object.entries(users).forEach(([userId, user]) => {
            const statusClass = user.enabled !== false ? 'success' : 'secondary';
            const statusText = user.enabled !== false ? 'Active' : 'Disabled';
            const deviceCount = user.devices ? Object.keys(user.devices).length : 0;
            const isEnabled = user.enabled !== false;

            const row = `
                <tr>
                    <td>${user.name || 'N/A'}</td>
                    <td>${user.email || 'N/A'}</td>
                    <td><span class="badge bg-${statusClass}">${statusText}</span></td>
                    <td>${deviceCount}</td>
                    <td>
                        <button class="btn btn-sm btn-outline-info" onclick="showUserDevicesModal('${userId}', '${user.name || 'User'}')"><i class="fas fa-microchip"></i> Nodes</button>
                        <button class="btn btn-sm btn-outline-primary" onclick="performEditUserPrompt('${userId}', '${user.name || ''}')"><i class="fas fa-edit"></i></button>
                        <button class="btn btn-sm btn-outline-warning" onclick="performToggleUserStatus('${userId}', ${isEnabled})">
                            <i class="fas ${isEnabled ? 'fa-ban' : 'fa-check'}"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" onclick="performDeleteUser('${userId}')"><i class="fas fa-trash"></i></button>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        });

    } catch (error) {
        showNotification('Failed to load users: ' + error.message, 'error');
    }
}

function showCreateUserModal() {
    const modal = new bootstrap.Modal(document.getElementById('createUserModal'));
    modal.show();
}

async function performCreateUser() {
    const name = document.getElementById('user-create-name').value;
    const email = document.getElementById('user-create-email').value;
    const password = document.getElementById('user-create-password').value;

    if (!name || !email || !password) {
        showNotification('Please fill all fields', 'error');
        return;
    }

    const btn = event.target;
    const originalContent = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    btn.disabled = true;

    try {
        const result = await adminModule.createUser({ name, email, password });
        if (result.success) {
            showNotification('User created successfully', 'success');
            const modalEl = document.getElementById('createUserModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            document.getElementById('createUserForm').reset();
            loadAdminUsersView();
        } else {
            showNotification('Failed to create user: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Error: ' + error.message, 'error');
    } finally {
        btn.innerHTML = originalContent;
        btn.disabled = false;
    }
}

async function performToggleUserStatus(userId, currentStatus) {
    if (!confirm(`Are you sure you want to ${currentStatus ? 'disable' : 'enable'} this user?`)) return;

    try {
        const result = currentStatus
            ? await adminModule.disableUser(userId)
            : await adminModule.enableUser(userId);

        if (result.success) {
            showNotification('User status updated', 'success');
            loadAdminUsersView();
        } else {
            showNotification('Failed: ' + result.error, 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function performDeleteUser(userId) {
    if (!confirm('Are you sure you want to delete this user? This cannot be undone.')) return;

    try {
        const result = await adminModule.removeUser(userId);
        if (result.success) {
            showNotification('User deleted', 'success');
            loadAdminUsersView();
        } else {
            showNotification('Failed: ' + result.error, 'error');
        }
    } catch (e) {
        showNotification('Error: ' + e.message, 'error');
    }
}

async function performEditUserPrompt(userId, currentName) {
    const newName = prompt("Enter new name for user:", currentName);
    if (newName && newName !== currentName) {
        try {
            const result = await adminModule.updateUser(userId, { name: newName });
            if (result.success) {
                showNotification('User updated', 'success');
                loadAdminUsersView();
            } else {
                showNotification('Failed: ' + result.error, 'error');
            }
        } catch (e) {
            showNotification('Error: ' + e.message, 'error');
        }
    }
}

// Export Admin Functions
window.loadAdminUsersView = loadAdminUsersView;
window.showCreateUserModal = showCreateUserModal;
window.performCreateUser = performCreateUser;
window.performToggleUserStatus = performToggleUserStatus;
window.performDeleteUser = performDeleteUser;
window.performEditUserPrompt = performEditUserPrompt;

/* User Device Management */
let currentManagingUserId = null;

function showUserDevicesModal(userId, userName) {
    currentManagingUserId = userId;
    document.getElementById('user-devices-username').textContent = userName;
    document.getElementById('assign-device-id').value = '';
    loadUserDevicesList(userId);
    const modal = new bootstrap.Modal(document.getElementById('userDevicesModal'));
    modal.show();
}

async function loadUserDevicesList(userId) {
    const tbody = document.getElementById('user-devices-list');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

    try {
        // We use adminModule to get user data which includes devices
        const result = await adminModule.getAssignedUsers();
        if (result.success && result.users && result.users[userId]) {
            const user = result.users[userId];
            const devices = user.devices || {};

            tbody.innerHTML = '';

            if (Object.keys(devices).length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No devices assigned</td></tr>';
                return;
            }

            // For each device ID, we ideally want nickname/status. 
            // AdminModule doesn't fetch device details by default.
            // We can try fetching device details or just show ID.
            // For better UX, let's fetch basic details if possible.

            for (const deviceId of Object.keys(devices)) {
                // Fetch device info using deviceModule
                const devResult = await deviceModule.getDeviceCreationInfo(deviceId);
                const nickname = devResult.success ? devResult.info.nickname : 'Unknown';
                // We can't easily get online status without more calls, so we skip or assume active if assigned.
                // deviceModule.getDeviceHealthStatus(deviceId) could work.

                const row = `
                    <tr>
                        <td>${deviceId}</td>
                        <td>${nickname}</td>
                        <td><span class="badge bg-secondary">Assigned</span></td>
                        <td>
                            <button class="btn btn-sm btn-danger" onclick="performRemoveDeviceFromUser('${userId}', '${deviceId}')">
                                <i class="fas fa-unlink"></i> Remove
                            </button>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }

        } else {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">User not found</td></tr>';
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger">Error: ${error.message}</td></tr>`;
    }
}

async function performAssignDeviceToUser() {
    const deviceId = document.getElementById('assign-device-id').value.trim();
    if (!deviceId) return;

    if (!currentManagingUserId) {
        showNotification('No user selected', 'error');
        return;
    }

    const btn = event.target.closest('button');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    btn.disabled = true;

    try {
        const result = await deviceModule.grantDeviceVisibility(currentManagingUserId, deviceId);
        if (result.success) {
            showNotification('Device assigned successfully', 'success');
            document.getElementById('assign-device-id').value = '';
            loadUserDevicesList(currentManagingUserId);
            // Refresh main list to update count
            loadAdminUsersView();
            // Also refresh Dashboard devices if this admin now sees it
            loadDashboardData();
        } else {
            showNotification('Failed to assign: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Error: ' + error.message, 'error');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

async function performRemoveDeviceFromUser(userId, deviceId) {
    if (!confirm(`Unassign device ${deviceId} from this user?`)) return;

    try {
        const result = await deviceModule.revokeDeviceVisibility(userId, deviceId);
        if (result.success) {
            showNotification('Device unassigned', 'success');
            loadUserDevicesList(userId);
            loadAdminUsersView();
            loadDashboardData();
        } else {
            showNotification('Failed to remove: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Error: ' + error.message, 'error');
    }
}

window.showUserDevicesModal = showUserDevicesModal;
window.performAssignDeviceToUser = performAssignDeviceToUser;
window.performRemoveDeviceFromUser = performRemoveDeviceFromUser;

/* Device Management */
let pendingAssignUserId = null;

function showAddDeviceModal(assignToUserId = null) {
    pendingAssignUserId = assignToUserId;
    document.getElementById('addDeviceForm').reset();

    // Update modal title to reflect context
    const titleEl = document.querySelector('#addDeviceModal .modal-title');
    if (assignToUserId) {
        titleEl.textContent = 'Add & Assign New Device';
    } else {
        titleEl.textContent = 'Add New Device';
    }

    const modal = new bootstrap.Modal(document.getElementById('addDeviceModal'));
    modal.show();
}

function showAddDeviceForCurrentUser() {
    if (currentManagingUserId) {
        showAddDeviceModal(currentManagingUserId);
    }
}

async function performAddDevice() {
    const deviceId = document.getElementById('device-id-input').value.trim();
    const nickname = document.getElementById('device-nickname-input').value.trim();
    const interval = parseInt(document.getElementById('device-interval-input').value);

    if (!deviceId) {
        showNotification('Device ID is required', 'error');
        return;
    }

    if (!deviceId.startsWith('ESP_')) {
        showNotification('Device ID must start with ESP_', 'error');
        return;
    }

    const btn = event.target;
    // Check if event.target is button or icon inside
    const buttonEl = btn.closest('button') || btn;
    const originalText = buttonEl.innerHTML;
    buttonEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';
    buttonEl.disabled = true;

    try {
        const result = await deviceModule.createDevice(deviceId, { nickname, interval });
        if (result.success) {
            showNotification('Device created successfully', 'success');

            // Auto-assign if pending user
            if (pendingAssignUserId) {
                const assignResult = await deviceModule.grantDeviceVisibility(pendingAssignUserId, deviceId);
                if (assignResult.success) {
                    showNotification(`Device assigned to user`, 'success');
                    // Refresh User Devices List if open
                    if (currentManagingUserId === pendingAssignUserId) {
                        loadUserDevicesList(currentManagingUserId);
                    }
                } else {
                    showNotification('Device created but failed to assign: ' + assignResult.error, 'warning');
                }
            }

            const modalEl = document.getElementById('addDeviceModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();

            if (!pendingAssignUserId) {
                showNotification('Device added. Please assign it to a user to see data.', 'info');
            }

            // Try to refresh devices view if applicable
            if (document.getElementById('devices-view').style.display !== 'none') {
                if (typeof loadDevicesView === 'function') {
                    loadDevicesView(); // Hypothetical
                } else {
                    loadViewData('devices');
                }
            }

            // Refresh Admin Users View (device usage counts might change)
            if (document.getElementById('admin-users-view').style.display !== 'none') {
                loadAdminUsersView();
            }

        } else {
            showNotification('Failed to create device: ' + result.error, 'error');
        }
    } catch (error) {
        showNotification('Error: ' + error.message, 'error');
    } finally {
        buttonEl.innerHTML = originalText;
        buttonEl.disabled = false;
        if (!document.getElementById('addDeviceModal').classList.contains('show')) {
            pendingAssignUserId = null; // Reset if modal closed (though strictly happen before)
        }
    }
}

window.showAddDeviceModal = showAddDeviceModal;
window.showAddDeviceForCurrentUser = showAddDeviceForCurrentUser;
window.performAddDevice = performAddDevice;

/* Web Serial Integration */
async function scanDeviceID() {
    if (!navigator.serial) {
        showNotification('Web Serial API not supported in this browser. Please use Chrome or Edge.', 'error');
        return;
    }

    let port;
    let reader;
    let readableStreamClosed;
    let writer;
    let writableStreamClosed;

    try {
        port = await navigator.serial.requestPort();
        await port.open({ baudRate: 115200 });

        const textDecoder = new TextDecoderStream();
        readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
        reader = textDecoder.readable.getReader();

        // Setup writer to send commands (e.g. to wake up CLI)
        const textEncoder = new TextEncoderStream();
        writableStreamClosed = textEncoder.readable.pipeTo(port.writable);
        writer = textEncoder.writable.getWriter();

        // Clear and show log
        const logArea = document.getElementById('serial-output-log');
        logArea.value = 'Connecting...\n';

        showNotification('Connected. listening... (Sending wake symbol)', 'info');

        // Send valid newline to hopefully get a prompt or output
        await writer.write('\r\n');

        const startTime = Date.now();

        let buffer = '';
        let foundId = null;

        while (true) {
            // Check timeout
            if (Date.now() - startTime > 15000) {
                break;
            }

            const { value, done } = await Promise.race([
                reader.read(),
                new Promise(resolve => setTimeout(() => resolve({ value: null, done: true, timeout: true }), 15100))
            ]);

            if (done) break;

            if (value) {
                buffer += value;
                // Append to log
                logArea.value += value;
                logArea.scrollTop = logArea.scrollHeight;

                // 1. Look for explicit "ESP_XXXXXX" pattern
                const espMatch = buffer.match(/(ESP_[A-F0-9_]{4,20})/i);
                if (espMatch) {
                    foundId = espMatch[1];
                    showNotification('Found explicit Device ID!', 'success');
                    break;
                }

                // 2. Look for MAC Address (AA:BB:CC:11:22:33)
                const macMatch = buffer.match(/([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})/);
                if (macMatch) {
                    const rawMac = macMatch[0].replace(/[:-]/g, '').toUpperCase();
                    foundId = `ESP_${rawMac}`;
                    showNotification('Found MAC Address, converted to Device ID.', 'success');
                    break;
                }
            }
        }

        if (foundId) {
            document.getElementById('device-id-input').value = foundId;
            showNotification(`Device ID found: ${foundId}`, 'success');
        } else {
            showNotification('Device ID not found in logs.', 'warning');
            logArea.value += '\n[Timeout] No ID found.\nEnsure your device firmware prints the ID or MAC on boot.';
        }

    } catch (error) {
        console.error('Serial Error:', error);
        showNotification('Serial Error: ' + error.message, 'error');
    } finally {
        if (reader) {
            try {
                await reader.cancel();
            } catch (e) { /* ignore */ }
        }
        if (writer) {
            try {
                await writer.close();
            } catch (e) { /* ignore */ }
        }
        if (readableStreamClosed) {
            try {
                await readableStreamClosed.catch(() => { });
            } catch (e) { /* ignore */ }
        }
        if (writableStreamClosed) {
            try {
                await writableStreamClosed.catch(() => { });
            } catch (e) { /* ignore */ }
        }
        if (port) {
            try {
                await port.close();
            } catch (e) { /* ignore */ }
        }
    }
}
window.scanDeviceID = scanDeviceID;

/* Web Flasher Integration */
async function flashAndScan() {
    const statusText = document.getElementById('flash-status');
    const progressBar = document.getElementById('flash-progress-bar');
    const progressContainer = document.getElementById('flash-progress-container');

    progressContainer.style.display = 'block';
    progressBar.style.width = '0%';
    progressBar.classList.remove('bg-success', 'bg-danger');
    progressBar.classList.add('progress-bar-animated');
    statusText.textContent = 'Fetching helper firmware...';

    try {
        // Automatically fetch the binary file from the server
        const response = await fetch('./esp32_id_helper.ino.bin');
        if (!response.ok) {
            throw new Error('Could not download esp32_id_helper.ino.bin. Ensure it is in the project folder.');
        }

        const fileBuffer = await response.arrayBuffer();
        await performFlash(fileBuffer);
    } catch (error) {
        console.error('Fetch Error:', error);
        statusText.textContent = 'Error: ' + error.message;
        progressBar.classList.remove('progress-bar-animated');
        progressBar.classList.add('bg-danger');
        showNotification(error.message, 'error');
    }
}

async function performFlash(fileBuffer) {
    if (typeof esptooljs === 'undefined') {
        showNotification('The flasher library (esptool-js) failed to load. Please check your internet connection or disable adblockers and refresh the page.', 'error');
        return;
    }

    const progressContainer = document.getElementById('flash-progress-container');
    const progressBar = document.getElementById('flash-progress-bar');
    const statusText = document.getElementById('flash-status');

    progressContainer.style.display = 'block';
    progressBar.style.width = '0%';
    progressBar.classList.remove('bg-success', 'bg-danger');
    progressBar.classList.add('progress-bar-animated');
    statusText.textContent = 'Connecting...';

    let transport;
    let esploader;

    try {
        const device = await navigator.serial.requestPort({});
        transport = new esptooljs.Transport(device);
        esploader = new esptooljs.ESPLoader(transport, 115200, null);

        statusText.textContent = 'Syncing...';
        await esploader.main_fn();

        statusText.textContent = 'Erasing and Flashing...';

        const fileArray = new Uint8Array(fileBuffer);

        // Structure for esptool-js v0.5+
        const fileData = [
            {
                data: fileArray,
                address: 0x10000 // Default offset for ESP32 app partition
            }
        ];

        await esploader.write_flash(
            fileData,
            "keep",
            undefined,
            "keep",
            "keep",
            (progress) => {
                const percent = Math.round(progress);
                progressBar.style.width = `${percent}%`;
                statusText.textContent = `Flashing: ${percent}%`;
            }
        );

        statusText.textContent = 'Flash Successful! Resetting...';
        progressBar.style.width = '100%';
        progressBar.classList.remove('progress-bar-animated');
        progressBar.classList.add('bg-success');

        // Reset device
        await esploader.hard_reset();

        // Give time to boot and release port
        statusText.textContent = 'Finished. Starting detector in 2s...';

        // Proper cleanup of esptool transport
        await transport.disconnect();

        setTimeout(() => {
            scanDeviceID();
        }, 2000);

    } catch (error) {
        console.error('Flash Error:', error);
        statusText.textContent = 'Flash Failed: ' + error.message;
        progressBar.classList.remove('progress-bar-animated');
        progressBar.classList.add('bg-danger');
        showNotification('Flash Failed: ' + error.message, 'error');

        if (transport) {
            try { await transport.disconnect(); } catch (e) { }
        }
    }
}

window.flashAndScan = flashAndScan;