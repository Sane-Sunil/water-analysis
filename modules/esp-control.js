// ESP Control Module
// Purpose: Remote ESP stop/reset/interval control for authorized roles

// Firebase RTDB paths used:
// - /devices/{deviceId}/control - ESP control flags (esp_send, reset, interval)

class ESPControlModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  async stopDeviceDataTransmission(deviceId) {
    const canControl = await this.permissions.canControlDevice(deviceId, 'esp_send');
    if (!canControl) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      await this.db.update(`/devices/${deviceId}/control`, { esp_send: false });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async startDeviceDataTransmission(deviceId) {
    const canControl = await this.permissions.canControlDevice(deviceId, 'esp_send');
    if (!canControl) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      await this.db.update(`/devices/${deviceId}/control`, { esp_send: true });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async resetDevice(deviceId) {
    const canControl = await this.permissions.canControlDevice(deviceId, 'reset');
    if (!canControl) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const resetTimestamp = firebase.database.ServerValue.TIMESTAMP;
      await this.db.update(`/devices/${deviceId}/control`, { 
        reset: true,
        reset_timestamp: resetTimestamp
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async clearResetFlag(deviceId) {
    const canControl = await this.permissions.canControlDevice(deviceId, 'reset');
    if (!canControl) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      await this.db.update(`/devices/${deviceId}/control`, { 
        reset: false,
        reset_timestamp: null
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async updateDataInterval(deviceId, interval) {
    const canControl = await this.permissions.canControlDevice(deviceId, 'interval');
    if (!canControl) {
      return { success: false, error: 'Insufficient permissions' };
    }

    if (interval < 1 || interval > 3600) {
      return { success: false, error: 'Interval must be between 1 and 3600 seconds' };
    }

    try {
      await this.db.update(`/devices/${deviceId}/control`, { interval });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getDeviceControlStatus(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const controlSnapshot = await this.db.read(`/devices/${deviceId}/control`);
      if (controlSnapshot.exists()) {
        return { success: true, status: controlSnapshot.val() };
      }
      return { success: false, error: 'Device control not found' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async isDeviceActive(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const controlSnapshot = await this.db.read(`/devices/${deviceId}/control/esp_send`);
      if (controlSnapshot.exists()) {
        return { success: true, active: controlSnapshot.val() === true };
      }
      return { success: true, active: false };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getDataInterval(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const intervalSnapshot = await this.db.read(`/devices/${deviceId}/control/interval`);
      if (intervalSnapshot.exists()) {
        return { success: true, interval: intervalSnapshot.val() };
      }
      return { success: true, interval: 2 };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async listenToDeviceControl(deviceId, callback) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return null;
    }

    return this.db.listen(`/devices/${deviceId}/control`, callback);
  }

  async stopListeningToDeviceControl(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return;
    }

    this.db.stopListening(`/devices/${deviceId}/control`);
  }

  async toggleDevice(deviceId) {
    const isActiveResult = await this.isDeviceActive(deviceId);
    if (!isActiveResult.success) return isActiveResult;

    if (isActiveResult.active) {
      return await this.stopDeviceDataTransmission(deviceId);
    } else {
      return await this.startDeviceDataTransmission(deviceId);
    }
  }

  async bulkDeviceControl(deviceIds, action, params = {}) {
    const results = [];
    
    for (const deviceId of deviceIds) {
      const canAccess = await this.permissions.canAccessDevice(deviceId);
      if (!canAccess) {
        results.push({ 
          deviceId, 
          success: false, 
          error: 'Insufficient permissions to access device' 
        });
        continue;
      }

      let result;
      
      switch (action) {
        case 'stop':
          result = await this.stopDeviceDataTransmission(deviceId);
          break;
        case 'start':
          result = await this.startDeviceDataTransmission(deviceId);
          break;
        case 'reset':
          result = await this.resetDevice(deviceId);
          break;
        case 'interval':
          result = await this.updateDataInterval(deviceId, params.interval);
          break;
        default:
          result = { success: false, error: 'Invalid action' };
      }
      
      results.push({ deviceId, ...result });
    }

    return { success: true, results };
  }

  async getControlledDevices() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || !userRole) {
      return { success: false, error: 'Not authenticated' };
    }

    try {
      const accessibleDevices = await this.permissions.getAccessibleDevices();
      const controllableDevices = [];

      for (const deviceId of accessibleDevices) {
        const canAccess = await this.permissions.canAccessDevice(deviceId);
        if (!canAccess) continue;

        const canStop = await this.permissions.canControlDevice(deviceId, 'esp_send');
        const canReset = await this.permissions.canControlDevice(deviceId, 'reset');
        const canSetInterval = await this.permissions.canControlDevice(deviceId, 'interval');

        if (canStop || canReset || canSetInterval) {
          controllableDevices.push({
            deviceId,
            canStop,
            canReset,
            canSetInterval
          });
        }
      }

      return { success: true, devices: controllableDevices };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getLastResetTime(deviceId) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
      if (sensorDataSnapshot.exists()) {
        const sensorData = sensorDataSnapshot.val();
        return { success: true, timestamp: sensorData.timestamp || null };
      }
      return { success: true, timestamp: null };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async clearStaleResetFlags(maxAgeMinutes = 5) {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || userRole !== 'superadmin') {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const accessibleDevices = await this.permissions.getAccessibleDevices();
      const clearedDevices = [];
      const cutoffTime = Date.now() - (maxAgeMinutes * 60 * 1000);

      for (const deviceId of accessibleDevices) {
        const resetTimestampSnap = await this.db.read(`/devices/${deviceId}/control/reset_timestamp`);
        if (resetTimestampSnap.exists()) {
          const resetTimestamp = resetTimestampSnap.val();
          if (resetTimestamp && resetTimestamp < cutoffTime) {
            await this.clearResetFlag(deviceId);
            clearedDevices.push(deviceId);
          }
        }
      }

      return { success: true, clearedDevices };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

// Security considerations:
// - All control operations require proper permission verification with awaited boolean results
// - Reset flag cleared using server timestamp and explicit clear function, not client setTimeout
// - Bulk operations check device access before attempting control actions
// - Server timestamps prevent stuck reset states from client disconnections
// - ESP devices should check reset_timestamp and auto-clear after timeout
// - Firebase Security Rules must enforce control flag access based on roles