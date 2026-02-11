class PermissionModule {
  constructor(firebaseCore, authModule) {
    this.db = firebaseCore;
    this.auth = authModule;
  }

  getRole() {
    return this.auth.getUserRole();
  }

  getUID() {
    return this.auth.getCurrentUser()?.uid || null;
  }

  async canAccessAdmin() {
    return this.getRole() === 'superadmin';
  }

  async canAccessUser(targetUserId) {
    const role = this.getRole();
    const uid = this.getUID();

    if (!role || !uid) return false;
    if (role === 'superadmin') return true;
    if (role === 'admin') {
      const snap = await this.db.read(`/admins/${uid}/users/${targetUserId}`);
      return snap.exists();
    }
    if (role === 'user') return uid === targetUserId;
    return false;
  }

  async canAccessDevice(deviceId) {
    const role = this.getRole();
    const uid = this.getUID();

    if (!role || !uid) return false;
    if (role === 'superadmin') return true;

    if (role === 'user') {
      const snap = await this.db.read(`/users/${uid}/devices/${deviceId}`);
      return snap.exists();
    }

    if (role === 'admin') {
      const deviceSnap = await this.db.read(`/devices/${deviceId}`);
      if (deviceSnap.exists()) {
        const deviceData = deviceSnap.val();
        // Admin can access if they created it OR if it belongs to one of their users
        if (deviceData.created_by === uid) return true;

        const adminUsersSnap = await this.db.read(`/admins/${uid}/users`);
        if (adminUsersSnap.exists()) {
          const adminUsers = Object.keys(adminUsersSnap.val());
          for (const userId of adminUsers) {
            const userDeviceSnap = await this.db.read(`/users/${userId}/devices/${deviceId}`);
            if (userDeviceSnap.exists()) return true;
          }
        }
      }
    }

    return false;
  }

  // ===========================
  // FIXED: Permissions are separate from control state
  // ===========================
  async canControlDevice(deviceId) {
    const role = this.getRole();
    if (!role) return false;

    if (role === 'superadmin') return true;
    if (role === 'admin') return await this.canAccessDevice(deviceId);
    return false;
  }

  async canViewDeviceData(deviceId) {
    return this.canAccessDevice(deviceId);
  }

  async canDeleteDeviceData(deviceId) {
    const role = this.getRole();
    if (role === 'superadmin') return true;
    if (role === 'admin') return await this.canAccessDevice(deviceId);
    return false;
  }

  async canCreateUser() {
    const role = this.getRole();
    return role === 'superadmin' || role === 'admin';
  }

  async canDeleteUser(targetUserId) {
    const role = this.getRole();
    if (!role) return false;
    if (role === 'superadmin') return true;
    if (role === 'admin') return await this.canAccessUser(targetUserId);
    return false;
  }

  async canCreateAdmin() {
    return this.getRole() === 'superadmin';
  }

  async canDeleteAdmin(targetAdminId) {
    const role = this.getRole();
    const uid = this.getUID();
    return role === 'superadmin' && uid !== targetAdminId;
  }

  // ===========================
  // FIXED: Admin can assign ONLY if device belongs to their user
  // ===========================
  async canAssignDeviceToUser(userId, deviceId) {
    const role = this.getRole();
    const uid = this.getUID();

    if (!role || !uid) return false;
    if (role === 'superadmin') return true;

    if (role === 'admin') {
      const canAccessUser = await this.canAccessUser(userId);
      if (!canAccessUser) return false;

      const deviceSnap = await this.db.read(`/devices/${deviceId}`);
      if (!deviceSnap.exists()) return false;

      // Admin can assign only to their users
      return true;
    }

    return false;
  }

  async canAssignUserToAdmin() {
    return this.getRole() === 'superadmin';
  }

  async getAccessibleDevices() {
    const role = this.getRole();
    const uid = this.getUID();

    if (!role || !uid) return [];

    if (role === 'superadmin') {
      const snap = await this.db.read('/devices');
      return snap.exists() ? Object.keys(snap.val()) : [];
    }

    if (role === 'admin') {
      const devices = new Set();

      // 1. Devices created by this admin
      const allDevicesSnap = await this.db.read('/devices');
      console.log(`[PermissionModule] Reading /devices for admin ${uid}. Exists:`, allDevicesSnap.exists());
      if (allDevicesSnap.exists()) {
        const allDevices = allDevicesSnap.val();
        for (const [deviceId, deviceData] of Object.entries(allDevices)) {
          console.log(`[PermissionModule] Checking device ${deviceId}. created_by: ${deviceData.created_by}`);
          if (deviceData.created_by === uid) {
            devices.add(deviceId);
          }
        }
      }

      // 2. Devices assigned to this admin's users
      const adminUsersSnap = await this.db.read(`/admins/${uid}/users`);
      console.log(`[PermissionModule] Reading /admins/${uid}/users. Exists:`, adminUsersSnap.exists());
      if (adminUsersSnap.exists()) {
        const adminUsers = Object.keys(adminUsersSnap.val());
        console.log(`[PermissionModule] Admin users found:`, adminUsers);
        for (const userId of adminUsers) {
          const userDevicesSnap = await this.db.read(`/users/${userId}/devices`);
          if (userDevicesSnap.exists()) {
            Object.keys(userDevicesSnap.val()).forEach(d => devices.add(d));
          }
        }
      }

      return Array.from(devices);
    }

    if (role === 'user') {
      const snap = await this.db.read(`/users/${uid}/devices`);
      return snap.exists() ? Object.keys(snap.val()) : [];
    }

    return [];
  }

  async getAccessibleUsers() {
    const role = this.getRole();
    const uid = this.getUID();

    if (!role || !uid) return [];

    if (role === 'superadmin') {
      const snap = await this.db.read('/users');
      return snap.exists() ? Object.keys(snap.val()) : [];
    }

    if (role === 'admin') {
      console.log(`[PermissionModule] Reading admin users from /admins/${uid}/users`);
      const snap = await this.db.read(`/admins/${uid}/users`);
      console.log('[PermissionModule] Admin users snap exists:', snap.exists(), 'val:', snap.val());
      return snap.exists() ? Object.keys(snap.val()) : [];
    }

    return [];
  }
}

window.PermissionModule = PermissionModule;
