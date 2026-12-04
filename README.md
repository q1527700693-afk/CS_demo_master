# CS Demo Master

CS Demo Master is a CS2 demo analysis and team-building platform.

## Current Status

Implemented:

- User registration and login
- JWT authentication
- Current-user endpoint
- Personal profile card
- Avatar upload and deletion
- Public profile card
- Team lobby hall: team-code sharing, virtual claimants, owner depart/kick, expiry cleanup (no chat)
- Friend list: user search, mutual friend requests, accept/reject/cancel, remove friend
- ZIP replay packages (schema 1.1.0 / 1.2.0): validation, queued rule analysis, reports, evidence, history and deletion
- Raw CS2 `.dem` upload: server-side awpy parsing, rule report, per-round map points, evidence and history
- Global v1.2 data: all-player statistics, events, sampled positions and full utility trajectories with round pagination
- Optional AI coaching analysis API (DeepSeek/OpenAI-compatible; disabled when `DEEPSEEK_API_KEY` is empty)
- AI coach tab in the replay report: improvement areas, evidence references and training suggestions
- Demo-file AI coaching queued as its own job, grounded on the parsed demo facts only
- Dust2 tactical engine: curated map/utility/tactic knowledge, tactic classification, CT defense profile, per-round site recommendations and post-round review
- Dust2 tactical report tab with team selection, rotation analysis, economy labels and evidence-backed recommendations
- Weapon/economy highlights aggregated per player: off-meta/low-cost weapons, eco first bloods, SMG/shotgun timing kills and a transparent weapon-impact score

Not implemented yet:

- Mini-game APIs
- A calibrated win-probability/tactical-choice model (no random forest/XGBoost model is trained or deployed yet)
- Maps other than Dust2 for the tactical engine
- Exact smoke line-of-sight, pre-aim scoring and voice-comms understanding
- A true pickup/drop event log (weapon changes are sampled from snapshots; they are not proof of intent)

## Recent Changes

> **Maintenance rule:** every code commit must update this section with what
> changed, which API/database contracts were affected, and what tests or smoke
> checks were run. A code commit without a README update is considered
> incomplete.

### Flash evidence context and concurrent claims

- `flashFindings` now groups blind records that belong to the same flash
  (same round/attacker and a bounded tick window), instead of treating each
  `blind_*` record as an isolated mistake.
- Every `self_flash` / `team_flash` finding carries all blind evidence IDs from
  that flash and states the enemy/teammate/self effects and durations.
- A self-flash alone is explicitly marked as context requiring review; the AI
  prompt forbids concluding that it was a bad play without the grouped effects.
- Only blinds with `duration >= 0.5s` participate in flash findings; shorter
  micro-blinds remain queryable raw evidence but cannot become a training
  finding or a hard attribution.
- The web report preserves the backend's grouped flash observation instead of
  overwriting it with the first victim's duration; the 0.5s threshold now uses
  the strongest linked blind in a group.
- Death snapshot `sampled_tick` values are checked against the death tick; a
  lag greater than 8 ticks adds a data-quality warning and prevents direct
  reload/utility attribution.
- Same-user concurrent lobby claims are idempotent at the database write.
  Multiple different users may still claim the shared code by design; the
  declared roster stays `current_players / team_size`.
- Added concurrent duplicate-claim, different-user claim and owner-permission
  tests.

### Secure Demo showcase snapshot API

- Added `GET/PUT /api/v1/users/me/demo-showcase` and public
  `GET /api/v1/users/:userId/demo-showcase`.
- Added `demo_showcases` storage with server-generated snapshots.
- The server verifies analysis ownership/completion, requires a completed AI
  report for AI mode, rejects client-submitted snapshot data, returns
  `Cache-Control: no-store`, and revokes the showcase when the source analysis
  is deleted.
- Existing report, evidence, AI and Dust2 tactical contracts are unchanged.

### Dust2 tactical engine and weapon highlights

- Added the Dust2 knowledge base, rule engine, CT defense profile, rotation
  analysis, per-round site recommendations, post-round review and weapon/economy
  highlights.
- Added the tactical-analysis report tab and additive `/teams` and
  `/dust2-summary` APIs.
- Low-cost/off-meta weapon impact is aggregated **per player**, with a
  transparent weapon-impact score and sampled weapon transitions.
- See the detailed
  [Dust2 Tactical Engine section](#dust2-tactical-engine--dust2-战术引擎) and
  [docs/weapon-economy-highlights.md](docs/weapon-economy-highlights.md).

### Sprint delivery documents

- Added two delivery/issue drafts under `docs/submissions/`:
  - `01-ai-evidence-and-flash-context.md`
  - `02-dust2-tactical-engine-and-weapon-impact.md`
- Added the two provided development photos under
  `docs/submissions/assets/`.
- Captured real after-fix screenshots from the running UI:
  grouped flash evidence and the Dust2 tactical-analysis tab. The final
  screenshots were recaptured from `http://120.27.206.217/` after deploying
  the latest frontend and backend. No old UI screenshot was retained, so the
  submission follows the template's "after-only if no before screenshot" rule.

### Commit checklist

```text
[ ] What changed is described above.
[ ] Affected API/schema/deployment changes are documented.
[ ] Tests or live smoke checks are reported.
[ ] Known limitations are stated.
```

## Demo File Analysis

`POST /api/v1/demo-analyses` takes a raw CS2 demo (multipart `file`, up to 512 MiB)
and runs the full chain on the server:

```text
.dem → parser/parse_demo.py (awpy) → rules → report + rounds + map points + evidence
                                              ↘ AI coach (POST /demo-analyses/:id/ai)
```

Server requirements: Python 3.11+ with `awpy` installed for the interpreter the
backend probes (or set `DEMO_PARSER_PYTHON`). `GET /api/v1/demo-analyses/parser`
reports whether the parser and the AI provider are ready.

Design, contracts and failure matrix: [docs/ai-demo-analysis-design.md](docs/ai-demo-analysis-design.md).
Parser installation and CLI: [parser/README.md](parser/README.md).


## Dust2 Tactical Engine / Dust2 战术引擎

> **Scope:** Dust2 only. The engine is a deterministic fact extractor and
> explainable recommendation layer. It is **not** a trained win-probability model.
> The LLM receives facts produced here; it does not invent the tactics.

### 1. What the engine is trying to answer

The normal replay report answers questions such as:

```text
How many kills did the target player get?
What was the ADR?
Which utility events happened?
```

The Dust2 tactical engine answers different questions:

```text
What did our team try to do this round?
Did we actually execute the plan?
Which CT site looks weaker after the first few rounds?
How fast did the opponent rotate from the opposite site?
When they knew we were hitting A, did they abandon B?
Should the next round go A or B?
If we lost, was it economy, first death, missing utility or not following the plan?
If we won, who opened the round?
Which player produced unusual value with an R8, Deagle, dual-wield, SMG or shotgun?
```

### 2. End-to-end pipeline

```text
raw .dem
  ↓
parser/parse_demo.py (awpy)
  ↓
all-player samples + kills + utility + bomb + economy
  ↓
team selection and side tracking across halftime
  ↓
round timeline normalization
  ↓
deterministic tactical fact extraction
  ↓
┌─────────────────────────────────────────────────────────────┐
│ tactic classification                                       │
│ execution checks against tactic templates                   │
│ CT defense profile                                          │
│ site recommendation                                         │
│ post-round review                                           │
│ weapon/economy highlights                                   │
└─────────────────────────────────────────────────────────────┘
  ↓
evidence-linked facts
  ↓
DeepSeek API writes the Chinese coach narrative
```

The engine only uses information available before the decision point when
recommending a site. The post-round review is a separate layer: it may use the
actual outcome to explain what happened, but it never feeds that outcome back
into the recommendation for the same round.

### 3. Dust2 knowledge base

The knowledge pack lives in:

```text
knowledge/dust2/
├── zones.json
├── utility.json
├── tactics.json
├── meta.json
├── sources.json
├── sources.md
├── callouts.md
├── validation-notes.md
└── recommendation-design.md
```

Current v0.1 contents:

```text
19 个 Dust2 区域
8 个逻辑出生位
10 个核心道具意图
6 个战术模板
6 个来源/校验记录
```

The zone file contains radar/world calibration, callout aliases and draft
polygons. It includes, among others:

```text
t_spawn / ct_spawn
a_site / a_long / long_doors / a_long_pit
a_short / a_short_stairs / catwalk
mid / mid_doors / xbox
b_tunnel / lower_tunnels / upper_tunnels
b_window / b_site
ct_ramp / t_ramp
```

`b_window` is the team-facing **狗洞 / B窗口 / B洞窗口**. Team aliases are kept
separate from the engine's stable zone IDs:

```text
匪家左手方向 -> B洞 / B通
中间方向     -> 中路
右手方向     -> A大
B洞下层       -> lower_tunnels
B洞上层       -> upper_tunnels
狗洞 / B窗口  -> b_window
B包点         -> b_site
```

Directional terms are display aliases only. The engine classifies by world
coordinates and zone IDs because player view direction and side changes make
left/right unreliable.

The strategy templates currently include:

```text
T side:
- A 大快打
- B 洞 rush
- A 小夹 A
- 中路默认 / 假打转点

CT side:
- CT 常规默认
- CT A 大前压
```

Every template records:

- required spawn slots
- required/optional utility
- required map areas
- ordered execution steps
- success conditions
- known failure modes
- detection rules
- adaptations when the opponent rotates/plays passively
- confidence and validation status

### 4. Team selection and sides

The engine accepts:

```text
demo team_clan_name
SteamID roster
T / CT (debug-only side selection)
```

A team selected by roster is followed through halftime: if the team starts T and
switches to CT, the engine evaluates the correct side for each round. Persistent
binding between a demo team and a CS Demo Master software account is intentionally
deferred.

### 5. Timeline normalization

The parser emits all-player samples, kills, utility events, bomb events and
round economy. The tactical layer adds:

- starts movement analysis at `round.freeze_end_tick`, not `round.start_tick`
- maps world positions to Dust2 zones and draft polygons
- recognizes the logical side of each team in each round
- maps utility detonations to target zones
- infers missing smoke/fire throwers from grenade trajectories when possible
- keeps event IDs so later AI claims can point back to evidence

Utility throwers are often `null` in CS2 demos. The engine infers a thrower from
the nearest player sample to the grenade's first trajectory point (or the nearest
molly endpoint for fires), then marks the attribution as `medium` or `low`
confidence. It must never be presented as a certainty.

### 6. Tactic classification

For a selected team and round, the engine counts distinct players entering known
areas in the early action window, checks utility events, first contact, bomb site
and round economy, then returns tactic candidates.

Current T-side detections:

```text
dust2_t_a_long_rush
dust2_t_b_tunnel_rush
dust2_t_a_short_split
dust2_t_mid_default_fake
```

Current CT-side detections:

```text
dust2_ct_default
dust2_ct_a_long_pressure
```

The bomb site is a strong objective signal. For example:

```text
early B tunnel pressure + final A plant
```

is treated as a fake/default-rotate candidate, not blindly as a B rush.

The engine returns `confidence: draft` and evidence facts. It does **not** claim
that a tactic was optimal just because it was classified.

### 7. Execution checks

Every tactic template has structured requirements:

```text
required_zone_presence
required_spawn_slots
required_utility
steps with role/action/deadline
success conditions
failure modes
```

The engine compares the actual round to the template and returns checks such as:

```text
zone:a_long            passed
spawn:t_a_long_first   passed
utility:mid_fast_smoke missing
```

This separates two different questions:

```text
1. Was the plan a reasonable choice for this round?
2. Was the chosen plan actually executed?
```

A good plan can fail because nobody threw the smoke; a bad plan can be rescued by
individual aim. The UI/report should distinguish these cases.

### 8. CT defense profile

The scouting profile uses the first few CT rounds of the opponent (default
`scoutRounds = 6`) and only rounds before the target round.

For each CT round it extracts:

- end-of-setup initial A/B/mid presence
- first contact area
- planted site
- whether CT won or lost after the plant
- which CT players rotated from the opposite site to the target site
- rotation seconds and rotation speed
- whether the opposite site was left empty
- first CT death site and whether it was traded
- economy context

The resulting profile contains:

```text
initial average setup
plant counts by site
hold rate by site
rotation sample count
rotation speed / average seconds
abandoned opposite-site count
untraded first-death counts
confidence (low / medium)
```

The old misleading metric "A 回防时间 0.2 秒" has been removed. A rotation is now
only counted when an initial opposite-site defender actually reaches the target
site. If no such movement is observed, the output says:

```text
未观察到有效转点
```

It does not turn a sample interval into a rotation time.

### 9. Site recommendation

For each upcoming T round, the engine computes a transparent A/B score using
information available before that round:

```text
CT initial defender imbalance
CT hold-rate difference
CT rotation-time difference
our spawn-route advantage
our smoke/flash inventory
our previous A/B attempts and wins in this match
our economy and enemy economy
```

The output includes:

```text
primary_site
secondary_site
recommended_tactic_id / recommended_tactic_name
site_scores
spawn_labels (human-readable)
economy labels
reasons
risks
confidence
round review
```

Economy labels are translated to:

```text
pistol -> 手枪局
eco -> 经济局
force -> 强起/半起
full -> 长枪局
```

Spawn labels are translated to human language, for example:

```text
t_a_long_first -> A 大第一身位
t_awper_mid -> T 中门狙位
t_b_tunnel_first -> B 洞第一身位
t_mid_fast_smoke -> 中门快烟位
t_short_first -> A 小第一身位
```

Risks focus on our own situation rather than vague "the opponent may be alert":

- short gun / economy disadvantage
- short guns are worse on long A-long duels
- no A-long or B-tunnel first spawn evidence
- no smoke or no flash
- opponent rotation speed, only when actually sampled
- low sample count

Site scores are **heuristic scores**, not probabilities. They explain why the
engine prefers a site; they are not calibrated `P(win)` values.

### 10. Post-round review

For every recommended round the summary also returns a review:

```text
actual outcome (win/loss)
actual site / actual primary tactic
whether the team followed the recommended site
opening credit (who got the first kill)
opening death (who died first)
economy of both teams
loss causes
win credits
suggestions for the next round
```

If the team loses, causes may include:

```text
economy/gun disadvantage
did not execute the recommended site
our first death
missing required utility/zone/spawn conditions
no bomb plant
```

If the team wins, the review names the opening player and says whether the
actual direction matched the recommendation. If the evidence is insufficient,
it says so instead of inventing a cause.

### 11. Weapon and economy highlights

Low-cost/off-meta impact is aggregated **per player**, not per weapon event. A
player gets one highlight card containing all relevant weapons.

The engine extracts:

- R8 revolver, Desert Eagle, dual-wield pistols
- SMGs and shotguns
- eco/force/pistol-round kills
- first bloods with low-cost weapons
- multi-kill rounds with special weapons
- approximate weapon cost
- per-player weapon-impact score
- normal top-weapon profile for AK/M4/AWP context

Example output shape:

```json
{
  "player_name": "豆腐干号",
  "kills": 7,
  "first_bloods": 2,
  "economy_kills": 6,
  "multi_kill_rounds": 2,
  "weapons": [
    { "weapon_label": "MAC-10", "kills": 2, "first_bloods": 1 },
    { "weapon_label": "MP9", "kills": 2, "first_bloods": 0 },
    { "weapon_label": "PP-Bizon", "kills": 1, "first_bloods": 1 }
  ],
  "reason": "本场低成本/高影响武器集中在 ..."
}
```

The AI prompt receives `weapon_highlights`, `weapon_profiles`,
`player_weapon_impact` and sampled `weapon_transitions`. It is instructed to:

- use ordinary AK/M4/AWP only briefly
- highlight special/low-cost weapons only when impact is evidenced
- cite `evidence_ids`
- state "sample is small" when appropriate
- treat weapon transitions as snapshots, not a confirmed pickup/drop log

### 12. Evidence and confidence contract

The engine distinguishes:

```text
verified  — checked against a real demo/in-game
community — public convention, needs demo check
draft     — initial knowledge, never hard blame
unknown   — no data, no claim
```

It avoids saying:

```text
A definitely threw a bad smoke
```

when the parser cannot prove the smoke's line-of-sight effect. The current
engine can report observed landing/timing/rotations and candidate issues, then
the AI must phrase limitations explicitly.

### 13. API and UI

The existing report contracts remain unchanged. Additive Dust2 endpoints:

```http
GET /api/v1/demo-analyses/:id/teams
GET /api/v1/demo-analyses/:id/dust2-summary?team=<team>&maxRounds=10&scoutRounds=6
```

The Dust2 summary includes:

```text
scout_defense_profile
round_recommendations
own_tactic_summary
weapon_highlights
weapon_profiles
player_weapon_impact
weapon_transitions
limitations
```

The web report exposes a new:

```text
战术分析
```

tab. It is available for cloud-uploaded `.dem` reports and shows the opponent CT
profile, per-round site recommendations, post-round review and weapon/economy
highlights. The old overview, rounds, utility, AI and data tabs are unchanged.

### 14. What is deliberately not done

- No random forest/XGBoost/trained win-probability model yet.
- No claim that heuristic site scores are calibrated probabilities.
- No exact pickup/drop event log; `weapon_transitions` are sampled changes.
- No smoke line-of-sight/occlusion solver yet; smoke landing/timing is observed,
  not a definitive visual check.
- No pre-aim scoring.
- No voice-comms or intent understanding.
- No maps other than Dust2 in the tactical engine.
- No cross-match persistent team/opponent profile yet.

### 15. Validation status

The first five local Dust2 demos were used to calibrate the parser and engine:

```text
5 demos
108 parsed rounds
all de_dust2
```

Calibration corrected:

- freeze-time misclassification
- CT spawn location
- T spawn radius
- radar polygons and B-window/dog-hole distinction
- utility thrower inference
- bomb-site-aware fake/rotate classification
- misleading retake-time display
- human-readable spawn/economy labels

Automated checks include:

```text
Dust2 knowledge structural validation
tactic classification tests
CT defense profile tests
site recommendation tests
post-round review tests
utility attribution tests
weapon/economy aggregation tests
AI fact shape and prompt-regression tests
```

### 16. Main files

```text
knowledge/dust2/                  curated map/utility/tactic knowledge
backend/src/services/dust2Knowledge.js
backend/src/services/dust2Tactics.js
backend/src/services/dust2Defense.js
backend/src/services/utilityAttribution.js
backend/src/services/weaponImpact.js
backend/src/services/aiAnalysis.js
backend/src/routes/demoAnalyses.js
backend/scripts/analyze-dust2-parse.js
backend/scripts/analyze-dust2-match.js
frontend/src/features/replay/ReviewDust2.vue
frontend/src/features/replay/cloud-api.ts
docs/weapon-economy-highlights.md
docs/ai-demo-analysis-design.md
```

### 17. Roadmap

```text
1. Manually validate more Dust2 demo rounds.
2. Calibrate overlapping callout polygons and utility lineups.
3. Add a true utility/smoke-effect layer where demos provide enough data.
4. Add a player-composite score (currently only weapon-impact score exists).
5. Collect enough labeled rounds before training any tactical-choice model.
6. Keep the LLM as a narrator over evidence; never let it invent tactical facts.
```

## Replay Analysis Documentation

- [Architecture, implementation, APIs and future LLM integration (中文)](docs/replay-analysis-design.md)
- [Demo file parsing and demo AI design (中文)](docs/ai-demo-analysis-design.md)
- [Backend usage and integration](backend/REPLAY.md)
- [Global v1.2 integration and pagination](backend/REPLAY_V12.md)
- [Acceptance results and deployment checks](backend/REPLAY_ACCEPTANCE.md)

Rule-based replay analysis works without an LLM. The optional AI coaching
endpoint reads the compact rule report, calls a configured OpenAI-compatible
provider, validates the returned JSON and evidence references, and stores
`ai-report.json`. Without a key the endpoint returns `50300` and the base report
continues to work normally.

## Modules

```text
frontend/   Vue 3 web frontend
backend/    Node.js + Express API
parser/     Demo parsing (Python + awpy) and the .dem → JSON contract
ai/         AI analysis prompts and service layer
docs/       API and design documents
deploy/     Deployment configuration
```

## Tech Stack

- Frontend: Vue 3 + Vite
- Backend: Node.js 22+ + Express
- Database: SQLite via `node:sqlite`
- Auth: JWT + bcryptjs
- Uploads: multer + sharp
- Demo Parser: Python + awpy
- AI: LLM API for demo log analysis

## Backend Quick Start

```bash
cd backend
npm install
npm run dev
```

Server:

```text
http://localhost:8000
```

Health check:

```text
GET http://localhost:8000/api/v1/health
```

Raw demo uploads (`/api/v1/demo-analyses`) additionally need the Python parser:

```bash
python -m venv parser/.venv
parser/.venv/Scripts/python.exe -m pip install awpy    # Windows
parser/.venv/bin/python -m pip install awpy           # macOS / Linux
```

Without it the API still starts; only demo uploads answer `50310`. See
[parser/README.md](parser/README.md).

Copy `backend/.env.example` to `backend/.env` if you need to override `PORT`,
`JWT_SECRET`, `DB_PATH`, `UPLOAD_DIR`, `LOBBY_TTL_HOURS` or the optional
`DEEPSEEK_*` / `AI_*` variables.

## Frontend Integration

### Base URL

Local backend:

```text
http://localhost:8000
```

API base:

```text
http://localhost:8000/api/v1
```

CORS is enabled on the backend.

### Response format

All endpoints return:

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

Errors use:

```json
{
  "code": 40001,
  "message": "Invalid credentials",
  "data": null
}
```

### Auth flow

1. Register or login.
2. Read `data.access_token`.
3. Store the token on the frontend.
4. Send it on protected requests:

```http
Authorization: Bearer <access_token>
```

Register:

```http
POST /api/v1/auth/register
Content-Type: application/json
```

```json
{
  "username": "player_one",
  "password": "12345678",
  "nickname": "Player One"
}
```

Login:

```http
POST /api/v1/auth/login
Content-Type: application/json
```

```json
{
  "username": "player_one",
  "password": "12345678"
}
```

Both return:

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "access_token": "jwt-token",
    "token_type": "bearer",
    "user": {
      "id": 1,
      "username": "player_one",
      "nickname": "Player One",
      "avatar_url": null,
      "created_at": "2026-10-17T12:30:27.000Z"
    }
  }
}
```

Example frontend request:

```js
const response = await fetch("http://localhost:8000/api/v1/auth/login", {
  method: "POST",
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    username,
    password
  })
});

const result = await response.json();
const token = result.data.access_token;
```

### Profile APIs

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/users/me` | yes | Current account |
| GET | `/api/v1/users/me/profile` | yes | My profile card |
| PATCH | `/api/v1/users/me/profile` | yes | Update profile |
| GET | `/api/v1/users/:userId/profile` | no | Public profile card |
| POST | `/api/v1/users/me/avatar` | yes | Upload avatar (`multipart/form-data`, field `file`) |
| DELETE | `/api/v1/users/me/avatar` | yes | Delete avatar |

Profile update example:

```json
{
  "signature": "AWP main, want a team for Mirage.",
  "steam_id": "76561197960287930",
  "steam_friend_code": "12345678",
  "wanmei_id": "PW_10086",
  "5E_id": "8899",
  "skill_level": "完美 C+",
  "looking_for": "想找固定车队"
}
```

All platform fields (`steam_id`, `steam_friend_code`, `wanmei_id`, `5E_id`) are optional.

### Avatar URL

The API returns a relative avatar URL, for example:

```text
/uploads/avatars/1/9f8c2b1d.jpg
```

The frontend should prefix it with the backend origin:

```js
const avatarUrl = user.avatar_url
  ? "http://localhost:8000" + user.avatar_url
  : "/default-avatar.png";
```

Avatar upload rules:

- JPG, PNG or WebP
- Maximum 2 MB
- Server resizes to 512x512 JPEG
- `multipart/form-data` field name must be `file`

### Lobby APIs

The lobby hall is a **team-code sharing board**. The owner declares the team
size and how many players are already in the team (5-player team with 4 players
= 4缺1), then publishes the in-game team code. A visitor who clicks "join" gets
the code and appears as a **virtual claimant**; this does not fill the roster or
remove the post from the hall.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/lobbies` | optional | Hall of short-handed teams (`page`, `pageSize`, `mode`) |
| POST | `/api/v1/lobbies` | yes | Publish a team and its team code |
| GET | `/api/v1/lobbies/:lobbyId` | optional | Detail and virtual claimants |
| POST | `/api/v1/lobbies/:lobbyId/claim` | yes | Reveal the code and create a virtual claim (`/join` alias) |
| DELETE | `/api/v1/lobbies/:lobbyId/claim` | yes | Cancel my virtual claim (`/leave` alias) |
| POST | `/api/v1/lobbies/:lobbyId/depart` | yes | Owner发车: hide the post and stop claims |
| DELETE | `/api/v1/lobbies/:lobbyId/claimants/:userId` | yes | Owner kicks a virtual claimant |
| DELETE | `/api/v1/lobbies/:lobbyId` | yes | Owner removes the post |

`GET` list/detail are public. Sending a token adds the caller's `is_owner` /
`is_claimed` flags; an invalid token is still rejected with `40002`.

Create example:

```json
{
  "title": "Mirage 4缺1",
  "description": "AWP main, looking for a support player.",
  "mode": "premier",
  "map": "Mirage",
  "region": "Asia",
  "skill_level": "完美 C+",
  "team_size": 5,
  "current_players": 4,
  "team_code": "CS2-MIRAGE-8899"
}
```

Rules:

- `team_size` is 2-10 and `current_players` is 1 to `team_size - 1`.
- `team_code` is 4-64 characters. It is returned only to the owner and to users
  who have claimed it; public responses get `null`.
- Claiming does not change `current_players` or `slots_needed`. The team stays
  in the hall and the claimant is listed under `claimants` as a virtual player.
  Multiple people may claim the same code; CS2 decides who actually joins.
- The owner can **发车** with `POST /api/v1/lobbies/:lobbyId/depart`: the post
  leaves the hall, is hidden from everyone except the owner, and stops accepting
  claims. Existing claimants also lose access to the post.
- The owner can kick a virtual claimant with
  `DELETE /api/v1/lobbies/:lobbyId/claimants/:userId`. The kicked user disappears
  from `claimants` and cannot claim that post again.
- The owner deletes the post with `DELETE /api/v1/lobbies/:lobbyId` once the
  team is formed. Posts also expire automatically (`LOBBY_TTL_HOURS`, default
  24 hours).
- The frontend should route to this hall right after login; the list already
  contains only short-handed, unexpired teams.

There is intentionally no chat or messaging endpoint.

### Friends APIs

Friendships are mutual and private: a request must be accepted before either
user appears in the other's list. Every endpoint below requires
`Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/users/search?q=...` | Find users by username/nickname (`page`, `pageSize`) |
| POST | `/api/v1/friends/requests` | Send a request (`{ "user_id": 7 }`) |
| GET | `/api/v1/friends/requests` | Pending incoming/outgoing requests + `incoming_count` |
| POST | `/api/v1/friends/requests/:requestId/accept` | Recipient accepts |
| POST | `/api/v1/friends/requests/:requestId/reject` | Recipient rejects |
| DELETE | `/api/v1/friends/requests/:requestId` | Requester cancels |
| GET | `/api/v1/friends` | My accepted friends (`page`, `pageSize`) |
| DELETE | `/api/v1/friends/:userId` | Remove a friend for both users |

Search results include a `relationship` field: `none`, `incoming_request`,
`outgoing_request` or `friend`. Rejected/cancelled requests and removed friends
can be requested again later. The caller cannot add themselves, cannot create a
duplicate request, and cannot accept/reject the wrong side of a request.

## AI Coaching Integration

The replay report is the source of truth. The AI module only receives compact
facts such as modules, findings, key rounds, movement summary and data quality;
it does not receive the full map or raw ZIP.

Configure on the server only:

```env
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
AI_TIMEOUT_MS=60000
AI_MAX_TOKENS=2000
AI_PROMPT_VERSION=coach-1.0.0
```

If `DEEPSEEK_API_KEY` is empty, the backend stays healthy and the AI endpoints
return `not_configured` / `50300`.

Endpoints:

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/analyses/:analysisId/ai` | Read existing AI coaching result or status |
| POST | `/api/v1/analyses/:analysisId/ai` | Generate AI coaching result from a ready report |

The current implementation is synchronous and returns after the provider call.
A queued AI task can be added later without changing the base report contract.

## Production Build and Deployment

The combined deployment branch contains the Vue frontend and Node backend.
Build the frontend with pnpm:

```bash
cd frontend
pnpm install --frozen-lockfile
pnpm build
```

The output is `frontend/dist/`. Serve it with Nginx and proxy `/api/` and
`/uploads/` to the backend on `127.0.0.1:8000`.

See [deploy/README.md](deploy/README.md) for:

- production environment variables
- systemd service example
- Nginx root-domain and `/cs2/` subpath examples
- persistent directories and smoke-test steps

AI is optional. If `DEEPSEEK_API_KEY` is empty, AI endpoints return `50300` and
the rule report remains available.

## API Documentation

Full API details:

- [docs/api-v1.md](docs/api-v1.md)

## Backend Tasks

- [backend/TASKS.md](backend/TASKS.md)

## Team

- Backend Team
- Frontend:
- Parser:
- AI:
- Docs / QA:
