# What works with no connection

Precondition: signed in, and the cashier opened once on this device while online.

| Operation | Offline | Proof |
|---|---|---|
| Open the cashier | Yes | `tests/offline.spec.ts` |
| Sell, and sync once on reconnect | Yes | `tests/offline.spec.ts` |
| Stock shown after offline sales | Yes | `tests/phase0.spec.ts` 2 |
| Close a shift | Yes | `tests/phase0.spec.ts` 3 |
| Cash movement, return from the cashier | Queued in the same outbox | code only (`PosTerminal.tsx`), no dedicated test |
| Open a new shift | No | needs the server |
| Sign in or switch user | No | needs the server |
| Products, stock, purchases, transfers, reports, users, settings, chat | No | they show the "No connection" page |
| Backup | No | needs the server |

"Saved on the device" is not "saved on the server": an operation is complete only after sync,
and the connection and sync indicators say which is which.

**The full system does not work offline.** Making stock, purchasing or transfers work offline
means new conflict rules in the business logic, which this change deliberately does not touch.

**Desktop window:** offline behaviour has not been verified there. WKWebView (macOS) is not
expected to run the service worker. Where offline selling matters, install the PWA from
Chrome or Edge.
