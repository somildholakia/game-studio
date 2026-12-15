# Static editor deployment and rollback

The static editor is an experimental client-only distribution. Its local AI, GitHub and multiplayer development gateways are not included. Do not expose the development server on the public internet, and do not represent this artifact as the complete cloud platform.

## Build and validate
Use Node.js 22 and the checked-in lockfile at the exact revision you intend to release:

```sh
npm ci
npm test
npm run build
node --test scripts/static-release.test.mjs
node scripts/static-release.mjs write dist
node scripts/static-release.mjs verify dist
npx playwright install chromium
npm run test:e2e
```

For CI builds the manifest records the checkout commit (including a PR merge commit when applicable). Local builds use the label local; record the actual Git commit separately. The manifest records each regular file's size and SHA-256, excluding itself. It detects accidental corruption and unexpected files; it is not a cryptographic signature and does not prove provenance.

Validate rebuilds the player and editor into a separate static output directory with the same locked toolchain. `node scripts/static-release.mjs verify-rebuild dist REBUILD_DIRECTORY EXPECTED_FULL_SHA` verifies both manifests and compares each path, size, and file hash. This is same-runner byte reproducibility, not cross-platform or independently signed provenance. The editor-artifact job uploads the original exact dist directory after this check as static-editor-<checkout SHA>, while the independent full Chromium suite runs. The required verify job cannot succeed unless both jobs succeed. The editor-artifact job downloads the exact uploaded artifact by immutable ID into a separate directory and compares every extracted file with the original output, rejecting a wrong revision, missing or unexpected files, and changed bytes. Use the artifact from the intended successful run; separately confirm its browser matrix and required release gates. Artifacts expire after 14 days; keep an approved copy in controlled versioned storage before expiry.

## Deploy or upgrade
1. Download and extract the successful artifact. Run the verifier from the corresponding source revision against the extracted directory. Pin the exact checkout SHA from successful CI using `node scripts/static-release.mjs verify staged-directory EXPECTED_FULL_SHA`. Before any rollout, verify both complete artifacts across different revisions: `node scripts/static-release.mjs verify-pair staged-directory CANDIDATE_SHA rollback-directory PREVIOUS_SHA`. An intact package from the wrong revision fails. Do not regenerate a manifest to make verification pass.
2. Publish the entire directory to a new staging release at the root of an HTTPS origin (the current build assumes root-relative assets). Serve .js as JavaScript, .css as CSS, .html as HTML and the player-source .txt asset as text/plain. Do not publish source files, node_modules, environment files or development server endpoints.
3. Use no-cache/revalidation for index.html and immutable caching for hashed assets. Keep the previous release assets available during rollout. Switch the origin atomically to the complete staged version after testing; do not overwrite individual files in place.
4. Test loading, adding and editing a mesh, local save/reload, project export, playable HTML export, and offline game launch in the target browsers. Before upgrading an existing workspace, export its project JSON. Local data is browser/origin scoped; changing hostname does not migrate IndexedDB. Keep a backup before changing versions.
5. If staging or production smoke checks fail, atomically point the origin back to the previous verified complete release. Recheck the smoke tests and restore an exported project if required. Do not assume an older editor can read projects created by newer schema versions.

Before a rollout, you can check the pinned extracted package against a local HTTP mirror of the editor: `node scripts/static-release.mjs verify-http staged-directory EXPECTED_FULL_SHA http://127.0.0.1:4173`. It verifies the root editor response and every listed file against the on-disk package, including the served release manifest and configured content types for HTML, JavaScript, CSS, JSON, and text assets. It does not follow redirects or contact a public origin. This does not replace the HTTPS, cache, browser behavior, or deployment checks on the actual host.

A controlled browser rehearsal switches between two verified, independently identified fixture packages of the built editor on a single loopback origin, saves edits across the switch, rolls back, reopens the workspace exports its project and opens the downloaded game offline. It exercises artifact pinning, whole-release selection and compatible workspace retention. The default fixtures run the same editor code. For a true two-build local rehearsal, obtain and verify two complete CI archives against their independently recorded SHA-256 digests, then point the same browser test at both extracted directories:
```sh
GAME_STUDIO_PREVIEW_ARTIFACT=/absolute/candidate \
GAME_STUDIO_CANDIDATE_DIR=/absolute/candidate GAME_STUDIO_CANDIDATE_SHA=EXACT_CANDIDATE_SHA \
GAME_STUDIO_ROLLBACK_DIR=/absolute/rollback GAME_STUDIO_ROLLBACK_SHA=EXACT_ROLLBACK_SHA \
npm run test:e2e -- e2e/static-rollback.spec.ts
```
The test refuses partial inputs, swapped pins or identical compiled editor entry points in real-pair mode. It does not edit either extracted package. Success demonstrates only this workspace's compatibility across the tested pair, not all schema migrations, publisher identity, real-host cache/HTTPS behavior or production rollback.

## Publishing a game

The compiled game-player asset is fetched only when you first export playable HTML or a hosted website ZIP. The first export needs that asset available from the editor's cache or static host; after it loads, either export reuses it for the rest of the editor session. If the asset is temporarily unavailable, project JSON export and editing still work. Retry the game export when the host is reachable. Keep the complete hashed release assets available as described above.
Export playable HTML in the editor and test the downloaded file offline. A game can be hosted as index.html on its own static HTTPS origin; its embedded runtime and assets require no editor server. Test the uploaded game in that origin and ensure the host allows its self-contained script and asset policy. The separate hosted publishing UI produces a multi-file static website ZIP. Public service deployment, tenant isolation, live AI provider credentials and real-device acceptance remain open. No external host was provisioned by the build workflow.


### Streamable website ZIP
1. In the editor Projects workspace choose **Export hosted website ZIP**. Extract all files together, preserving index.html, player.js, levels/ and assets/ paths. Do not publish editor source, local gateway endpoints or credentials.
2. Put the complete extracted release under a new versioned HTTPS origin or subdirectory. Serve HTML as text/html, player.js as JavaScript and .gstudio files as application/octet-stream; do not rewrite them to index.html. A localhost static server works for development. If the opening level cannot load, the player offers **Retry opening level** without reloading the page. Retry refreshes the first chunk and its required assets from the same origin; it still validates their identity, size, and integrity before enabling play or progress controls. An invalid embedded manifest still needs a corrected package. If a later level fails to load, the current level and campaign progress stay in place. Explicitly retry that same level from Next level, Replay level, or the saved progress file: the player refreshes the failed level and its required chunks, with the same integrity checks. Successful visits use normal caching again. When a later transfer fails, keyboard focus returns to the focused Next level, Replay level, or Load progress control that started it, unless the player has already focused something else. If graphics are temporarily unavailable, that handoff waits for recovery.
3. Test the first level, transition, restart, progress export/import and corruption recovery. The initial page requests only the active level and required model chunks; asset content hashes deduplicate within the package. Keep each release path immutable, and use a new versioned prefix for upgrades: level filenames and player.js are not content-hashed, and compression bytes may differ across exporters even for the same raw asset digest. Do not mix files from different releases.
4. Roll back by linking the previous complete release. SHA-256 verifies consistency against the embedded manifest, not publisher identity; no signatures or cloud deployment are implied. The game origin can access its same-origin package files, and arbitrary external provider calls are not required.

The browser regression serves actual exported files on an ephemeral loopback HTTP server, tests lazy level delivery, corrupt-level rejection and retry, and validates actual GLB dependency fetching. It does not provision or certify a public hosting provider. Validate also reruns the two-level campaign export and corrupt cached level/model recovery test against the exact downloaded editor artifact. With the verified extracted directory set as `GAME_STUDIO_PREVIEW_ARTIFACT`, repeat it with `npm run test:e2e -- e2e/hosted-publishing.spec.ts --grep 'download and host a generated campaign, then recover corrupt cached level and model chunks$'`.

Validate also runs `node scripts/static-release.mjs verify-preview STAGED_DIRECTORY EXPECTED_FULL_SHA` on the exact downloaded editor artifact. The command starts a temporary Vite preview on an ephemeral loopback port, compares the root, manifest and asset responses against the verified package, and closes the server even if verification fails. This checks local static HTTP behavior, not the public host. After that byte check, Validate points the real Chromium author/save/reopen/play/export/offline-play smoke at the extracted artifact, not at the build directory. This does not replace the full pre-upload browser matrix or test physical devices. To repeat it on a verified extracted folder, set `GAME_STUDIO_PREVIEW_ARTIFACT` to its absolute path and run `npm run test:e2e -- e2e/editor.spec.ts --grep 'author, save, play and export a browser game$'`.

Before rehearsing a rollout locally, use `node scripts/static-release.mjs verify-preview-pair CANDIDATE_DIR CANDIDATE_SHA ROLLBACK_DIR ROLLBACK_SHA`. This verifies both exact manifests before starting either preview, then checks each package over loopback HTTP from a separate temporary server. The command reports both revisions and response counts only if both pass. It does not switch traffic, run a browser migration, or certify any public deployment.
