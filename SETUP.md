# Firebase Setup Guide

## 🚀 Quick Setup Instructions

### 1. **Deploy Firebase Security Rules**

Copy the content from `firebase-rules.json` and paste it into your Firebase Realtime Database Rules:

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project: `water-analysis-6e4af`
3. Go to "Realtime Database" → "Rules" tab
4. Replace existing rules with the content from `firebase-rules.json`
5. Click "Publish"

### 2. **Fix Database Access Issues**

If you're getting permission denied errors, temporarily use these permissive rules for testing:

```json
{
  "rules": {
    ".read": "auth != null",
    ".write": "auth != null"
  }
}
```

**⚠️ Important:** Use this only for testing! Switch back to the secure rules after setup.

### 3. **Create Super Admin Account**

1. Open `setup.html` in your browser
2. Use your existing Firebase config (already filled in)
3. Create a super admin account
4. Create an admin account
5. Go to main dashboard

### 4. **Test the System**

1. Login with your super admin account
2. You should see "SuperAdmin" menu item
3. Click "SuperAdmin" to access management panel
4. Try creating a new admin

## 🔧 Common Issues & Solutions

### **"permission_denied" Error**
- **Cause**: Firebase rules not properly configured
- **Solution**: Apply the security rules from `firebase-rules.json`

### **"getCurrentUser is not a function"**
- **Cause**: Auth module methods missing
- **Solution**: ✅ Fixed in latest code update

### **"Unexpected token 'export'"**
- **Cause**: ES6 modules in script tags
- **Solution**: ✅ Fixed by changing to window assignments

### **SuperAdmin menu not showing**
- **Cause**: User role not properly detected
- **Solution**: Ensure user record has `role: 'superadmin'` in database

## 📊 Database Structure

Your Firebase Realtime Database should look like this:

```json
{
  "superadmins": {
    "USER_ID_HERE": {
      "name": "Super Admin Name",
      "email": "admin@example.com",
      "enabled": true,
      "createdAt": 1234567890
    }
  },
  "admins": {
    "ADMIN_ID_HERE": {
      "name": "Admin Name", 
      "email": "admin2@example.com",
      "enabled": true,
      "users": {},
      "createdAt": 1234567890
    }
  },
  "users": {
    "USER_ID_HERE": {
      "name": "User Name",
      "email": "user@example.com",
      "role": "user|admin|superadmin",
      "devices": ["device1", "device2"],
      "createdAt": 1234567890
    }
  },
  "devices": {
    "DEVICE_ID_HERE": {
      "nickname": "Device Name",
      "type": "esp32",
      "location": "Room 1",
      "userId": "USER_ID_HERE",
      "created": 1234567890
    }
  }
}
```

## 🚀 Ready to Test

Once Firebase rules are applied and you have your super admin account:

1. Open `index.html`
2. Login with super admin credentials
3. Navigate to "SuperAdmin" panel
4. Manage admins and users!

## 🔐 Security Notes

- Superadmins can manage everything
- Admins can manage their assigned users
- Users can only view their assigned devices
- Firebase rules enforce proper access control

---

**Still having issues?** 
1. Check browser console for specific errors
2. Verify Firebase rules are published
3. Ensure user accounts are created with correct roles