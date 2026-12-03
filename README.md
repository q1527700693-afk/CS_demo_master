# CS Demo Master Frontend

CS Demo Master is a Vue 3, Vite, and TypeScript workspace for reviewing CS2 matches, practicing aim, and finding teammates. The project was built by a software engineering course team. The main frontend source lives in `front_end/`.

## Release v1.4.0

- The overview has a simpler layout and shorter copy. Use the sidebar to switch between light and dark themes. The browser remembers the selection, and the startup screen uses it from the first frame.
- The overview shows the signed-in player's personal bests for five training modes, using results recorded for that account in the current browser. The training results section has been removed from public player profiles.
- Lobby posts identify the platform before users claim a code, show open slots and claim counts separately, and let the captain and claimants copy teammates' saved IDs for that platform. The change uses the existing lobby and player-card APIs. Verification passed 95 frontend tests and 14 browser integration checks.
- See the [release history](docs/RELEASE.md) for earlier changes.

### Earlier releases

- **v1.3.3** displays scores from the selected player's team perspective and can recover Rating and utility damage for older reports. Trajectory playback interpolates positions at 0.1-second intervals. Radar coverage includes Cobblestone and other added maps.
- **v1.3.1** updates utility damage, key performances, trades, economy, individual Rating, and overview status. A follow-up records actual per-player throw counts across all six utility types and fixes web caching and update checks in open tabs. See the [review notes](docs/REVIEW-v1.3.1.md), [throw-count fix](docs/UTILITY-v1.3.1.md), [web update deployment](docs/WEB-UPDATE-v1.3.1.md), and [handoff guide](HANDOFF.md).
- **v1.3.0** adds Dust2 tactical analysis, weapon highlights, rotations, and round-by-round review. See the [interface notes](docs/CLOUD-DEMO-v1.3.0.md) and [handoff guide](HANDOFF.md) for deployment and GitHub delivery.

## Run locally

From the full workspace on Windows, double-click `start-local.cmd` in the parent directory to start the frontend and backend and open the site. Run `stop-local.cmd` to stop the services launched by the script. See the [local testing guide](../%E6%9C%AC%E5%9C%B0%E6%B5%8B%E8%AF%95%E8%AF%B4%E6%98%8E.md).

To run the frontend by itself on Windows, double-click `start.cmd` in this directory and open the address printed in the terminal, usually `http://127.0.0.1:5173`. Press Ctrl+C in that terminal to stop the server. The launcher can use an installed pnpm or npm, or the Node.js runtime bundled with Codex on the development machine.

With Node.js installed, run these commands from the frontend directory.

```powershell
npm install
npm run dev
```

Use Node.js 20.19+ or 22.12+. A current LTS release is recommended. To use the included `pnpm-lock.yaml`, run `pnpm install` followed by `pnpm dev`. The project includes `public/mockServiceWorker.js`. Run `npm run mock:init` after updating MSW.

Account and profile features require the backend, which defaults to `http://127.0.0.1:8000`. See [account and profile integration](docs/AUTH-PROFILE-INTEGRATION.md) for the backend branch, startup commands, and configuration.

### Startup screen

Opening or refreshing the app plays the muted video at `public/media/startup.mp4`. The screen stays visible for at least two seconds and closes once the app is ready, even if the video is still playing. The video loops during a longer startup and plays only when the app opens or a full refresh occurs. The progress bar reaches 100% after initialization and the two-second minimum. See the [startup screen guide](docs/STARTUP-SPLASH.md) for loading and recovery behavior.

## Features

- Responsive workspace layout, navigation, routing, a 404 page, and loading, empty, and error states.
- Username registration and sign-in, JWT session restoration, local sign-out, expired-session handling, and redirects for protected pages.
- Player profiles with optional platform accounts, a separate Steam friend code, a bio, skill level, teammate preferences, and accounts for other games.
- Avatar upload, replacement, and removal, with immediate updates in the top bar. Accepted formats are JPEG, PNG, and WebP up to 2 MB.
- Public player profiles at `/players/:userId`, with shareable links and lookup by player ID.
- Player search by username or nickname, friend lists, requests, acceptance, rejection, withdrawal, and removal. Public profiles use the same relationship status.
- Account-specific personal bests for five training modes in the browser, with results compared by training parameters. Player profiles reserve space for a future Demo analysis showcase.
- Four-stage Demo processing, a local parser connection, ZIP upload, analysis reports, utility trajectories, review history, and retries. Live analysis uses the backend.
- Live campus lobbies with mode filters, pagination, publishing, claiming or releasing a slot, shareable detail links, and leader controls to start the lobby, remove members, or delete it.
- The full VECTOR aim trainer with five modes, settings, practice, results, history, and tutorials.
- Per-module mock API switches, a shared HTTP layer, shared types, API documentation, and a module registry for feature flags and lazy loading with retry.

The frontend bundles the teammate's VECTOR runtime files as byte-for-byte copies. VECTOR provides the training interface, results, and history. See [player profiles and friends](docs/PLAYER-CARDS-AND-FRIENDS.md) and [game integration](docs/GAME-INTEGRATION.md) for the integration boundaries.

## Backend configuration

Copy `.env.example` to `.env.local` for local development.

```dotenv
VITE_API_BASE_URL=/api/v1
VITE_PROXY_TARGET=http://127.0.0.1:8000
VITE_MOCK_AUTH=false
VITE_MOCK_PROFILE=false
VITE_MOCK_REPLAY=false
VITE_LOCAL_PARSER_URL=http://127.0.0.1:8877
```

Authentication, profiles, and reviews each have an optional mock switch. Friends and lobbies always use the backend. Restart the development server after changing environment variables.

Vite proxies `/api` and avatar requests under `/uploads` in development. With a full URL in `VITE_API_BASE_URL`, configure the backend to allow the frontend origin. Avatar URLs are resolved against the API host. In production, disable all mock switches and configure a same-origin reverse proxy or backend CORS. Treat all `VITE_` values as public because they are included in the frontend bundle.

Test identity-related modules together. When real authentication is enabled alongside a mock module, that module uses the restored signed-in user as its local demo identity.

### Demo mode

For an offline account and profile demo, set `VITE_MOCK_AUTH=true` and `VITE_MOCK_PROFILE=true` in `.env.local` and restart the frontend. Use the demo account button or enter the credentials below. Set `VITE_MOCK_REPLAY=true` to try the review demo.

```text
Username: demo_player
Password: Demo123456!
```

Mock profiles and review records are stored in the browser. Credentials for newly registered mock accounts last for the current page session. Use the demo account again after refreshing. The backend stores real accounts and player profiles in SQLite, while the frontend keeps the JWT.

Mock uploads check the extension, file size, and whether the file is empty. The demo uses fixed synthetic data to show the four-stage review flow and provides a five-file sample package for download. Its utility chart plots sample world coordinates in two dimensions. Live Demo parsing, map radar overlays, floor detection, and coverage analysis are outside this mock flow.

## Project structure

```text
src/app/                 Routing, module registry, and feature settings
src/layouts/             Shared layouts
src/components/          Reusable UI components
src/api/http.ts          Fetch, uploads, and shared error handling
src/stores/              Authentication state and global notifications
src/types/               Account and profile contracts and shared types
src/features/auth/       Sign-in and registration
src/features/profile/    Player profiles
src/features/replay/     ZIP upload, processing status, and reports
src/features/lobby/      Campus lobbies
src/features/training/   Vue integration for the aim trainer
src/mocks/               Independent mock API layer
public/vector-trainer/   Bundled VECTOR runtime
scripts/sync-training.mjs Synchronize training assets and record SHA-256 checksums
docs/                    API collaboration and game integration guides
```

Keep pages, components, and API code for a feature in its own directory under `src/features/`. Pages access backend data through the feature's `api.ts`. Place shared UI in `src/components/` and shared account state in the auth store. Register routes, navigation entries, and module availability in `src/app/modules.ts`.

See the [module update guide](docs/MODULE-UPDATES.md) for feature entry points. Use the `VITE_FEATURE_*` flags to control feature availability independently of the mock switches. A disabled module is hidden from the navigation and shows an unavailable state when opened through an existing link. Restart development after changing environment variables, and rebuild and deploy for production updates. Updates are delivered through new code and asset builds.

### VECTOR trainer

The `/training` page uses the trainer's `mountTrainer` interface and calls `destroy` when the user leaves. The development and build scripts sync runtime assets from `../training/CSPlatform/aim-trainer` when that source is present. Run `npm run training:sync` to sync manually. The bundled runtime is used in a standalone frontend checkout and is loaded on demand by the training page.

VECTOR keeps its native scoring, browser-local history, and export features. Its native history is shared within the browser. The overview's personal bests are stored separately by account within that browser. Both kinds of training data are local to the browser.

### API contracts

The [Demo analysis handoff](docs/analysis-handoff/README.md) includes OpenAPI, schemas, types, sample ZIP packages, and example reports. Use the agreed API contract when implementing changes and update the relevant feature's `api.ts` and types. See the [API contract notes](docs/API-CONTRACT.md) for differences between modules. Accounts, profiles, friends, lobbies, and reviews have been integrated with the backend. Training currently stores results in the browser.

## Verify and deploy

```powershell
npm run typecheck
npm test
npm run test:social    # Friends, lobbies, and profiles with an isolated backend database
npm run test:analysis # Optional mock browser test requiring Playwright and Chrome
npm run build
npm run preview
```

Serve the generated `dist/` directory over HTTP or HTTPS. Configure the host to serve `index.html` for SPA routes and give the `/api` and `/uploads` backend proxies precedence over that fallback. The training page loads its runtime on demand, and report pages load the chart library.

The frontend reads `access_token` from the backend and sends it as a Bearer token. Signing out clears the local token. A token that the server has yet to revoke remains valid until it expires.

Public deployments have loaded stored matches and reports from the backend in **My Reviews** since v1.0.1. Use localhost or `127.0.0.1` for the local `/local` parser and review library. This flow requires `crypto.subtle` in a secure context. Use HTTPS for public deployment where available. ZIP uploads and cloud reviews go through `/api/v1`.

## Export a real Demo locally

The local awpy parser in `../local_parser/` converts a real Demo to a ZIP package. Start it with `start-local-parser.cmd` from the workspace root and enter the token from `local_parser/token.txt` into the review page. The parser listens on port 8877 by default.

1. Open a new review and choose the local parser and ZIP export flow.
2. Enter the player nickname and select the `.dem` file.
3. Load the player list, select the SteamID, and confirm the selection.
4. Compute and download the ZIP. Upload the ZIP manually if needed. The original Demo stays local.

See the [local parser guide](../local_parser/README.md) for installation, caching, and known data limits. Detailed packages use schema 1.1.0 and include the target player's damage, shots, items, economy, state samples, and related context. See the [detailed data specification](docs/analysis-handoff/DETAILED-DATA-v1.1.md). Older schemas and mock packages use 1.0.0.
