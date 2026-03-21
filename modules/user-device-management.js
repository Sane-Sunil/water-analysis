(function () {
    // Scoped to avoid conflicts with device-management.js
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

        const userId = currentManagingUserId;
        if (!userId) {
            showNotification('No user selected', 'error');
            return;
        }

        const btn = event.target.closest('button');
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        btn.disabled = true;

        try {
            const result = await deviceModule.grantDeviceVisibility(userId, deviceId);
            if (result.success) {
                showNotification('Device assigned successfully', 'success');
                document.getElementById('assign-device-id').value = '';
                loadUserDevicesList(userId);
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

    // Export functions to window
    window.showUserDevicesModal = showUserDevicesModal;
    window.loadUserDevicesList = loadUserDevicesList;
    window.performAssignDeviceToUser = performAssignDeviceToUser;
    window.performRemoveDeviceFromUser = performRemoveDeviceFromUser;
})();
