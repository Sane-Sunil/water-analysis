// User Module
// Purpose: Personal data viewing and device access for User role

class UserModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  async getOwnDevices() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    const userDevicesSnapshot = await this.db.read(`/users/${currentUser.uid}/devices`);
    if (!userDevicesSnapshot.exists()) return { success: true, devices: {} };

    const deviceIds = Object.keys(userDevicesSnapshot.val());
    const devices = {};

    for (const deviceId of deviceIds) {
      if (!await this.permissions.canAccessDevice(deviceId)) continue;

      const deviceSnapshot = await this.db.read(`/devices/${deviceId}`);
      if (deviceSnapshot.exists()) {
        const deviceData = deviceSnapshot.val();
        devices[deviceId] = {
          details: deviceData.details || {},
          sensor_data: deviceData.sensor_data || {}
        };
      }
    }

    return { success: true, devices };
  }

  async getOwnWaterQualityData() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    const userDevices = await this.getOwnDevices();
    if (!userDevices.success) return userDevices;

    const allSensorData = {};
    for (const deviceId of Object.keys(userDevices.devices)) {
      const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
      if (sensorDataSnapshot.exists()) {
        allSensorData[deviceId] = sensorDataSnapshot.val();
      }
    }

    return { success: true, data: allSensorData };
  }

  async getDeviceDetails(deviceId) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    if (!await this.permissions.canAccessDevice(deviceId)) {
      return { success: false, error: 'Device access denied' };
    }

    const deviceSnapshot = await this.db.read(`/devices/${deviceId}`);
    if (!deviceSnapshot.exists()) {
      return { success: false, error: 'Device not found' };
    }

    const deviceData = deviceSnapshot.val();
    return {
      success: true,
      device: {
        details: deviceData.details || {},
        sensor_data: deviceData.sensor_data || {}
      }
    };
  }

  async getDeviceSensorData(deviceId) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    if (!await this.permissions.canViewDeviceData(deviceId)) {
      return { success: false, error: 'Data access denied' };
    }

    const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
    return sensorDataSnapshot.exists()
     ? { success: true, data: sensorDataSnapshot.val() }
      : { success: true, data: {} };
  }

  async getLatestDeviceData(deviceId) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    if (!await this.permissions.canViewDeviceData(deviceId)) {
      return { success: false, error: 'Data access denied' };
    }

    const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
    return sensorDataSnapshot.exists()
     ? { success: true, data: sensorDataSnapshot.val() }
      : { success: true, data: {} };
  }

  async listenToDeviceData(deviceId, callback) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return null;
    }

    if (!await this.permissions.canViewDeviceData(deviceId)) {
      return null;
    }

    return this.db.listen(`/devices/${deviceId}/sensor_data`, callback);
  }

  async stopListeningToDeviceData(deviceId) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return;
    }

    if (!await this.permissions.canViewDeviceData(deviceId)) {
      return;
    }

    this.db.stopListening(`/devices/${deviceId}/sensor_data`);
  }

  async getDeviceStats(deviceId) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole!== 'user') {
      return { success: false, error: 'Insufficient permissions' };
    }

    if (!await this.permissions.canViewDeviceData(deviceId)) {
      return { success: false, error: 'Data access denied' };
    }

    const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
    const controlSnapshot = await this.db.read(`/devices/${deviceId}/control`);

    const stats = {
      deviceId,
      isActive: false,
      lastUpdate: null,
      ph: 0,
      tds: 0,
      turbidity: 0,
      interval: 2
    };

    if (controlSnapshot.exists()) {
      const controlData = controlSnapshot.val();
      stats.isActive = controlData.esp_send === true;
      stats.interval = controlData.interval || 2;
    }

    if (sensorDataSnapshot.exists()) {
      const sensorData = sensorDataSnapshot.val();
      stats.ph = sensorData.ph || 0;
      stats.tds = sensorData.tds || 0;
      stats.turbidity = sensorData.turbidity || 0;
      stats.lastUpdate = sensorData.timestamp || null;
    }

    return { success: true, stats };
  }

  async showUserDevicesModal(userId, userName) {
    const modal = new bootstrap.Modal(document.getElementById('userDevicesModal'));
    modal.show();
    document.getElementById('user-devices-username').textContent = userName;
    document.getElementById('assign-device-id').value = '';
    await this.loadUserDevicesList(userId);
  }

  async loadUserDevicesList(userId) {
    const tbody = document.getElementById('user-devices-list');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

    try {
      const result = await adminModule.getAssignedUsers();
      if (result.success && result.users && result.users[userId]) {
        const user = result.users[userId];
        const devices = user.devices || {};

        tbody.innerHTML = '';

        if (Object.keys(devices).length === 0) {
          tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No devices assigned</td></tr>';
          return;
        }

        for (const deviceId of Object.keys(devices)) {
          const devResult = await deviceModule.getDeviceCreationInfo(deviceId);
          const nickname = devResult.success? devResult.info.nickname : 'Unknown';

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

  async performAssignDeviceToUser() {
    const deviceId = document.getElementById('assign-device-id').value.trim();
    if (!deviceId) return;

    const btn = event.target.closest('button');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    btn.disabled = true;

    try {
      const result = await deviceModule.grantDeviceVisibility(currentManagingUserId, deviceId);
      if (result.success) {
        showNotification('Device assigned successfully', 'success');
        document.getElementById('assign-device-id').value = '';
        await this.loadUserDevicesList(currentManagingUserId);
        loadAdminUsersView();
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

  async performRemoveDeviceFromUser(userId, deviceId) {
    if (!confirm(`Unassign device ${deviceId} from this user?`)) return;

    try {
      const result = await deviceModule.revokeDeviceVisibility(userId, deviceId);
      if (result.success) {
        showNotification('Device unassigned', 'success');
        await this.loadUserDevicesList(userId);
        loadAdminUsersView();
        loadDashboardData();
      } else {
        showNotification('Failed to remove: ' + result.error, 'error');
      }
    } catch (error) {
      showNotification('Error: ' + error.message, 'error');
    }
  }
}

window.UserModule = UserModule;