# Architecture

There is no second frontend, no second local database and no second sync queue. The existing
IndexedDB outbox (`src/lib/offline.ts`) and `/api/sync/push` are unchanged.

| Part | Where |
|---|---|
| Manifests, one per language, same `id` | `public/manifest.webmanifest`, `public/manifest-ar.webmanifest` |
| Service worker | `public/sw.js` |
| Registration, install banner, update notice | `src/components/PwaShell.tsx` |
| Storing the offline screens | `src/components/RegisterSW.tsx` |
| Dropping stored screens on sign-in and sign-out | `src/lib/pwa.ts` |
| Owner's backup | `src/app/api/backup/route.ts`, `src/components/BackupPanel.tsx`, `BackupScheduler.tsx` |
| Restore | `scripts/restore-backup.mjs` |
| Desktop window | `desktop/desktop-app/tauri/` |

## Updates
A new service worker waits. The person sees "An update is ready" and it takes over only when
they press reload, so a sale in progress is not interrupted. It also takes over once every
window of the app has been closed.

## Not changed
Business logic, database schema, authentication, permissions, environment variables.
The backup route only reads the data; it adds one `backup.export` line to the audit log.
