// superAdminModule.js
// Purpose: SuperAdmin admin management using RTDB metadata only

class SuperAdminModule {
  constructor(firebaseCore, authModule, permissionModule) {
    this.db = firebaseCore;
    this.auth = authModule;
    this.permissions = permissionModule;
  }

  async createAdmin(adminId, name) {
    if (!await this.permissions.canCreateAdmin()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const payload = {
      name,
      enabled: true,
      users: {}
    };

    await this.db.write(`/admins/${adminId}`, payload);
    return { success: true, adminId };
  }

  async removeAdmin(adminId) {
    if (!await this.permissions.canDeleteAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.remove(`/admins/${adminId}`);
    return { success: true };
  }

  async enableAdmin(adminId) {
    if (!await this.permissions.canAccessAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.update(`/admins/${adminId}`, { enabled: true });
    return { success: true };
  }

  async disableAdmin(adminId) {
    if (!await this.permissions.canAccessAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.update(`/admins/${adminId}`, { enabled: false });
    return { success: true };
  }

  async assignUserToAdmin(adminId, userId) {
    if (!await this.permissions.canAssignUserToAdmin(adminId, userId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.update(`/admins/${adminId}/users/${userId}`, true);
    return { success: true };
  }

  async revokeUserFromAdmin(adminId, userId) {
    if (!await this.permissions.canAccessAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    await this.db.remove(`/admins/${adminId}/users/${userId}`);
    return { success: true };
  }

  async getAllAdmins() {
    if (!await this.permissions.canAccessAdmin()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read('/admins');
    return { success: true, admins: snap.exists() ? snap.val() : {} };
  }

  async getAllUsers() {
    if (!await this.permissions.canAccessAdmin()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read('/users');
    return { success: true, users: snap.exists() ? snap.val() : {} };
  }

  async getAllDevices() {
    if (!await this.permissions.canAccessAdmin()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read('/devices');
    return { success: true, devices: snap.exists() ? snap.val() : {} };
  }

  async getAdminDetails(adminId) {
    if (!await this.permissions.canAccessAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read(`/admins/${adminId}`);
    return snap.exists()
      ? { success: true, admin: snap.val() }
      : { success: false, error: 'Admin not found' };
  }

  async getAdminUsers(adminId) {
    if (!await this.permissions.canAccessAdmin(adminId)) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const snap = await this.db.read(`/admins/${adminId}/users`);
    if (!snap.exists()) return { success: true, users: {} };

    const userIds = Object.keys(snap.val());
    const users = {};

    for (const userId of userIds) {
      const userSnap = await this.db.read(`/users/${userId}`);
      if (userSnap.exists()) users[userId] = userSnap.val();
    }

    return { success: true, users };
  }

  async getSystemStats() {
    if (!await this.permissions.canAccessAdmin()) {
      return { success: false, error: 'Insufficient permissions' };
    }

    const [adminsSnap, usersSnap, devicesSnap] = await Promise.all([
      this.db.read('/admins'),
      this.db.read('/users'),
      this.db.read('/devices')
    ]);

    const stats = {
      totalAdmins: adminsSnap.exists() ? Object.keys(adminsSnap.val()).length : 0,
      totalUsers: usersSnap.exists() ? Object.keys(usersSnap.val()).length : 0,
      totalDevices: devicesSnap.exists() ? Object.keys(devicesSnap.val()).length : 0,
      enabledAdmins: 0,
      enabledUsers: 0
    };

    if (adminsSnap.exists()) {
      stats.enabledAdmins = Object.values(adminsSnap.val())
        .filter(a => a.enabled !== false).length;
    }

    if (usersSnap.exists()) {
      stats.enabledUsers = Object.values(usersSnap.val())
        .filter(u => u.enabled !== false).length;
    }

    return { success: true, stats };
  }
}

window.SuperAdminModule = SuperAdminModule;
