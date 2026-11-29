# Game generation evaluation

Game Studio has two distinct workflows: the BYOK provider produces bounded command JSON from a task and project context; the local recipe generator produces the same validated command language deterministically from genre, difficulty and seed. Neither applies changes without user review.

## Required automated evidence

- `src/ai/gameGeneration.test.ts`: object alias scoping, atomic rejection, undo, round-trip and two scripted gameplay cases.
- `src/ai/gameGenerationBenchmark.test.ts`: six authored provider-response scenarios covering timed survival, trigger enter/exit, checkpoints/hazards, pushable crates, two-level campaigns and jump rules. Each executes the shared simulation after plan validation.
- `src/ai/localGenerator.test.ts`: actual generation from five supported genres × three representative difficulties × three seeds = 45 independently generated games. Each is normalized, diagnosed and played to a win; timed collection also verifies a losing route, key quests verify counter completion, campaigns verify both stages. Deterministic geometry and invalid configuration checks are separate.
- `e2e/ai-game-generation.spec.ts`: mocked BYOK request, explicit consent, response preview, approval, editor gameplay and exported HTML gameplay.
- `e2e/quick-generator.spec.ts`: offline generator UI, review, opening, gameplay and undo.

The deterministic generator is not an LLM. These tests evaluate the generation pipeline and actual procedural output, not natural-language model success rate or subjective design quality.

## Optional live-provider evaluation

The manual test `scripts/live-ai-evaluation.test.ts` sends only synthetic fixtures to a chosen supported provider, through the actual same-origin loopback gateway. It is deliberately outside the normal CI test path. Live calls may incur API charges, so the operator must opt in and configure a key in their local environment. Never commit credentials or copy them into project files.

Set `GAME_STUDIO_LIVE_AI=1`, `GAME_STUDIO_AI_PROVIDER` to openai, openrouter or anthropic, `GAME_STUDIO_AI_MODEL` to a supported model ID, and the corresponding existing provider environment variable (OPENAI_API_KEY, OPENROUTER_API_KEY or ANTHROPIC_API_KEY). Then run:

```sh
npx vitest run scripts/live-ai-evaluation.test.ts
```

Five actual generation requests are evaluated for valid command plans, structural diagnostics and scripted runtime outcomes: key/gate, timed survival, scoped scoring, two stages and a trigger puzzle. The report `reports/live-ai-evaluation.json` contains only provider/model, case names, categorical outcomes and elapsed times. No API keys, raw generated plans or request bodies are written. A failed case fails the run; do not claim live acceptance until the actual report passes. This is a narrow reproducible regression, not general game-quality certification.


## Manual GitHub Actions evaluation

The workflow .github/workflows/live-ai.yml is manual dispatch only. Configure a protected live-ai-acceptance environment, restrict its allowed refs and reviewers as appropriate, and store only the authorized provider key as an environment secret. Select the exact provider/model and affirm the cost-confirmation input. The job exposes only the selected provider credential, runs the existing five synthetic cases, and uploads the categorical report. It never runs automatically on pull requests. GitHub may require the workflow to exist on the default branch before it is dispatchable. No provider credential has been supplied or live run performed; do not claim live integration acceptance from this workflow definition. GitHub Models is not used because its inference API was retired on July 30, 2026 (https://docs.github.com/en/github-models).

## Private authenticated BYOK candidate

The existing local development provider route remains available. An operator can run `node server/ai-service.mjs /private/ai-config.json` with an explicitly configured HTTPS editor origin, issuer, audience, pinned JWKS URL, port, and trusted subject-to-tenant memberships. The process binds loopback only; a trusted reverse proxy must provide the same HTTPS origin and route /v1/ai/plan to it. Access tokens must satisfy the existing strict RS256 policy with a distinct ai:plan scope and configured membership. The private endpoint requires the user's own provider key, never uses an environment-wide provider key, bounds request and response sizes and applies independent tenant and global admission. No credentials or project content are persisted by this service. In the editor, select the configured private service option and enter both credentials; generation still requires explicit consent and validated preview/approval. Browser keys and tokens are cleared after requests or page lifecycle transitions.

Synthetic signed identities and loopback HTTP test the private server; browser tests route a synthetic response to verify the controls. No live provider, externally provisioned identity, public deployment, distributed abuse protection or production security certification is implied. Operator-provisioned TLS, ingress limits, external identity and live provider acceptance remain mandatory.
