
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
    window.currentView = viewName;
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

// Stub for loadAdminUsersView - to be implemented in admin.js
async function loadAdminUsersView() {
    console.log('Loading admin users view...');
    const tbody = document.getElementById('admin-users-list');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center">Loading users...</td></tr>';

    try {
        if (!window.adminModule) {
            console.error('[loadAdminUsersView] CRITICAL: window.adminModule is missing!');
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger">System error: Admin module not loaded.</td></tr>';
            return;
        }

        if (!window.adminModule.auth.getCurrentUser() || !window.adminModule.auth.getUserRole()) {
            console.log('[loadAdminUsersView] Waiting for auth/role ready...');
            setTimeout(loadAdminUsersView, 1000);
            return;
        }

        const result = await adminModule.getAssignedUsers();
        if (result.success) {
            tbody.innerHTML = '';

            if (Object.keys(result.users).length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No users found. Click "Add User" to create one.</td></tr>';
                return;
            }

            for (const [userId, userData] of Object.entries(result.users)) {
                const deviceCount = Object.keys(userData.devices || {}).length;
                const status = userData.enabled !== false ? 'Active' : 'Disabled';
                const statusClass = userData.enabled !== false ? 'success' : 'secondary';

                const row = `
                    <tr>
                        <td>${userData.name || 'Unknown'}</td>
                        <td>${userData.email || 'N/A'}</td>
                        <td><span class="badge bg-${statusClass}">${status}</span></td>
                        <td>${deviceCount}</td>
                        <td>
                            <button class="btn btn-sm btn-primary" onclick="showUserDevicesModal('${userId}', '${userData.name}')">
                                <i class="fas fa-cog"></i> Manage Devices
                            </button>
                        </td>
                    </tr>
                `;
                tbody.innerHTML += row;
            }
        } else {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger">Error: ${result.error}</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading admin users:', error);
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger">Error: ${error.message}</td></tr>`;
    }
}
// Show create user modal
function showCreateUserModal() {
    // Clear form
    document.getElementById('user-create-name').value = '';
    document.getElementById('user-create-email').value = '';
    document.getElementById('user-create-password').value = '';

    // Show modal
    const modal = new bootstrap.Modal(document.getElementById('createUserModal'));
    modal.show();
}

// Perform create user action
async function performCreateUser() {
    const name = document.getElementById('user-create-name').value.trim();
    const email = document.getElementById('user-create-email').value.trim();
    const password = document.getElementById('user-create-password').value;

    if (!name || !email || !password) {
        showNotification('Please fill in all fields', 'error');
        return;
    }

    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }

    const btn = event.target;
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    btn.disabled = true;

    try {
        const result = await adminModule.createUser({ name, email, password });

        if (result.success) {
            showNotification('User created successfully!', 'success');

            // Close modal
            const modal = bootstrap.Modal.getInstance(document.getElementById('createUserModal'));
            modal.hide();

            // Refresh user list
            await loadAdminUsersView();
        } else {
            showNotification('Failed to create user: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error creating user:', error);
        showNotification('Error: ' + error.message, 'error');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

// Export functions to window for global access
window.showView = showView;
window.loadViewData = loadViewData;
window.loadAdminUsersView = loadAdminUsersView;
window.runAdminDiagnostics = async function () {
    console.log('--- ADMIN DIAGNOSTICS ---');
    const uid = firebase.auth().currentUser?.uid;
    console.log('My UID:', uid);
    if (!uid) return;

    try {
        const adminSnap = await firebase.database().ref(`/admins/${uid}`).once('value');
        console.log(`Path /admins/${uid} exists:`, adminSnap.exists());
        if (adminSnap.exists()) {
            console.log('Admin Data:', adminSnap.val());
            const usersIds = adminSnap.val().users ? Object.keys(adminSnap.val().users) : [];
            console.log('Assigned Users IDs:', usersIds);
        }

        const userSnap = await firebase.database().ref(`/users/${uid}`).once('value');
        console.log(`Path /users/${uid} exists:`, userSnap.exists());
        if (userSnap.exists()) {
            console.log('User Record Role:', userSnap.val().role);
        }

        const devicesSnap = await firebase.database().ref('/devices').once('value');
        if (devicesSnap.exists()) {
            const myDevices = Object.entries(devicesSnap.val()).filter(([id, data]) => data.created_by === uid);
            console.log('Devices Created by Me:', myDevices.map(d => d[0]));
        }
    } catch (e) {
        console.error('Diagnostics failed:', e);
    }
    console.log('-------------------------');
    alert('Diagnostics printed to console (F12). Please check and share the results.');
};
window.showCreateUserModal = showCreateUserModal;
window.performCreateUser = performCreateUser;
