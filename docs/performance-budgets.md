# Reference performance budgets

These reproducible checks measure the current bounded implementation, not parity with desktop engines or real hardware/mobile certification.

| Profile | Workload | Regression threshold |
|---|---|---|
| Complex model CPU | 1,986 vertices, 3,968 triangles; validate, smooth normals, UVs, GLB export and validation | p95 <300 ms, 12 samples |
| Runtime CPU | 1,024 static, 16 dynamic bodies, 32 collectible triggers; compiled world at 60 Hz input | p95 <16.7 ms, 180 samples after warmup |
| Software browser | Eight near-quota meshes (31,744 triangles, 95,232 expanded corner vertices), full-resolution 1280x800 and compact 430x800 at half resolution | p95 RAF interval <500 ms, 30 samples each |
| Local room transport | 32 rooms, 256 clients, 2,048 real HTTP updates | p95 <3 seconds, zero incorrect updates |

Run npm test and npm run build, then npm run test:e2e. The required browser matrix archives `software-performance-chromium`, `software-performance-firefox` and `software-performance-webkit`: each compact JSON file ties both measured workloads to the exact checkout SHA and records the SHA-256 of each actual attachment. Evidence is accepted only after full suite coverage and must contain same-browser desktop and compact measurements, with a matching workload fingerprint for the active-game profiles. Browser metrics are deliberately generous smoke/regression budgets for software WebGL, not acceptable production frame rate targets. RAF intervals are not a GPU-only timing measurement. Run node scripts/room-load.mjs reports/room-load.json for a separate room transport report.

## Editor bundle measurement

In a local Vite 6.4.6 production build, replacing package-wide Babylon.js imports with specific editor modules, deferring the GLB loader until a model is loaded, and loading the viewport after the editor shell reduced the editor entry from 7,085.18 kB (1,610.44 kB gzip) to 620.67 kB (192.65 kB gzip). The viewport is a separate 1,565.95 kB chunk (394.21 kB gzip) loaded after the shell. The generated standalone player source fell from 6,458.84 kB (1,428.12 kB gzip) to 3,150.56 kB (731.70 kB gzip). Imported GLB bytes are passed directly to Babylon's asset loader, stale requests stop before GLB parsing when the scene object is removed during decoder initialization, and the direct shadow-generator import explicitly registers its scene component so shadow toggles retain their runtime behavior. These are local artifact-size measurements. Page-load startup and physical-device performance remain separate measurements. Vite still warns about JavaScript chunks above 500 kB.

Every production build also checks the initial editor entry, deferred viewport chunk, and standalone player against separate budgets. The editor entry must not exceed 800,000 uncompressed bytes or 250,000 gzip bytes. The viewport chunk must not exceed 1,900,000 uncompressed bytes or 500,000 gzip bytes. The standalone player must not exceed 3,300,000 uncompressed bytes or 800,000 gzip bytes. The check also fails if the built HTML statically references the deferred viewport chunk. These limits allow headroom over the measured build while making bundle growth visible in local builds and CI. They measure JavaScript transfer size and do not replace physical-device startup or frame-time tests.

## Physical-device acceptance still required
On an explicitly recorded desktop and low/mid-tier mobile device, record OS/browser/GPU/driver, screen resolution, render scale, memory, thermal state and sustained frame/simulation times for a reproducible five-minute playtest. Proposed targets are desktop p95 <= 33 ms and mobile p95 <= 50 ms, simulation p95 <= 8 ms, no crashes, no unbounded memory growth, and usable touch authoring. Measure before raising supported scene budgets. Do not claim these targets are met from software-browser CI. Profile CPU/GPU separately and repeat after upgrades.


## Active gameplay profiles
The editor now maintains a bounded recent-frame sample window (180), measured from the engine frame interval, simulation CPU step and CPU render submission independently. Samples exclude pause, completed games, hidden documents and context recovery. New sessions reset the window. The active-game reference regression runs 126 entities (player, ground, 96 static obstacles, 12 dynamic bodies and 16 collectible triggers) at desktop 1280×800 full scale and compact 430×800 half scale, requiring at least 24 samples and p95 frame <500 ms, simulation <50 ms, render-submit <500 ms. These generous software-renderer budgets detect regressions, not real physical-device or production FPS guarantees. The separate 1,024-static-body CPU test remains required.

## Rigid-body bounds reuse candidate

Within each sequential physics substep the runtime now computes an initial AABB per dynamic body once and reuses it for overlap and sweep checks. Cached centers are synchronized after overlap recovery; accepted rotations and respawns immediately refresh the cached geometry before subsequent bodies move. Zero-motion peer sweeps are skipped. This removes repeated quaternion-to-AABB computation in the bounded 64-body pair loops without changing pair ordering or collision shapes. Regression coverage includes a peer rotating before a same-step collision and deterministic finite results at the 64-body quota. Actual CPU and device performance remains subject to measured acceptance; full CI required.


## Shared downloadable physical-device workload candidate

The Graphics and performance panel offers Download device benchmark scene. It downloads the same 126-entity active-play fixture used by the software-browser regression, with stable object IDs, without changing the open project. Export any current work, then import the downloaded JSON and start play. Use full-resolution desktop and half-resolution compact profiles as documented, collect a continuous five-minute timing report, and record the actual hardware, operating conditions and operator observations. The automated test verifies the downloaded fixture, imports it and profiles both software profiles. This makes the manual device protocol reproducible but is not actual physical-device evidence.

### Reproducible device timing reports

The editor's version 2 timing report is captured from the current uninterrupted solo playtest, not a previously displayed timing sample or the project title in the editor. It contains a SHA-256 fingerprint of the normalized running scene and the measured render configuration (scale, shadows, shadow resolution and buffer). Graphics settings and the editor-only material library are excluded from the workload fingerprint, so the same scene can be compared in full and compact profiles. Reports contain a scene fingerprint and entity count, not source project JSON. A byte-equivalent normalized workload is tagged `reference-v1`; other runs are tagged `custom` and must not be substituted for the reference fixture. The report's five-minute flag concerns the timing window only, not device authenticity or a passing performance threshold. Device model, OS/browser, GPU/driver, thermal/memory checks and physical operator signoff remain required.

Before handing off a physical-device run, check the editor's original downloaded report, without editing it:
```sh
node scripts/device-profile-preflight.mjs desktop desktop-report.json
node scripts/device-profile-preflight.mjs compact mobile-report.json
```
The preflight pins the reference scene fingerprint, checks the full- or half-resolution profile (shadows off, 1024 shadow map setting), verifies a consistent five-minute active timing window, and applies the thresholds above. Exit 0 means the reported desktop or mobile timing meets the target; exit 1 means the profile or window is not comparable, or the timing target was missed; exit 2 indicates a malformed report or command. This is numeric preflight, not device, browser or source revision attestation. Record the exact source revision and physical observations separately; an edited JSON file or synthetic run is never hardware signoff.

The JSON result includes `reportSha256`, the digest of the exact input bytes checked. When reviewing a transferred report, append `--expect-sha256 SHA256` using a lowercase digest independently recorded at collection. A mismatch (including reformatting the JSON) exits 2 before timing evaluation, with no receipt. A matched digest ties the evaluation to those bytes; it does not establish who produced the report or how it was measured.

For one paired desktop/compact review, use both independently recorded digests:
```sh
node scripts/device-profile-preflight.mjs pair desktop-report.json DESKTOP_SHA256 mobile-report.json COMPACT_SHA256
```
The command exits 0 only if both pinned files pass their own original profile threshold, 1 if both hashes match but either timing result is unacceptable, and 2 with no receipt if an input or digest is missing, malformed or mismatched. The receipt identifies each exact report and timing result without claiming device authenticity, release readiness or physical measurement.
