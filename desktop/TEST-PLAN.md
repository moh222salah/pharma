# Test plan

## Automated (local database only, never production)
`tests/pwa.spec.ts`: manifests and icons; install banner dismiss and reopen; only offline
screens stored, dropped on sign-out; offline fallback page; backup permissions and contents.
Existing offline, sync, phase0, POS and chat specs must stay green.
`cargo test` in `desktop/desktop-app/tauri`: the window cannot leave the app's address.

## By hand, not yet done
- Install on a real Android phone, an iPhone and Windows
- Sell offline from the installed app on each, then reconnect
- Run the Windows installer; open, download a backup, print a receipt
- Leave an automatic backup interval running on Android and check the file arrives
