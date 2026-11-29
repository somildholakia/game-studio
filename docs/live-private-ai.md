# Live BYOK verification through the private AI API

The existing protected manual evaluation still performs exactly five synthetic provider requests. It now exercises the authenticated private /v1/ai/plan endpoint instead of the local development middleware: a locally generated ephemeral RS256 identity, ai:plan scope, explicit BYOK key in the request, trusted origin, admission and real provider routing, plan validation, structural diagnostics and simulated gameplay. No extra billable model requests are introduced.

Use the existing live-ai workflow's explicit provider, model and cost approval, with the selected provider key provisioned only as a protected secret. The report records categorical outcomes and durations, never provider output or key material. Five passing cases are required. The live test is intentionally not run by normal CI. The ephemeral signing identity is not real OIDC acceptance, and this change does not provision keys, deploy a production service or establish provider success without an authorized live run.



The provider gateway now enforces a hard deadline across both response headers and the streamed body, including injected transports that ignore abort. Client disconnection cancels the same operation, releases admission, and late responses cannot be returned. Oversized streams are cancelled and malformed UTF-8 is rejected. Local and private APIs retain the existing 90-second default. The regression uses stalled synthetic transports and a subsequent successful request. A cancelled provider request may still be billed; this is not evidence of live provider behavior.
