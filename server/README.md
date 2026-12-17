# Command center v0.7.5.1
Node.js 22 service. Run npm install and npm start from server/. Deploy to a Node-compatible HTTPS host. Set PORT if required. Configure Application Default Credentials privately on the host (never commit a service account key or place it on GitHub Pages). The Firebase project is protocol-002-cfae1. GET /health is public; GET /v1/session requires a Firebase ID token for a registered account and checks revocation. Browser origin is https://w1pr777.github.io. Neither endpoint writes ratings or game state. Match authority and RP are disabled. No Firebase rules changes required. Hosting and live authentication are not yet verified.

## v0.7.5.2 engine milestone
`engine.mjs` contains pure match creation, move validation and round resolution. `npm test` runs regression tests. Not yet wired to HTTP, matchmaking or Firebase; live authority and rating remain disabled. No database rules changes.

## Experimental lobby API
POST /v1/lobby with Firebase Bearer token and JSON {action: join|status|ready|leave, nick: string for join}. Poll status at least every 10 seconds. Queue and created match states are in process memory, lost on restart; assignments expire after one hour. No match action endpoint or client integration yet. Rating and match authority remain disabled. No Firebase rules changes.

## v0.7.5.2 integration
POST /v1/match with authenticated token and {action:'status'|'move',matchId,move:{round,actions}}. Server resolves rounds on deadline or all living players submitting. Browser polls every two seconds. Full match state is currently visible to participants; no anti-cheat confidentiality yet. Matches remain volatile, no XP or RP awarded. Earlier notes about missing client integration are superseded. No Firebase rules changes.

## v0.7.5.3c
Authenticated GET /v1/leaderboard returns sanitized top 100 and caller position from experimental award ledgers. Search is client-side within top 100. No official rating enabled. Reads entire experimental rating collection; suitable for small test population only. No Firebase rules changes.

## v0.7.5.4 SENTINEL
Strict request envelopes, per-account and socket-address in-memory limits, structured console audit logs, first move wins, three missed rounds cause elimination, 60-round cancellation without awards. No permanent bans. Socket addresses may be shared behind proxies; limits need live tuning. Recovery and multiplayer not yet live-tested. Official rating remains disabled.
