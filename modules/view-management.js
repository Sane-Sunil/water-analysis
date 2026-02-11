export function showView(viewName) {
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

export async function loadViewData(viewName) {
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

export async function loadDevicesTable() {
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

export function createDeviceTableRow(device) {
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

export async function loadAnalyticsCharts() {
    // Initialize analytics charts
    initializeAnalyticsCharts();
    await loadAnalyticsData();
}

export async function loadAlerts() {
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

export function renderAlerts(alerts) {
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
