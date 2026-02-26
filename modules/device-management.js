// Device Management Module
// Purpose: ESP node allocation and visibility management

// Firebase RTDB paths used:
// - /devices - device metadata, control flags, sensor data, user assignments
// - /users - user device assignments
// - /admins - admin user relationships

let firebaseConfig;

class DeviceManagementModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  async createDevice(deviceId, deviceData) {
    const canCreateAdmin = await this.permissions.canCreateAdmin();
    const canCreateUser = await this.permissions.canCreateUser();

    if (!canCreateAdmin && !canCreateUser) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const validate = await this.validateDeviceId(deviceId);
    if (!validate.valid) {
      return { success: false, error: validate.error };
    }

    try {
      const existingDeviceSnapshot = await this.db.read(`/devices/${deviceId}`);
      if (existingDeviceSnapshot.exists()) {
        return { success: false, error: 'Device already exists' };
      }

      const currentUser = this.auth.getCurrentUser();
      const devicePayload = {
        details: {
          nickname: deviceData.nickname || deviceId,
          ...(deviceData.details || {})
        },
        control: {
          esp_send: deviceData.esp_send !== false,
          reset: false,
          interval: deviceData.interval || 2
        },
        sensor_data: {
          ph: 0.0,
          tds: 0,
          turbidity: 0.0,
          timestamp: 0
        },
        users: {},
        created: this.getServerTimestamp(),
        created_by: currentUser.uid
      };

      await this.db.write(`/devices/${deviceId}`, devicePayload);
      return { success: true, deviceId };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async removeDevice(deviceId) {
    const canDeleteAdmin = await this.permissions.canCreateAdmin();

    if (!canDeleteAdmin) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const canAccess = await this.permissions.canAccessDevice(deviceId);
      if (!canAccess) {
        return { success: false, error: 'Cannot access device' };
      }

      const deviceSnapshot = await this.db.read(`/devices/${deviceId}`);
      if (!deviceSnapshot.exists()) {
        return { success: false, error: 'Device not found' };
      }

      const deviceData = deviceSnapshot.val();
      const assignedUsers = Object.keys(deviceData.users || {});

      for (const userId of assignedUsers) {
        await this.db.remove(`/users/${userId}/devices/${deviceId}`);
      }

      await this.db.remove(`/devices/${deviceId}`);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async updateDeviceDetails(deviceId, details) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      await this.db.update(`/devices/${deviceId}/details`, details);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async grantDeviceVisibility(userId, deviceId) {
    const canAssign = await this.permissions.canAssignDeviceToUser(userId, deviceId);
    if (!canAssign) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const canAccessDevice = await this.permissions.canAccessDevice(deviceId);
      if (!canAccessDevice) {
        return { success: false, error: 'Cannot access device' };
      }

      const canAccessUser = await this.permissions.canAccessUser(userId);
      if (!canAccessUser) {
        return { success: false, error: 'Cannot access user' };
      }

      await this.db.write(`/devices/${deviceId}/users/${userId}`, true);
      await this.db.write(`/users/${userId}/devices/${deviceId}`, true);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async revokeDeviceVisibility(userId, deviceId) {
    const canAccessDevice = await this.permissions.canAccessDevice(deviceId);
    if (!canAccessDevice) {
      return { success: false, error: 'Cannot access device' };
    }

    const canAccessUser = await this.permissions.canAccessUser(userId);
    if (!canAccessUser) {
      return { success: false, error: 'Cannot access user' };
    }

    try {
      await this.db.remove(`/devices/${deviceId}/users/${userId}`);
      await this.db.remove(`/users/${userId}/devices/${deviceId}`);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getDeviceDetails(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const deviceSnapshot = await this.db.read(`/devices/${deviceId}`);
      if (deviceSnapshot.exists()) {
        const deviceData = deviceSnapshot.val();
        return {
          success: true,
          device: {
            details: deviceData.details || {},
            control: deviceData.control || {},
            users: deviceData.users || {},
            created: deviceData.created,
            created_by: deviceData.created_by
          }
        };
      }
      return { success: false, error: 'Device not found' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getAssignedUsers(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const deviceUsersSnapshot = await this.db.read(`/devices/${deviceId}/users`);
      if (deviceUsersSnapshot.exists()) {
        const userIds = Object.keys(deviceUsersSnapshot.val());
        const users = {};

        for (const userId of userIds) {
          const canAccessUser = await this.permissions.canAccessUser(userId);
          if (canAccessUser) {
            const userSnapshot = await this.db.read(`/users/${userId}`);
            if (userSnapshot.exists()) {
              users[userId] = userSnapshot.val();
            }
          }
        }

        return { success: true, users };
      }
      return { success: true, users: {} };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getAvailableDevices() {
    const userRole = this.auth.getUserRole();
    const currentUser = this.auth.getCurrentUser();

    if (!currentUser || !userRole) {
      return { success: false, error: 'Not authenticated' };
    }

    const canCreateAdmin = await this.permissions.canCreateAdmin();
    const canCreateUser = await this.permissions.canCreateUser();

    if (!canCreateAdmin && !canCreateUser) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const accessibleDevices = await this.permissions.getAccessibleDevices();
      const allDevicesSnapshot = await this.db.read('/devices');

      if (!allDevicesSnapshot.exists()) {
        return { success: true, devices: {} };
      }

      const allDevices = allDevicesSnapshot.val();
      const availableDevices = {};

      for (const deviceId of accessibleDevices) {
        const deviceData = allDevices[deviceId];
        if (!deviceData) continue;

        const assignedUsers = Object.keys(deviceData.users || {});
        const hasAssignedUser = assignedUsers.length > 0;

        if (!hasAssignedUser) {
          availableDevices[deviceId] = deviceData;
        }
      }

      return { success: true, devices: availableDevices };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async bulkAssignDevices(userId, deviceIds) {
    const canAccessUser = await this.permissions.canAccessUser(userId);
    if (!canAccessUser) {
      return { success: false, error: 'Cannot access user' };
    }

    const results = [];

    for (const deviceId of deviceIds) {
      try {
        const canAssign = await this.permissions.canAssignDeviceToUser(userId, deviceId);
        if (!canAssign) {
          results.push({ deviceId, success: false, error: 'Cannot assign device' });
          continue;
        }

        await this.db.write(`/devices/${deviceId}/users/${userId}`, true);
        await this.db.write(`/users/${userId}/devices/${deviceId}`, true);
        results.push({ deviceId, success: true });
      } catch (error) {
        results.push({ deviceId, success: false, error: error.message });
      }
    }

    return { success: true, results };
  }

  async bulkRevokeDevices(userId, deviceIds) {
    const canAccessUser = await this.permissions.canAccessUser(userId);
    if (!canAccessUser) {
      return { success: false, error: 'Cannot access user' };
    }

    const results = [];

    for (const deviceId of deviceIds) {
      try {
        const canAccessDevice = await this.permissions.canAccessDevice(deviceId);
        if (!canAccessDevice) {
          results.push({ deviceId, success: false, error: 'Cannot access device' });
          continue;
        }

        await this.db.remove(`/devices/${deviceId}/users/${userId}`);
        await this.db.remove(`/users/${userId}/devices/${deviceId}`);
        results.push({ deviceId, success: true });
      } catch (error) {
        results.push({ deviceId, success: false, error: error.message });
      }
    }

    return { success: true, results };
  }

  async getDeviceHealthStatus(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const [controlSnapshot, sensorSnapshot] = await Promise.all([
        this.db.read(`/devices/${deviceId}/control`),
        this.db.read(`/devices/${deviceId}/sensor_data`)
      ]);

      const health = {
        deviceId,
        isOnline: false,
        lastDataReceived: null,
        dataAge: null,
        status: 'unknown'
      };

      if (controlSnapshot.exists()) {
        const controlData = controlSnapshot.val();
        health.isOnline = controlData.esp_send === true;
      }

      if (sensorSnapshot.exists()) {
        const sensorData = sensorSnapshot.val();
        health.lastDataReceived = sensorData.timestamp || null;

        if (health.lastDataReceived) {
          const now = Date.now();
          health.dataAge = now - health.lastDataReceived;

          if (health.dataAge < 5 * 60 * 1000) {
            health.status = 'healthy';
          } else if (health.dataAge < 30 * 60 * 1000) {
            health.status = 'stale';
          } else {
            health.status = 'offline';
          }
        }
      }

      return { success: true, health };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async listenToDeviceChanges(deviceId, callback) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return null;
    }

    return this.db.listen(`/devices/${deviceId}`, callback);
  }

  async stopListeningToDeviceChanges(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return;
    }

    this.db.stopListening(`/devices/${deviceId}`);
  }

  async getDeviceCreationInfo(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const deviceSnapshot = await this.db.read(`/devices/${deviceId}`);
      if (deviceSnapshot.exists()) {
        const deviceData = deviceSnapshot.val();
        return {
          success: true,
          info: {
            deviceId,
            created: deviceData.created,
            created_by: deviceData.created_by,
            nickname: deviceData.details?.nickname || deviceId
          }
        };
      }
      return { success: false, error: 'Device not found' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  getServerTimestamp() {
    try {
      return firebase.database.ServerValue.TIMESTAMP;
    } catch (error) {
      return Date.now();
    }
  }

  async validateDeviceId(deviceId) {
    if (!deviceId || typeof deviceId !== 'string') {
      return { valid: false, error: 'Device ID must be a non-empty string' };
    }

    if (!deviceId.startsWith('ESP_')) {
      return { valid: false, error: 'Device ID must start with ESP_' };
    }

    if (deviceId.length < 4) {
      return { valid: false, error: 'Device ID too short' };
    }

    if (deviceId.length > 50) {
      return { valid: false, error: 'Device ID too long' };
    }

    return { valid: true };
  }
}

// Global variable for pending user assignment
let pendingAssignUserId = null;
let currentManagingUserId = null;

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

async function editDevice(deviceId) {
  const deviceIdToUse = deviceId || document.getElementById('edit-device-id')?.value;
  const nickname = document.getElementById('edit-nickname').value.trim();
  const interval = parseInt(document.getElementById('edit-interval').value);

  if (!deviceIdToUse) {
    showNotification('Device ID is required', 'error');
    return;
  }

  try {
    await firebase.database().ref(`devices/${deviceIdToUse}/details`).update({ nickname });
    await firebase.database().ref(`devices/${deviceIdToUse}/control`).update({ interval });

    // Close modal
    const modalEl = document.getElementById('editDeviceModal');
    const modal = bootstrap.Modal.getInstance(modalEl);
    if (modal) modal.hide();

    showNotification('Device updated successfully', 'success');

    // Refresh device table if visible
    if (typeof loadViewData === 'function') {
      await loadViewData(window.currentView || 'devices');
    }
  } catch (error) {
    console.error('Failed to update device:', error);
    showNotification('Update failed: ' + error.message, 'error');
  }
}

window.DeviceManagementModule = DeviceManagementModule;
window.showAddDeviceModal = showAddDeviceModal;
window.showAddDeviceForCurrentUser = showAddDeviceForCurrentUser;
window.performAddDevice = performAddDevice;
window.editDevice = editDevice;