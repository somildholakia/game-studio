# Identity-bound matchmaking reference service

This private service runs the shared static-course simulation from the same TypeScript runtime as the editor. It is independent of Vite development middleware and anonymous room codes. It pairs two authenticated users on the same tenant and operator-approved course. The server assigns random ticket and racer identifiers, owns all movement/collection/winner state, and requires the verified identity on every request. Client-supplied tenant, identity, score and position claims are rejected or ignored; no actual subject identifier is returned to peers. A user has at most one active queue/match ticket. Tenant/global capacity, membership expiry, match lifetime and bounded fixed-step catch-up constrain resource use. No arbitrary uploaded courses are accepted.

Build with npm run build:matchmaking (included in npm run build), then run node server/matchmaking-service.mjs /private/matchmaking.json. The private JSON configuration requires port, issuer, audience, jwksUrl, subjects (array of {sub,tenant,name}) and courses (array of {id,project}, where project is canonical project JSON text). The service requires a trusted pinned HTTPS JWKS endpoint with RS256 access tokens and scope race:play. It starts only after keys load and binds to loopback. Configure TLS, reverse-proxy admission/rate limits, security monitoring, real identity provisioning and an appropriate deployment separately.

POST /v1/matchmaking with Authorization: Bearer [access token] and application/json. Actions: join with course; poll with ticket; input with ticket, increasing sequence and {x,z,jump}; leave with ticket. Join is idempotent for the same course. Queued responses return the ticket and course; matched responses return ticket, racer id, canonical project JSON and authoritative snapshot. The original subject must authenticate for every ticket action. Stale inputs are rejected, finished matches return frozen results. Membership expires after 30 seconds of inactivity, matches after five minutes. The service is a single process; distributed scheduling, persistence, public transport, browser sign-in UX, real identity-provider testing and matchmaking beyond two-player static courses remain outstanding.

Regression tests use ephemeral RSA signing keys, actual loopback HTTP, distinct tenant identities, forged claims, stolen tickets, replay rejection, queue quotas, expiry and shared runtime results. The compiled server bundle has an additional Node integration test using pinned-key configuration. No live provider/deployment or acceptance points are claimed before CI and external acceptance.

## Admission and snapshot bandwidth candidate

Authenticated HTTP requests have a bounded, per-tenant-and-subject fixed-window admission limit (120 requests per second by default); a full identity table fails closed for new identities and cannot be reset by cycling active identities. This is an application-level single-process limit, not distributed DDoS protection; TLS termination, pre-authentication limits and external monitoring remain required. Matched responses include the SHA-256 of the canonical course JSON. Poll and input may send knownProjectSha to omit unchanged project bytes; the full canonical project is still returned on mismatch and join, and authoritative snapshots are always returned. Old clients remain compatible. The digest is a cache identifier, not identity or access control. HTTP and deterministic quota regressions are included. No external identity or production score credit.

## Authenticated editor candidate

During Play, open shared race tools and switch to authenticated matchmaking. Enter an operator-approved course ID and short-lived race access token. The editor uses same-origin bearer requests with no cookies, redirects or persistent token storage, verifies the canonical course SHA-256, caches validated course data and rejects mismatched identities or backwards snapshot ticks. Poll/input runs sequentially; each request has a ten-second deadline and a bounded response. Leave, switch tools, stop or clear credentials disconnects and restores the local authored playtest; the private server expires abandoned tickets. Local anonymous race tools remain available. A real loopback two-browser regression uses signed synthetic identities and the actual authoritative simulation; live login and public deployment remain open. Full CI required.

## Page lifecycle and credential cleanup candidate

On pagehide, the authenticated editor now cancels pending requests and polling, sends a best-effort leave with keepalive, disconnects the authoritative viewport exactly once and clears in-memory credentials and match UI. Restored pages must explicitly authenticate again. The server's existing ticket expiry remains the fallback when leave cannot be delivered. Automated coverage dispatches persisted page lifecycle events after a real signed two-client race, but does not certify actual physical-device or back/forward-cache behavior. Full CI required.


## Aggregate tenant request admission candidate

The private matchmaking HTTP process now charges each authenticated request against both its principal (120 requests/second by default) and tenant (960 requests/second by default) windows, using bounded independent tables. A rejected request does not allocate a new principal or tenant entry. The aggregate limit prevents many identities in one tenant from bypassing the per-principal allowance. Independent tenants retain independent windows, subject to global connection and concurrency limits. Deterministic and signed loopback HTTP tests exercise exhaustion, isolation and expiry. This is process-local admission, not distributed rate limiting or an internet-scale load certification. Full CI required.


## Authenticated multi-match load candidate

The built matchmaking service is exercised over actual loopback HTTP with 32 independently signed users across four tenants, 16 simultaneous matches, bounded eight-client request batches, compact digest-based updates, advancing authoritative simulation and explicit ticket cleanup. Tests assert tenant isolation and replay acknowledgements and report observed p95 request latency as a diagnostic, not a production SLO. The clock is deterministic and this is not WAN, sustained load or distributed deployment evidence. Full CI required.

## Tenant-scoped course picker

In authenticated matchmaking, enter a short-lived race token and click **Find race courses** to list the courses available to your account. Choose one and join. Manually entering a course ID also works. The authenticated catalog returns IDs only; it never returns course project data. Changing/clearing the token or leaving the page clears the list. Courses configured with `tenants: ["tenant-id"]` are discoverable and joinable only by those tenant IDs from the trusted service identity mapping. Omit `tenants` only for an intentionally shared course; omitted grants preserve compatibility with prior configurations. Empty, malformed or duplicate grants prevent startup. Unauthorized and nonexistent courses return the same result. Scope this to the private loopback service: signed synthetic identities exercise the built entry points, not real identity, deployed multiplayer or distributed enforcement.

## Resume an authenticated race after a brief connection drop

Once the server issues a ticket, a transient network or gateway interruption (502/503/504) gives the editor eight seconds after detection to poll the same ticket for a fresh authoritative snapshot. Recovery never retries old input or creates a fresh match, and ignores held movement until all controls are released. Expired tickets stop the session; rejected credentials are cleared rather than retried. Leave, editor Stop and page exit cancel recovery. The server already neutralizes stale input and eventually expires unattended tickets. Tests exercise the real signed loopback match and a dropped response after accepted movement. This is bounded single-service recovery, not failover across instances or WAN production evidence.

## Opt-in staging acceptance

Use this only against a staging origin you operate and have authorized for a three-user smoke check. Provision three fresh, short-lived `race:play` test identities: the first two in a dedicated fixture tenant, the last in a separate fixture tenant. Create an idle shared fixture course and a separate fixture course restricted to the first tenant. Do not use live player identities, user content, or a populated queue. The runner contacts only `/v1/matchmaking` on the confirmed HTTPS origin and never follows redirects.

Create a private JSON file outside source control and provide three absolute token file paths. On Unix, make all four files owner-only (mode 0600):

```json
{
  "origin": "https://matchmaking.staging.example.test",
  "sharedCourse": "canary-shared",
  "privateCourse": "canary-private",
  "tokenFiles": ["/private/test-a.jwt", "/private/test-b.jwt", "/private/test-c.jwt"]
}
```

Run `GAME_STUDIO_STAGING_MATCHMAKING=1 GAME_STUDIO_STAGING_MATCHMAKING_ORIGIN=https://matchmaking.staging.example.test node scripts/staging-matchmaking-acceptance.mjs /private/staging-race.json`. This checks catalog isolation, pairs two same-tenant users without matching the third across tenants, compares canonical course digests, verifies that a peer sees an acknowledged neutral input, and leaves all known tickets even when a check fails. If the network drops before a join returns its ticket, existing server expiry is the fallback. The configuration and three token paths must be small private regular files; named pipes are rejected without waiting for a writer. Reports emit categorical checks only. The automated regression uses signed synthetic identities against the built private service over loopback; a CI pass is not successful real HTTPS/IdP staging, distributed failover, capacity or production evidence.
