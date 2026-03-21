// Redundant import removed to prevent circular dependency
// import { dataVizModule } from '../app.js';
// Chart functions are available via window (loaded from charts.js)

// Helper to get current user from Firebase
function getCurrentUser() {
    return firebase.auth().currentUser;
}

export async function loadUserData() {
    const currentUser = getCurrentUser();
    if (!currentUser) return;

    // Update user info in sidebar
    document.getElementById('user-name').textContent = currentUser.displayName || 'User';

    const userRole = await getUserRole();
    document.getElementById('user-role').textContent = userRole || 'User';

    // Show/hide superadmin navigation
    if (userRole === 'superadmin') {
        document.getElementById('superadmin-nav').style.display = 'block';
        document.getElementById('admin-users-nav').style.display = 'none';
        document.getElementById('devices-nav').style.display = 'block';
        document.getElementById('settings-nav').style.display = 'block';
    } else if (userRole === 'admin') {
        document.getElementById('superadmin-nav').style.display = 'none';
        document.getElementById('admin-users-nav').style.display = 'block';
        document.getElementById('devices-nav').style.display = 'block';
        document.getElementById('settings-nav').style.display = 'block';
    } else {
        document.getElementById('superadmin-nav').style.display = 'none';
        document.getElementById('admin-users-nav').style.display = 'none';
        document.getElementById('devices-nav').style.display = 'none';
        document.getElementById('settings-nav').style.display = 'none';
    }

    // Load dashboard data
    await loadDashboardData();
}

export async function getUserRole() {
    try {
        const currentUser = getCurrentUser();
        if (!currentUser) return 'user';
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

export async function loadDashboardData() {
    try {
        // Get devices overview
        const overviewResult = await dataVizModule.getAllDevicesOverview();
        if (overviewResult.success) {
            updateDashboardStats(overviewResult.overview);
            renderDeviceCards(overviewResult.overview.deviceSummaries);
        }

        // Initialize charts
        window.initializeCharts();

        // Load recent data for charts
        await window.loadChartData();

    } catch (error) {
        console.error('Failed to load dashboard data:', error);
    }
}

export function updateDashboardStats(overview) {
    document.getElementById('total-devices').textContent = overview.totalDevices;
    document.getElementById('healthy-devices').textContent = overview.healthyDevices;
    document.getElementById('warning-devices').textContent = overview.warningDevices || 0;
    document.getElementById('critical-devices').textContent = overview.criticalDevices;
}

export function renderDeviceCards(devices) {
    const grid = document.getElementById('devices-grid');
    grid.innerHTML = '';

    devices.forEach(device => {
        const card = createDeviceCard(device);
        grid.innerHTML += card;
    });
}

export function createDeviceCard(device) {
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
                    </div>
                </div>
            </div>
        </div>
    `;
}

export function getStatusClass(status) {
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

export function formatTimestamp(timestamp) {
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

window.loadUserData = loadUserData;
window.getUserRole = getUserRole;
window.loadDashboardData = loadDashboardData;
window.updateDashboardStats = updateDashboardStats;
window.renderDeviceCards = renderDeviceCards;
window.createDeviceCard = createDeviceCard;
window.getStatusClass = getStatusClass;
window.formatTimestamp = formatTimestamp;
