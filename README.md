# MAFIA — Online Multiplayer Social Deduction

A Node.js + Express + Socket.IO browser game starter with a dark responsive interface, room creation/joining, ready state, server-authoritative phase timers, private role delivery, scoped chat, voting, and role reference pages.

## Requirements
- Node.js 20+
- npm
- Optional MongoDB URI (the current game state is in-memory; MongoDB connection is a persistence integration point, not an active match store).

## Run locally
```bash
cp .env.example .env
npm install
npm run dev
```
Open http://localhost:3000 in several browser windows. Choose a different username in each window, create a room, join with its code, and ready players. Minimum 5, maximum 20.

## Environment
- `PORT`: HTTP port (default 3000)
- `CLIENT_ORIGIN`: allowed browser origin
- `JWT_SECRET`: reserved for authenticated profile/admin expansion; do not use a default secret in deployment
- `MONGODB_URI`: optional MongoDB connection

## Deployment
Deploy to a Node.js host that supports persistent WebSocket connections (Render, Railway, Fly.io, or a VPS). Set environment variables, run `npm install`, then `npm start`. Do not deploy the Socket.IO server as a serverless function that terminates between requests. Configure HTTPS at the host/proxy and set `CLIENT_ORIGIN` to the exact production origin.

## Current implementation boundaries
This code is a runnable multiplayer foundation, not yet a production-certified full Town-of-Salem clone. The role catalogue contains all requested role names and bilingual descriptions, but several advanced abilities (Janitor concealment, Blackmailer silence, Framer investigation manipulation, Bodyguard interception, Veteran alert, Medium messages, Tracker/Lookout reports, Arsonist dousing/ignition, Amnesiac adoption, Witch redirection, Executioner target assignment, Survivor vest charges) are catalogue-defined but not fully implemented in the resolver. The current resolver implements a limited shared action model for core target actions, Doctor protection, role blocking, basic Mafia/solo attacks, day vote and Jester vote-out. It intentionally does not claim these advanced abilities are complete.

## Security notes
- Roles are sent only in the per-player `room:state` payload through the player's own socket. Public player lists never include roles during a match.
- Every game action is checked against server-side room/player/phase/alive state.
- Chat recipients are selected server-side by channel.
- In-memory state is lost on restart; use a persistent store and distributed Socket.IO adapter before multi-instance production.
- Add authenticated identities, admin authorization, reconnect tokens, durable match history, moderation, and automated adversarial tests before public production launch.
- Do not expose `.env`; rotate secrets if leaked.

## Project layout
```text
server/
  game/roles.js       Role catalogue
  game/engine.js      Role assignment, state projection, resolution, win checks
  services/database.js MongoDB connection hook
  sockets/register.js Socket.IO room and game events
  index.js            HTTP and Socket.IO bootstrap
public/
  index.html
  css/app.css
  js/app.js
  js/lobby.js
  js/roles.js
  js/rules.js
```

## Known next engineering milestones
1. Implement per-role typed action schemas and deterministic priority pipeline.
2. Add action result receipts visible only to authorized roles.
3. Persist users, matches, stats, bans, reports and role configuration in MongoDB.
4. Add secure login, session recovery, admin RBAC and audit logging.
5. Add integration tests with multiple Socket.IO clients, race-condition tests, and mobile browser QA.
