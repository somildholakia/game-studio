# Game Studio

Browser-native 3D game authoring with a modular editor, local project persistence, and a separate playable HTML runtime.

The product direction combines Godot-inspired scene and event authoring, Unity-inspired prefab and material workflows, and Unreal-inspired visual gameplay and shader authoring. Game Studio currently runs on its own browser project model with Babylon.js rendering. See [the architecture guide](docs/architecture.md) for the implemented surfaces and their limits.

## Development

Node.js 22+.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

## Current experimental capabilities
Multi-level 3D authoring and standalone campaign HTML export; searchable scene hierarchy, transform handles, GLB and OBJ assets, linked prefabs, articulated characters, transform animation, procedural terrain, PBR materials, reusable material presets, generated textures and imported image textures, UV projection, editable mesh topology and local sculpt brushes, portable mesh GLB export, dynamic body physics with optional angular contacts and hinges, moving gameplay triggers and one-way platforms, no-code events, a visual event flow with guided one-item and all-collectibles objectives, counters and gates, imported WAV sound effects, portable campaign progress, declarative creator tools, local room presence, touch controls, IndexedDB project storage, reviewable multi-level AI plans, an offline seeded game generator, historical Git project restoration, and static hosted website ZIP export with on-demand compressed level and content-addressed model delivery. Local development gateways support BYOK and GitHub project commits; they are not public multi-tenant services.

The regular CI suite uses Chromium. A separate browser compatibility workflow runs Chromium, Firefox and WebKit on relevant pull request changes; manual dispatch requires the workflow on the default branch. Check Actions for actual results; real-device support is not yet certified.

See [game generation evaluation](docs/game-generation-evaluation.md) for procedural and opt-in live-provider regression workflows. See [static deployment and rollback](docs/static-deployment.md) for the client-only build artifact and verification process. See [completion checkpoints](docs/completion-checkpoints.md) for an explicit feature acceptance checklist and [evidence ledger](docs/acceptance-evidence.md); no percentage is inferred from commit count. See [development](docs/development.md) for workflows, limitations and verification. See [architecture](docs/architecture.md) for planned platform modules.

**Status:** experimental development branch. No production-scale, full engine parity or live AI provider claims.

Subsequent development includes mass-weighted translational body contacts, a bounded server-authoritative independent-lane race API for local development, and a separate [private backup reference service](docs/backup-service.md). These are scoped references, not production cloud/authentication or shared-world multiplayer. See the evidence ledger for verified revision and outstanding gates.


The shared local race prototype now includes a 3D editor lobby, host-controlled start, authoritative movement and one shared collectible/winner state on static courses. The cloud backup adapter supports conditional Google Cloud Storage generations and verified separate-store recovery, but requires operator-provisioned storage and identity. The compact editor layout and manual live-provider workflow are additional candidates; see [acceptance evidence](docs/acceptance-evidence.md) for actual test scope and open release gates.


Angular contact physics and identity-bound tenant matchmaking reference increments have now been integrated; complete rigid-body/contact physics, external identity and production cloud gates remain open. See the [current evidence ledger](docs/acceptance-evidence.md) for the exact verified source and staged mobile/backup editor work.

## Try a visual event flow

1. Load Treasure Run and open **Inspector → Gameplay → Visual event flow**.
2. Choose **collect**, select a single collectible under **Flow source**, and attach **Give a key**. You can also use the current scene selection for compatible objects.
3. Switch to **goal** and attach **Win with a key**. Turn off automatic goal wins if the key should be required.
4. Test the goal first. The card explains why the rule was skipped. Switch to **collect**, choose the bound collectible, test it, then test the goal again. Select any card to edit its underlying rule. **Reset test** clears the simulated state.
5. Press **Play** to check the actual level. Preview only dispatches authored events, with silent sound cues and a manually supplied clock for timed rules. It does not simulate collision, automatic rewards, life changes or checkpoint restoration.

To create a larger objective, open **Build a key-and-exit objective**, choose **Every collectible**, select the exit (or any exit), and create the objective. The editor writes one scoped collection rule for each item and one threshold-gated win rule. It picks an unused counter name, enables named counters in the HUD, and disables automatic goal wins. The visual preview lets you test each item and verify the exit remains blocked until all are collected. Undo removes the complete setup and its HUD setting in one step.

Each preset appends ordinary level rules in one undo step. Existing project storage and standalone exports use these same rules. Preview state is temporary and disappears when the flow closes.
