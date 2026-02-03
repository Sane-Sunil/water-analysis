
class FirebaseCore {
  constructor(config) {
    this.config = config;
    this.db = null;
  }

  init() {
    if (!firebase.apps.length) {
      firebase.initializeApp(this.config);
    }
    this.db = firebase.database();
  }

  read(path) {
    return this.db.ref(path).once('value');
  }

  write(path, data) {
    return this.db.ref(path).set(data);
  }

  update(path, data) {
    return this.db.ref(path).update(data);
  }

  remove(path) {
    return this.db.ref(path).remove();
  }

  listen(path, callback) {
    const ref = this.db.ref(path);
    ref.on('value', callback);
    return () => ref.off('value', callback);
  }
}

// Make class available globally
window.FirebaseCore = FirebaseCore;