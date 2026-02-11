// Admin Module
// Purpose: User management and node allocation for Admin role

class AdminModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  async createUser(userData) {
    if (!await this.permissions.canCreateUser()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      // Create user in Firebase Auth without logging out
      const user = await this.auth.createUserWithoutLogin(userData.email, userData.password);
      const userId = user.uid;

      const payload = {
        name: userData.name,
        email: userData.email,
        role: 'user',
        enabled: true,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        devices: {}
      };

      await this.db.write(`/users/${userId}`, payload);

      const currentUser = this.auth.getCurrentUser();
      await this.db.write(`/admins/${currentUser.uid}/users/${userId}`, true);

      return { success: true, userId };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async updateUser(userId, updates) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    try {
      const allowedUpdates = {};
      if (updates.name) allowedUpdates.name = updates.name;
      // Email update in Auth is complex, so we only update DB for now
      // allowedUpdates.email = updates.email; 

      if (Object.keys(allowedUpdates).length > 0) {
        await this.db.update(`/users/${userId}`, allowedUpdates);
      }
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async removeUser(userId) {
    if (!await this.permissions.canDeleteUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const userDevicesSnap = await this.db.read(`/users/${userId}/devices`);
    if (userDevicesSnap.exists()) {
      const deviceIds = Object.keys(userDevicesSnap.val());
      for (const deviceId of deviceIds) {
        await this.db.remove(`/devices/${deviceId}/users/${userId}`);
      }
    }

    await this.db.remove(`/users/${userId}`);

    const currentUser = this.auth.getCurrentUser();
    await this.db.remove(`/admins/${currentUser.uid}/users/${userId}`);

    return { success: true };
  }

  async enableUser(userId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.update(`/users/${userId}`, { enabled: true });
    return { success: true };
  }

  async disableUser(userId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.update(`/users/${userId}`, { enabled: false });
    return { success: true };
  }

  async changeUserPassword(userId, newPassword) {
    return {
      success: false,
      error: 'Password changes must be handled via Firebase Authentication'
    };
  }

  async assignDeviceToUser(userId, deviceId) {
    if (!await this.permissions.canAssignDeviceToUser(userId, deviceId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.write(`/users/${userId}/devices/${deviceId}`, true);
    await this.db.write(`/devices/${deviceId}/users/${userId}`, true);

    return { success: true };
  }

  async revokeDeviceFromUser(userId, deviceId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.remove(`/users/${userId}/devices/${deviceId}`);
    await this.db.remove(`/devices/${deviceId}/users/${userId}`);

    return { success: true };
  }

  async getAssignedUsers() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || (userRole !== 'admin' && userRole !== 'superadmin')) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const users = await this.permissions.getAccessibleUsers();
    console.log('[AdminModule] Accessible users:', users);
    const usersData = {};

    for (const userId of users) {
      console.log(`[AdminModule] Fetching data for assigned user: ${userId}`);
      const userSnap = await this.db.read(`/users/${userId}`);
      if (userSnap.exists()) {
        usersData[userId] = userSnap.val();
      } else {
        console.warn(`[AdminModule] User ${userId} found in admin list but not in /users record`);
        // Fallback to ensure the table row can still be rendered
        usersData[userId] = { name: 'Unknown User', email: 'N/A', enabled: true };
      }
    }

    console.log('[AdminModule] Final users data:', usersData);
    return { success: true, users: usersData };
  }

  async getUserDevices(userId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read(`/users/${userId}/devices`);
    if (!snap.exists()) return { success: true, devices: {} };

    const deviceIds = Object.keys(snap.val());
    const devices = {};

    for (const deviceId of deviceIds) {
      const deviceSnap = await this.db.read(`/devices/${deviceId}`);
      if (deviceSnap.exists()) devices[deviceId] = deviceSnap.val();
    }

    return { success: true, devices };
  }

  async getUserWaterQualityData(userId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const userDevices = await this.getUserDevices(userId);
    if (!userDevices.success) return userDevices;

    const allSensorData = {};
    for (const deviceId of Object.keys(userDevices.devices)) {
      const sensorDataSnap = await this.db.read(`/devices/${deviceId}/sensor_data`);
      if (sensorDataSnap.exists()) allSensorData[deviceId] = sensorDataSnap.val();
    }

    return { success: true, data: allSensorData };
  }

  async getAvailableDevices() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || (userRole !== 'admin' && userRole !== 'superadmin')) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const allDevicesSnap = await this.db.read('/devices');
    if (!allDevicesSnap.exists()) return { success: true, devices: {} };

    const allDevices = allDevicesSnap.val();
    const assignedUsers = await this.getAssignedUsers();
    const availableDevices = {};

    for (const [deviceId, deviceData] of Object.entries(allDevices)) {
      const deviceUsers = Object.keys(deviceData.users || {});
      const hasAssignedUser = deviceUsers.some(userId => assignedUsers.users[userId]);

      if (!hasAssignedUser) availableDevices[deviceId] = deviceData;
    }

    return { success: true, devices: availableDevices };
  }

  async getUserDetails(userId) {
    if (!await this.permissions.canAccessUser(userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read(`/users/${userId}`);
    return snap.exists()
      ? { success: true, user: snap.val() }
      : { success: false, error: 'User not found' };
  }

  async getAdminStats() {
    const currentUser = this.auth.getCurrentUser();
    const userRole = this.auth.getUserRole();

    if (!currentUser || (userRole !== 'admin' && userRole !== 'superadmin')) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const assignedUsers = await this.getAssignedUsers();
    const stats = {
      totalUsers: Object.keys(assignedUsers.users).length,
      enabledUsers: 0,
      totalDevices: 0,
      activeDevices: 0
    };

    for (const userData of Object.values(assignedUsers.users)) {
      if (userData.enabled !== false) stats.enabledUsers++;
      const userDevices = Object.keys(userData.devices || {});
      stats.totalDevices += userDevices.length;
    }

    return { success: true, stats };
  }
}

window.AdminModule = AdminModule;