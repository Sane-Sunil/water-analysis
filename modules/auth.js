// authModule.js
// Purpose: Authentication and role resolution using Firebase Authentication only

class AuthModule {
  constructor(firebaseCore) {
    this.auth = firebase.auth();
    this.db = firebaseCore;
    this.currentUser = null;
    this.role = null;
  }

  async login(email, password) {
    const cred = await this.auth.signInWithEmailAndPassword(email, password);
    this.currentUser = cred.user;
    this.role = await this.resolveRole(cred.user.uid);
    return { uid: cred.user.uid, role: this.role };
  }

  async logout() {
    await this.auth.signOut();
    this.currentUser = null;
    this.role = null;
  }

  async resetPassword(email) {
    await this.auth.sendPasswordResetEmail(email);
  }

  async changePassword(newPassword) {
    if (!this.currentUser) throw new Error('Not authenticated');
    await this.currentUser.updatePassword(newPassword);
  }

  async resolveRole(uid) {
    if (!this.currentUser) return null;
    const email = this.currentUser.email;

    // Check superadmin by email first (singular node)
    const superadminSnap = await this.db.read('/superadmin');
    if (superadminSnap.exists()) {
      const data = superadminSnap.val();
      if (data.email === email) return 'superadmin';
    }

    // Check admins
    const adminSnap = await this.db.read(`/admins/${uid}`);
    if (adminSnap.exists()) {
      if (adminSnap.val().enabled === false) return 'disabled';
      return 'admin';
    }

    // Check users
    const userSnap = await this.db.read(`/users/${uid}`);
    if (userSnap.exists()) {
      if (userSnap.val().enabled === false) return 'disabled';
      return 'user';
    }

    return 'unassigned';
  }

  async createUserWithoutLogin(email, password) {
    let secondaryApp;
    try {
      const config = this.auth.app.options;
      // Initialize a secondary app instance
      secondaryApp = firebase.initializeApp(config, "SecondaryApp" + Date.now());
      const result = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
      // Sign out immediately
      await secondaryApp.auth().signOut();
      return result.user;
    } catch (error) {
      throw error;
    } finally {
      if (secondaryApp) secondaryApp.delete();
    }
  }

  async syncState(firebaseUser) {
    if (!firebaseUser) {
      this.currentUser = null;
      this.role = null;
    } else {
      this.currentUser = firebaseUser;
      this.role = await this.resolveRole(firebaseUser.uid);
    }
    return this.role;
  }

  onAuthStateChanged(callback) {
    return this.auth.onAuthStateChanged(async user => {
      if (!user) {
        this.currentUser = null;
        this.role = null;
        callback(null);
        return;
      }

      this.currentUser = user;
      this.role = await this.resolveRole(user.uid);
      callback({ uid: user.uid, role: this.role });
    });
  }

  getUID() {
    return this.currentUser?.uid || null;
  }

  getRole() {
    return this.role;
  }

  isAuthenticated() {
    return!!this.currentUser;
  }

  getCurrentUser() {
    return this.auth.currentUser;
  }

  getUserRole() {
    return this.role;
  }
}

window.AuthModule = AuthModule;