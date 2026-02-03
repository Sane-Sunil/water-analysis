class SensorDataModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  getServerTimestamp() {
    // Use Date.now() to avoid global firebase dependency
    return Date.now();
  }

  async writeSensorData(deviceId, sensorData) {
    const canAccess = await this.permissions.canAccessDevice(deviceId);
    if (!canAccess) {
      return { success: false, error: 'Insufficient permissions to access device' };
    }

    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || !userRole) {
      return { success: false, error: 'Not authenticated' };
    }

    if (userRole !== 'superadmin' && userRole !== 'admin') {
      return { success: false, error: 'Insufficient permissions for writing sensor data' };
    }

    try {
      const validatedData = this.validateSensorData(sensorData);
      if (!validatedData.isValid) {
        return { success: false, error: validatedData.error };
      }

      const timestamp = this.getServerTimestamp();
      const dataPayload = {
        ph: validatedData.ph,
        tds: validatedData.tds,
        turbidity: validatedData.turbidity,
        timestamp
      };

      await this.db.update(`/devices/${deviceId}/sensor_data`, dataPayload);
      return { success: true, data: dataPayload };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getSensorData(deviceId) {
    const canView = await this.permissions.canViewDeviceData(deviceId);
    if (!canView) return { success: false, error: 'Insufficient permissions' };

    try {
      const sensorDataSnapshot = await this.db.read(`/devices/${deviceId}/sensor_data`);
      return { success: true, data: sensorDataSnapshot.exists() ? sensorDataSnapshot.val() : null };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async getDeviceSensorHistory(deviceId, limit = 100) {
    const canView = await this.permissions.canViewDeviceData(deviceId);
    if (!canView) return { success: false, error: 'Insufficient permissions' };

    try {
      const snapshot = await this.db.read(`/devices/${deviceId}/sensor_history`);
      if (!snapshot.exists()) return { success: true, history: [] };

      const all = snapshot.val();
      const keys = Object.keys(all)
        .sort((a, b) => Number(b) - Number(a))
        .slice(0, limit);

      const history = keys.map(k => all[k]);
      return { success: true, history };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async deleteSensorData(deviceId) {
    const canDelete = await this.permissions.canDeleteDeviceData(deviceId);
    if (!canDelete) return { success: false, error: 'Insufficient permissions' };

    try {
      await this.db.delete(`/devices/${deviceId}/sensor_data`);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  validateSensorData(sensorData) {
    const { ph, tds, turbidity } = sensorData;

    if (typeof ph !== 'number' || ph < 0 || ph > 14)
      return { isValid: false, error: 'pH must be a number between 0 and 14' };

    if (typeof tds !== 'number' || tds < 0 || tds > 2000)
      return { isValid: false, error: 'TDS must be a number between 0 and 2000 ppm' };

    if (typeof turbidity !== 'number' || turbidity < 0 || turbidity > 100)
      return { isValid: false, error: 'Turbidity must be a number between 0 and 100 NTU' };

    return {
      isValid: true,
      ph: Math.round(ph * 100) / 100,
      tds: Math.round(tds),
      turbidity: Math.round(turbidity * 100) / 100
    };
  }
}
