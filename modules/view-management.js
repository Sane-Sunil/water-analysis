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
        case 'settings':
            await loadSettings();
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
                    <button class="btn btn-outline-secondary" onclick="showEditDeviceModal('${device.deviceId}')">
                        <i class="fas fa-edit"></i>
                    </button>
                </div>
            </td>
        </tr>
    `;
}

async function loadAnalyticsCharts() {
    // Clear history for fresh start
    analyticsHistory.labels = [];
    analyticsHistory.phData = [];
    analyticsHistory.tdsData = [];
    analyticsHistory.turbidityData = [];
    
    // Initialize analytics charts
    window.initializeAnalyticsCharts(true);
    
    // Small delay then load initial data
    await new Promise(resolve => setTimeout(resolve, 200));
    await window.loadAnalyticsData();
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

    // Update notification badge
    const badge = document.getElementById('notification-badge');
    if (badge) {
        if (alerts && alerts.length > 0) {
            badge.textContent = alerts.length;
            badge.style.display = '';
        } else {
            badge.style.display = 'none';
        }
    }

    if (!alerts || alerts.length === 0) {
        alertsList.innerHTML = `
            <div class="text-center py-5">
                <i class="fas fa-check-circle fa-3x text-success mb-3"></i>
                <h5>No Active Alerts</h5>
                <p class="text-muted">All devices are within normal operating ranges.</p>
            </div>
        `;
        return;
    }

    alertsList.innerHTML = '';
    alerts.forEach(alert => {
        const type = alert.type || 'warning';
        const card = document.createElement('div');
        card.className = `alert alert-${type} d-flex align-items-center mb-3`;
        card.role = 'alert';
        card.innerHTML = `
            <div class="me-3">
                <i class="fas fa-${type === 'danger' ? 'exclamation-circle' : 'exclamation-triangle'} fa-lg"></i>
            </div>
            <div class="flex-grow-1">
                <div class="d-flex justify-content-between">
                    <strong>${alert.deviceName || 'Device'}</strong>
                    <small class="text-muted">${alert.deviceId}</small>
                </div>
                <div>${alert.message}</div>
            </div>
            <div class="ms-3">
                <button class="btn btn-sm btn-outline-${type}" onclick="viewDeviceDetails('${alert.deviceId}')">
                    Inspect
                </button>
            </div>
        `;
        alertsList.appendChild(card);
    });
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
                const isEnabled = userData.enabled !== false;
                const status = isEnabled ? 'Active' : 'Disabled';
                const statusClass = isEnabled ? 'success' : 'secondary';
                const toggleAction = isEnabled ? 'Disable' : 'Enable';
                const toggleIcon = isEnabled ? 'fa-ban' : 'fa-check-circle';

                const row = `
                    <tr>
                        <td>${userData.name || 'Unknown'}</td>
                        <td>${userData.email || 'N/A'}</td>
                        <td><span class="badge bg-${statusClass}">${status}</span></td>
                        <td>${deviceCount}</td>
                        <td>
                            <div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" onclick="viewUserProfile('${userId}')" title="View Profile">
                                    <i class="fas fa-user"></i>
                                </button>
                                <button class="btn btn-outline-info" onclick="editUser('${userId}')" title="Edit Name">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="btn btn-outline-warning" onclick="toggleUserStatus('${userId}', ${isEnabled})" title="${toggleAction}">
                                    <i class="fas ${toggleIcon}"></i>
                                </button>
                                <button class="btn btn-outline-success" onclick="showUserDevicesModal('${userId}', '${userData.name}')" title="Manage Devices">
                                    <i class="fas fa-microchip"></i>
                                </button>
                                <button class="btn btn-outline-danger" onclick="deleteUser('${userId}')" title="Delete User">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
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

// ─── Settings ────────────────────────────────────────────────────────────────
async function loadSettings() {
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) return;
    try {
        const snap = await firebase.database().ref(`/settings/${uid}`).once('value');
        if (snap.exists()) {
            const s = snap.val();
            const setVal = (id, val) => { const el = document.getElementById(id); if (el) { el.tagName === 'INPUT' && el.type === 'checkbox' ? (el.checked = val) : (el.value = val); } };
            setVal('setting-ph-min', s.phMin ?? 6.5);
            setVal('setting-ph-max', s.phMax ?? 8.5);
            setVal('setting-tds-max', s.tdsMax ?? 1000);
            setVal('setting-turbidity-max', s.turbidityMax ?? 5.0);
            setVal('email-notifications', s.emailNotifications ?? true);
            setVal('sms-notifications', s.smsNotifications ?? false);
            setVal('alert-thresholds', s.alertThresholds ?? true);
        }
    } catch (e) {
        console.error('Failed to load settings:', e);
    }
}

async function saveSettings() {
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) { showNotification('Not signed in', 'error'); return; }

    const getNum = (id) => parseFloat(document.getElementById(id)?.value) || 0;
    const getChk = (id) => document.getElementById(id)?.checked ?? false;

    const settings = {
        phMin: getNum('setting-ph-min'),
        phMax: getNum('setting-ph-max'),
        tdsMax: getNum('setting-tds-max'),
        turbidityMax: getNum('setting-turbidity-max'),
        emailNotifications: getChk('email-notifications'),
        smsNotifications: getChk('sms-notifications'),
        alertThresholds: getChk('alert-thresholds'),
        updatedAt: firebase.database.ServerValue.TIMESTAMP
    };

    try {
        await firebase.database().ref(`/settings/${uid}`).set(settings);
        showNotification('Settings saved successfully', 'success');
    } catch (e) {
        console.error('Failed to save settings:', e);
        showNotification('Failed to save settings: ' + e.message, 'error');
    }
}

window.saveSettings = saveSettings;
window.loadSettings = loadSettings;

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

window.viewDeviceDetails = async function (deviceId) {
    try {
        const modal = new bootstrap.Modal(document.getElementById('deviceDetailModal'));
        document.getElementById('detail-device-id').textContent = deviceId;
        modal.show();

        const result = await dataVizModule.getDeviceDashboard(deviceId);
        if (result.success) {
            const d = result.dashboard;

            // Basic Info
            document.getElementById('info-nickname').textContent = d.metadata?.details?.nickname || d.metadata?.nickname || '---';
            document.getElementById('info-mac').textContent = d.metadata?.details?.mac || d.metadata?.mac || '---';
            document.getElementById('info-interval').textContent = (d.metadata?.details?.interval || d.metadata?.interval || '---') + ' mins';

            // Latest Data
            if (d.latestData) {
                document.getElementById('detail-ph-value').textContent = d.latestData.ph.toFixed(1);
                document.getElementById('detail-tds-value').textContent = d.latestData.tds;
                document.getElementById('detail-turbidity-value').textContent = d.latestData.turbidity.toFixed(1);

                document.getElementById('detail-last-update').textContent = formatTimestamp(d.latestData.timestamp);

                const statusClass = getStatusClass(d.status);
                const badge = document.getElementById('detail-status-badge');
                badge.className = `badge bg-${statusClass.split('-')[1]}`;
                badge.textContent = d.status.toUpperCase();
            }

            // Controls
            const toggleBtn = document.getElementById('detail-toggle-btn');
            const isActive = d.control?.esp_send === true;
            toggleBtn.className = isActive ? 'btn btn-danger' : 'btn btn-success';
            toggleBtn.textContent = isActive ? 'Turn OFF Feed' : 'Turn ON Feed';
            toggleBtn.onclick = () => window.toggleDeviceFromDetail(deviceId);
        }
    } catch (error) {
        console.error('Failed to view device details:', error);
        showNotification('Error loading device details', 'error');
    }
};

window.toggleDeviceFromDetail = async function (deviceId) {
    await toggleDevice(deviceId);
    await window.viewDeviceDetails(deviceId); // Refresh modal
};

window.showEditDeviceModal = async function (deviceId) {
    try {
        const snap = await firebase.database().ref(`/devices/${deviceId}`).once('value');
        if (snap.exists()) {
            const data = snap.val();
            document.getElementById('edit-device-id').value = deviceId;
            document.getElementById('edit-display-id').value = deviceId;
            document.getElementById('edit-nickname').value = data.details?.nickname || '';
            document.getElementById('edit-interval').value = data.control?.interval || 2;
        }
        const modal = new bootstrap.Modal(document.getElementById('editDeviceModal'));
        modal.show();
    } catch (error) {
        console.error('Failed to open edit modal:', error);
        showNotification('Error loading device details', 'error');
    }
};

window.performEditDevice = async function () {
    const deviceId = document.getElementById('edit-device-id').value;
    const nickname = document.getElementById('edit-nickname').value.trim();
    const interval = parseInt(document.getElementById('edit-interval').value);

    if (!deviceId) return;

    try {
        await firebase.database().ref(`/devices/${deviceId}/details`).update({ nickname });
        await firebase.database().ref(`/devices/${deviceId}/control`).update({ interval });

        bootstrap.Modal.getInstance(document.getElementById('editDeviceModal')).hide();
        showNotification('Device updated successfully', 'success');
        await loadDevicesTable();
    } catch (error) {
        console.error('Failed to update device:', error);
        showNotification('Update failed: ' + error.message, 'error');
    }
};

window.viewUserProfile = async function (userId) {
    try {
        const result = await firebase.database().ref(`/users/${userId}`).once('value');
        if (result.exists()) {
            const user = result.val();
            document.getElementById('profile-user-name').textContent = user.name || '---';
            document.getElementById('profile-user-email').textContent = user.email || '---';
            document.getElementById('profile-user-role').textContent = (user.role || 'user').toUpperCase();
            document.getElementById('profile-devices-count').textContent = Object.keys(user.devices || {}).length;

            const statusLabel = document.getElementById('profile-status');
            const isEnabled = user.enabled !== false;
            statusLabel.textContent = isEnabled ? 'Enabled' : 'Disabled';
            statusLabel.className = isEnabled ? 'mb-0 text-success' : 'mb-0 text-danger';

            const modal = new bootstrap.Modal(document.getElementById('userProfileModal'));
            modal.show();
        }
    } catch (error) {
        console.error('Failed to view user profile:', error);
    }
};

window.editUser = async function (userId) {
    try {
        const result = await firebase.database().ref(`/users/${userId}`).once('value');
        if (result.exists()) {
            const user = result.val();
            document.getElementById('edit-user-id').value = userId;
            document.getElementById('edit-user-name').value = user.name || '';
            document.getElementById('edit-user-email').value = user.email || '';

            const modal = new bootstrap.Modal(document.getElementById('editUserModal'));
            modal.show();
        }
    } catch (error) {
        console.error('Failed to open edit user modal:', error);
    }
};

window.performUpdateUser = async function () {
    const userId = document.getElementById('edit-user-id').value;
    const name = document.getElementById('edit-user-name').value;

    try {
        showNotification('Updating user...', 'info');
        await adminModule.updateUser(userId, { name });

        bootstrap.Modal.getInstance(document.getElementById('editUserModal')).hide();
        showNotification('User updated successfully', 'success');
        await loadAdminUsersView();
    } catch (error) {
        console.error('Failed to update user:', error);
        showNotification('Update failed: ' + error.message, 'error');
    }
};

window.toggleUserStatus = async function (userId, currentlyEnabled) {
    const action = currentlyEnabled ? 'disable' : 'enable';
    if (!confirm(`Are you sure you want to ${action} this user?`)) return;

    try {
        showNotification(`${currentlyEnabled ? 'Disabling' : 'Enabling'} user...`, 'info');
        if (currentlyEnabled) {
            await adminModule.disableUser(userId);
        } else {
            await adminModule.enableUser(userId);
        }
        showNotification(`User ${currentlyEnabled ? 'disabled' : 'enabled'} successfully`, 'success');
        await loadAdminUsersView();
    } catch (error) {
        console.error(`Failed to ${action} user:`, error);
        showNotification(`Failed to ${action} user`, 'error');
    }
};

window.deleteUser = async function (userId) {
    if (!confirm('CRITICAL: Are you sure you want to PERMANENTLY delete this user? This will also unassign all their devices.')) return;

    try {
        showNotification('Deleting user...', 'info');
        await adminModule.removeUser(userId);
        showNotification('User deleted permanentely', 'success');
        await loadAdminUsersView();
    } catch (error) {
        console.error('Failed to delete user:', error);
        showNotification('Delete failed: ' + error.message, 'error');
    }
};

window.showUserDevicesModal = async function (userId, userName) {
    try {
        document.getElementById('man-user-id').value = userId;
        document.getElementById('man-user-name').textContent = userName;

        const listContainer = document.getElementById('user-devices-checkbox-list');
        listContainer.innerHTML = '<div class="p-3 text-center text-muted">Loading available devices...</div>';

        const modal = new bootstrap.Modal(document.getElementById('userDevicesModal'));
        modal.show();

        // 1. Get all devices managed by this admin
        const overview = await dataVizModule.getAllDevicesOverview();
        // 2. Get devices already assigned to this user
        const userSnap = await firebase.database().ref(`/users/${userId}/devices`).once('value');
        const assignedDevices = userSnap.exists() ? Object.keys(userSnap.val()) : [];

        if (overview.success && overview.overview.deviceSummaries.length > 0) {
            listContainer.innerHTML = '';
            overview.overview.deviceSummaries.forEach(device => {
                const isAssigned = assignedDevices.includes(device.deviceId);
                const item = document.createElement('div');
                item.className = 'list-group-item';
                item.innerHTML = `
                    <div class="form-check">
                        <input class="form-check-input device-assign-check" type="checkbox" value="${device.deviceId}" id="check-${device.deviceId}" ${isAssigned ? 'checked' : ''}>
                        <label class="form-check-label w-100" for="check-${device.deviceId}">
                            <div class="d-flex justify-content-between">
                                <strong>${device.name}</strong>
                                <code class="small">${device.deviceId}</code>
                            </div>
                        </label>
                    </div>
                `;
                listContainer.appendChild(item);
            });
        } else {
            listContainer.innerHTML = '<div class="p-3 text-center text-warning">No devices available for assignment.</div>';
        }
    } catch (error) {
        console.error('Failed to open manage devices modal:', error);
    }
};

window.saveUserDeviceAssignments = async function () {
    const userId = document.getElementById('man-user-id').value;
    const checkboxes = document.querySelectorAll('.device-assign-check');

    try {
        showNotification('Saving assignments...', 'info');

        for (const cb of checkboxes) {
            const deviceId = cb.value;
            const shouldBeAssigned = cb.checked;

            // We use the AdminModule or SuperAdminModule logic for assignment
            // For now, minimal implementation using direct DB access (since AdminModule assignment logic might be in superadmin.js)
            if (shouldBeAssigned) {
                await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).set(true);
                await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).set(true);
            } else {
                await firebase.database().ref(`/users/${userId}/devices/${deviceId}`).remove();
                await firebase.database().ref(`/devices/${deviceId}/users/${userId}`).remove();
            }
        }

        bootstrap.Modal.getInstance(document.getElementById('userDevicesModal')).hide();
        showNotification('Assignments saved successfully', 'success');
        await loadAdminUsersView();
    } catch (error) {
        console.error('Failed to save assignments:', error);
        showNotification('Save failed', 'error');
    }
};
