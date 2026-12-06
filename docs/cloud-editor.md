# Editor private backup workflow

The Projects workspace includes Cloud backups. A deployment must route same-origin /v1/projects requests to the existing private authenticated backup service. The editor never accepts arbitrary service URLs or saves the credential; the user supplies a short-lived access token in memory. The client uses explicit bearer authorization, no cookies, no redirects and no-store fetches. There is no automatic upload or public cloud provisioning.

Refresh history first; save uses the observed head revision in If-Match and requires explicit confirmation. A 409 conflict clears the local history/review and requires refresh. Historical downloads are bounded, checked against the server ETag and independently SHA-256 hashed, then validated by the existing project parser before review. Opening a verified backup changes only the local project through normal undoable editor history. Restoring appends a new remote revision and leaves the local project unchanged. Both operations require explicit confirmation. Read-only identities may inspect/open but cannot write. Clearing credentials removes the in-memory token, history and review.

The two-browser regression uses the actual loopback backup HTTP server, synthetic signed RSA access tokens, two tenant identities plus a read-only identity, and a real private temporary filesystem store. It checks save, restore, integrity metadata, review/open, stale-write rejection, cross-tenant isolation, read-only denial and credential clearing. Vite proxies the same-origin endpoint only in that test. This is not real cloud storage, external login or production security acceptance. The separate cloud adapter and live acceptance drill remain as documented in backup-service.md.

The browser regression now runs the built production editor with a dedicated loopback preview proxy, bounded actions and independent browser/server cleanup. The prior run timed out; this candidate requires fresh CI before merge or acceptance.

The production-preview regression reached the second successful backup in Validate 46271713812, then timed out locating the historical revision selector by its exact accessible name. The selector now has an explicit stable accessible name and the test checks the selected head before historical inspection. All original history, integrity and isolation assertions remain. Reverify the full matrix before merge.

## Cancellation and bounded operation lifetime

A backup operation has a 30-second total deadline; the creator can also cancel the active request or clear credentials while it is in flight. Cancellation invalidates the local history and pending review, and late completion cannot overwrite a new request. The editor explicitly warns that a remote write may already have committed, so refresh history before retrying. The response parser requires the exact JSON media type (parameters allowed). The browser regression stalls responses and checks cancellation, credential clearing and recovery. Existing actual HTTP backup acceptance remains unchanged. Full CI required.

## Tenant admission candidate

The private backup server enforces an independent process-local per-tenant admission budget: 120 requests per minute, at most four in-flight operations, and at most 1,024 tracked tenants by default. Different credentials for one tenant share the budget. Entries with active operations cannot be evicted; when the table is full, new tenants fail closed until inactive windows expire. An idempotent release runs even when a storage operation fails. The global request/concurrency cap remains in effect. This limits storage work, not distributed traffic or socket buffering; production ingress, multi-instance quotas and monitoring are still required. Deterministic and real HTTP regressions exercise cross-tenant progress and quota isolation. Full CI required.


## Keep a historical copy without switching workspaces

After inspecting and verifying a cloud revision, choose **Save verified backup in Project library** to store the complete authored project as an independent copy on this browser. The library label identifies the revision, while the project keeps its original title, scenes and assets. This creates no remote revision, does not replace the current workspace or write its autosave revision, and remains available even if the current project changed after inspection. Only an already verified revision can be copied. If browser storage rejects the copy, the workspace and cloud history are unchanged and you can retry. Local copies persist across reloads and clearing credentials; manage or delete them in Project library on the same browser. This does not constitute an off-site recovery drill or prove production cloud durability.
