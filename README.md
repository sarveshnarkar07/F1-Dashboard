# F1-Dashboard v3

Pure-Rust **OpenF1** ingestion + analytics API with a **TanStack + shadcn-style** React
frontend. The legacy Streamlit app (`f1-dashboard.py`) and FastAPI service
(`f1_dashboard/`) are preserved for reference; `mobility-ps.py` is unrelated and
untouched.

```
apps/api   Axum + Tokio + Reqwest (rustls) + governor + moka + zstd + ts-rs
apps/web   Vite + React 19 + TypeScript (strict) + TanStack Router/Query/Table + ECharts + Tailwind v4
packages/bindings   ts-rs generated TypeScript contracts (committed)
scripts    smoke.ps1, dev.ps1, install-opentunnel.sh, wsl-reach.sh
```

## Quick start

Prerequisites: Rust 1.82+, Node 20+, pnpm 9+.

```bash
# API  → http://127.0.0.1:8787
cargo run -p f1-api

# Web  → http://localhost:5173
pnpm --dir apps/web install
pnpm --dir apps/web dev
```

Or start both with:

```powershell
powershell -File scripts/dev.ps1
```

The client uses a relative `/api/v1`: in dev, Vite proxies it to `127.0.0.1:8787`;
in production, the Rust server serves the built SPA and the API from one origin.

### Single-origin production

```bash
pnpm --dir apps/web build      # writes apps/web/dist
cargo run -p f1-api            # serves dist + API at http://127.0.0.1:8787
```

Set `F1_WEB_DIST` to serve a different build directory.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `F1_HOST` | `127.0.0.1` | Bind address |
| `F1_PORT` | `8787` | Bind port (falls back to `PORT`) |
| `OPENF1_BASE_URL` | `https://api.openf1.org/v1` | Upstream base |
| `F1_RATE_PER_SECOND` | `2` | Sustained rate (token bucket) |
| `F1_RATE_BURST` | `3` | Per-second burst |
| `F1_RATE_PER_MINUTE` | `30` | Independent per-minute ceiling |
| `F1_MAX_RETRIES` | `4` | 429/5xx retry budget (exponential backoff) |
| `F1_CACHE_ENABLED` | `true` | Two-tier cache on/off |
| `F1_CACHE_DIR` | `./cache` | Disk cache root |
| `F1_WEB_DIST` | `apps/web/dist` | Built SPA served at `/` |
| `F1_ALLOWED_ORIGINS` | `http://localhost:5173,…` | CORS allow-list |

## API surface

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness |
| GET | `/api/v1/meta` | Runtime limits + available years |
| GET | `/api/v1/years` | Seasons (2023+) |
| GET | `/api/v1/meetings?year=` | Grand Prix list |
| GET | `/api/v1/meetings/:key/sessions` | Sessions for a meeting |
| GET | `/api/v1/sessions/:key/drivers` | Entry list |
| GET | `/api/v1/sessions/:key/overview` | Laps, drivers, classification |
| GET | `/api/v1/sessions/:key/laps` | Lap analysis + fastest laps |
| GET | `/api/v1/sessions/:key/telemetry?driver1=&driver2=&lap1=&lap2=` | Distance-aligned comparison |
| GET | `/api/v1/sessions/:key/positions` | Position bump series + pit markers |
| GET | `/api/v1/sessions/:key/strategy` | Stint rows + average pace |
| GET | `/api/v1/sessions/:key/strategy/optimal?driver_number=&include_sc_windows=&pit_loss_override_s=&fuel_effect_s=` | Fitted degradation + DP optimal + actual comparison |
| GET | `/api/v1/sessions/:key/replay` | Position + gap series, stints, pit stops, race control |
| GET | `/api/v1/sessions/:key/track?lap=&driver=` | Track path, sectors, DRS segments, car positions |
| GET | `/api/v1/sessions/:key/race-control` | Flags / safety car / steward events |
| GET | `/api/v1/season/:year/summary` | Standings, projection, teammate H2H, pace |

## Views

- **Lap Analysis** — lap-time curves, outlier toggle, fastest-lap gaps.
- **Telemetry** — distance-aligned speed, throttle, brake, gear, RPM, delta.
- **Race Progress** — lap-by-lap position bump chart with pit markers.
- **Replay** — lap scrubber with synchronized position + gap charts, a tire
  stint strip and race-control flags for the selected lap.
- **Tire Strategy** — stint Gantt + sortable compound/pace table.
- **Strategy Optimizer** — fits tyre degradation from the selected race's real
  clean laps, parses SC/VSC/red windows, solves the fastest legal strategy with
  a DP, and compares it with the winner and a selected driver.
- **Track Map** — sector-coloured circuit, DRS overlays and per-lap car dots.
- **Season** (`/season`) — standings, championship projection, teammate
  head-to-head and race-pace evolution.
- **Watchlist & alerts** — persisted lap-under and undercut rules evaluated
  against the loaded session.
- **Export** — Copy link / PNG / CSV from the session header.

## Pipeline

- **Rate limiting** — a dual `governor` bucket (per-second *and* per-minute) so
  both OpenF1 ceilings hold, with exponential backoff on 429/5xx.
- **Cache** — moka in front of zstd-compressed JSON on disk, keyed by
  `sha256(endpoint + canonical query)`. Historical sessions are immutable, so
  warm reads never touch the network. Concurrent cold misses are collapsed with
  a single-flight `OnceCell`.
- **Telemetry** — `/car_data` is always scoped by session, driver and an exact
  lap ISO window. OpenF1 has no distance field, so the backend integrates speed
  (trapezoidal, km/h → m/s) into cumulative meters, resamples both drivers onto
  a shared **5 m** grid via linear interpolation, and emits the continuous
  **time delta** `tA − tB`.
- **Laps** — compounds joined from `/stints`, pit-in/out flags from `/pit`,
  outlier flag when a lap exceeds 107% of the driver's best.
- **Positions** — `/position` samples bucketed onto lap boundaries from `/laps`.
- **Strategy** — `/stints` joined with `/laps` for stint length + average pace.
- **Replay** — `/intervals` sampled per lap with carry-forward (leader pinned to
  0), plus `/race_control`; positions and stints are reused from the existing
  domain builders.
- **Track** — `/location` fetched per lap window; the reference lap is split
  into three sectors, `car_data.drs >= 10` is mapped onto path indices, and
  each driver's mid-lap sample becomes a car dot.
- **Season** — `/sessions?year=` filtered to races, then `/session_result` per
  race for points, wins, podiums, cumulative projection, teammate H2H and
  `duration / laps` pace.
- **Strategy optimizer** — clean laps exclude lap 1, pit-in/out, neutralised and
  MAD-outlier laps; each lap is fuel-corrected (`0.033 s/lap` default) and
  driver-centred before per-compound OLS (optional quadratic). Base offsets are
  relative to the field so compound pace isn't confounded by who ran it. A dense
  DP over `(lap, compound, age, stops, used-mask)` then minimises total time with
  the FIA 2-compound rule, stint caps, median green pit loss and optional 0.55×
  SC pit discount. The payload also models the winner's and selected driver's
  real stints on the same curves.

## Verification

```bash
cargo clippy --all-targets -- -D warnings
cargo test                 # unit tests + ts-rs binding export
pnpm --dir apps/web typecheck
pnpm --dir apps/web build
powershell -File scripts/smoke.ps1   # live cold/warm OpenF1 run
```

Measured on the 2024 Bahrain GP race (`session_key=9472`):

| Endpoint | Cold | Warm |
| --- | --- | --- |
| overview | 24 ms | 24 ms |
| laps | 131 ms | 138 ms |
| positions | 37 ms | 49 ms |
| strategy | 40 ms | 30 ms |
| telemetry | 717 ms | 92 ms |

Telemetry payload: 1070 samples on a 5 m grid; 1129 lap rows; 20 fastest laps.

New feature payloads (2024 Bahrain, `session_key=9472`):

| Endpoint | Size | Content |
| --- | --- | --- |
| replay | 84 KB | 20 position + 20 gap series, 63 stints, 43 pit stops, 71 race-control events |
| track | 19 KB | 355 path points, 3 sectors, 20 cars |
| race-control | 12 KB | 71 events |
| season 2024 | 88 KB | 25 standings, 240 projection points, 5 teammate H2H, 403 pace points — VER 437, NOR 374, LEC 356 |

Strategy optimizer validated on real 2026 races:

| Race | Model result | Winner delta |
| --- | --- | --- |
| Abu Dhabi (`11436`) | 1-stop `MEDIUM→SOFT` L33; pit loss 22.0 s | VER +10.9 s |
| Monza (`11361`) | 1-stop `HARD→MEDIUM` L29; pit loss 26.4 s | ANT +25.8 s |
| Japan (`11253`) | 1-stop `HARD→MEDIUM` L41; SC window L22–27 parsed | ANT +11.4 s |

Clean data: 986 laps (Abu Dhabi), 830 (Monza), 889 (Japan). The Abu Dhabi
`CHEQUERED FLAG` substring is no longer misread as a red flag.

## Sharing publicly (OpenTunnel)

OpenTunnel publishes the single origin over an E2E-encrypted HTTPS URL. The CLI
is Linux/macOS only; on Windows, run it inside WSL.

```bash
# in WSL: verified tarball install (no curl | sh)
sh /mnt/<drive>/path/to/repo/scripts/install-opentunnel.sh

# target the Windows-hosted API from WSL (the API must bind 0.0.0.0)
opentunnel route add <windows-host-ip>:8787 --name @
opentunnel serve          # keep connected in the foreground
```

`<windows-host-ip>` is `ip route show default` inside WSL. Binding the API to
`0.0.0.0` (`F1_HOST=0.0.0.0`) is required for WSL to reach it.

On Windows, allow the WSL subnet to reach the port once, in an elevated shell:

```powershell
New-NetFirewallRule -DisplayName "F1 Dashboard API (WSL)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8787 -RemoteAddress 172.30.160.0/20
```

Tear down with `opentunnel down` and remove the firewall rule. The URL is public
and unauthenticated — the tunnel name is not a secret gate.

## Free hosting (Render)

The repo ships a multi-stage `Dockerfile` (Node builds the SPA, Rust builds the
API, one runtime serves both) and a `render.yaml` blueprint.

1. Commit and push the v3 tree to GitHub (Render deploys from the repo).
2. Render Dashboard → **New → Blueprint** → connect the repo → apply
   `render.yaml`.
3. Render injects `PORT`; the app binds `0.0.0.0` and uses that port. Health
   check: `/health`.

Verify the image locally:

```bash
docker build -t f1-dashboard .
docker run --rm -e PORT=8787 -p 8787:8787 f1-dashboard
```

Free-tier caveats: the service sleeps after ~15 min idle (cold start), the disk
is ephemeral (cache resets), and it is 512 MB / 0.1 CPU. For always-on with a
persistent cache, run the same image on **Oracle Cloud Always Free** or a GCP
e2-micro free instance.

CI (`.github/workflows/ci.yml`) runs `fmt`/`clippy`/`test`, `tsc`/`vite build`,
checks generated bindings, and builds the Docker image.

## Notes

- Season coverage starts at **2023** (OpenF1 historical).
- OpenF1 labels both Grands Prix and Sprints as `session_type == "Race"`. The
  season summary therefore includes sprint points and treats each sprint as its
  own projection round. Filter on `session_name` if GP-only rounds are wanted.
- Track-map DRS overlays depend on `car_data.drs`; some sessions return `0` for
  every sample, in which case `drs_segments` is empty.
- The strategy optimizer is a single-car/green-flag-equivalent model: it does not
  simulate traffic, undercuts or race dynamics. Sprint sessions relax the
  two-compound rule. Actual pit-lane loss is the median green stop for the race.
- Legacy `f1-dashboard.py` / `f1_dashboard/` are intentionally left in place.
