# Installation, release and rollback

## Phone or computer (PWA)
- Android, Windows, Linux (Chrome or Edge): press **Install App** in the banner.
- iPhone and iPad (Safari): Share, then **Add to Home Screen**.
- Banner put away: open the menu and press **Install App**.

After installing, open the cashier once while online so it is stored for offline use.

## Desktop installers
On the machine being built for, with Node 22 and Rust:

    cd desktop/desktop-app
    npm ci
    npm run build

Output is in `tauri/target/release/bundle/`. The GitHub workflow "Desktop installers" does the
same for Windows and Linux when run by hand (Actions must be enabled on the account).
The window opens the address set in `tauri/src/main.rs` (`HOST`); change it there if the
domain changes. App changes reach it with each web deploy, without a new installer.

## Backup and restore
Settings, "Full backup": take a copy now, or choose an interval. Automatic copies run only while
the app is open on that device, and land in its Downloads folder.

    DATABASE_URL=<empty database> npm run db:migrate
    DATABASE_URL=<same> node scripts/restore-backup.mjs <file>

The restore refuses a database that holds sales. Every account then needs a new password.

## Rollback
Revert the merge commit and deploy. No migration was added. A device already running the new
worker picks up the previous one the same way it picks up any update.
