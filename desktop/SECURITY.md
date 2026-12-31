# Security

## Stored screens
Only login, cashier and shifts are stored. They are dropped on sign-out, sign-in and view-as.
Management screens are never stored. Unsent operations in IndexedDB are never deleted by this.
Signing out with no connection does nothing, because the server session cannot be ended.
The catalogue and unsent operations stay on the device: use a separate OS account or browser
profile where the people sharing a computer must not see each other's device data.

## Backup file
Owner only (401 signed out, 403 any other role). Sessions, login attempts and password hashes
are left out. Everything else, including customer data, is in it **unencrypted**: keep it safe.

## Desktop window
No Tauri permissions are granted to the page. Navigation is limited to the production host over
https. Installers are not code signed, so Windows and macOS will warn about them. No automatic
updater is configured: it needs a signing key that only the owner should hold.
