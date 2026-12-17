# Game Studio

## Build a game with blocks

Open **Level flow** at the site root. Press **Play** and hold the up arrow to try Peach Valley. Drag a block to a plus sign, or select a plus sign and tap a block. Drag by the dotted grip to change the order. On a phone, **Add block** opens the library. Select a step to change it, duplicate it or remove it. **Start game** controls lives and speed.

### Build a campaign

Choose the project name and **Try The Sunstone Trail** to explore a six-level adventure. Use **Saved games on this device** to keep a copy of your own project in one of five browser slots before switching. A second click confirms overwriting a slot. Download an editable flow for a backup you can move between devices.

**Campaign** opens the map. Search by level name, world or component, rename levels directly, duplicate or reorder a whole level, and select a landscape to edit it. The editor shows one level at a time. Use **+ Level** to insert a new level after it or drop **Next level** between two steps to split a course. You can make up to 32 levels with 24 steps each and 24 shared rules. Each level has its own world. Speed, lives and game rules apply across the campaign.

The icons below the preview jump to individual steps. Open the step settings to copy it into another level. Press `/` to find a block, Escape to dismiss the drawer, and Ctrl or Command + Z to undo. Add Shift to redo.

| Block | How to play |
| --- | --- |
| Moving gem | Catch it as it crosses the trail. It counts toward gates and the portal. |
| Bonus ring | Run through it for optional points. Repeated crossings give no extra points. |
| Switch door | Step on the gold pad in the chosen lane to release the matching door. |
| Lane wall | Steer around the blocked lane. |
| Archway | Stay between the two solid pillars. |
| Lava strip | Jump over the glowing floor. |
| Moving bridge | Wait for the raft to reach the edge, step on, release forward, then walk off at the far bank. |

**Kits** includes Treasure vault, River crossing and Lava run. The standard downloaded HTML game saves cleared levels and their scores in browser storage when available. Reopening the same file offers to resume at the next level. A completed run clears its resume point. Current-level checkpoints are for the current session. The standard player also supports a gamepad and muting audio. The WebGL export has its own player.

### Add steps and rules

Drag **Gem hunt**, **Jump challenge** or **Zigzag trail** from **Quick builds** to add three editable steps together. **Undo** removes the whole set in one click. A tip under a step can add missing gems or a checkpoint, or adjust a condition that no level can reach. Tips are optional and do not certify that a course can be finished.

On a multi-level course, choose a level in the bottom bar and press **Test** to start there. The preview starts the displayed level too. **Play** starts at the beginning. **3D** runs the whole game in the browser's WebGL engine, including touch controls. If graphics are unavailable, **Play in standard view** starts the current level again. Press Escape or **Back to flow** to return. To share the 3D version, use **Export → Advanced 3D tools → Download WebGL game**.

**Game rules** pairs an event with an action. For example, add **Give points** when a gem is collected, then **Win level** on the same event with a minimum score of 30. Actions run in order. A timer runs once per level. Additional win rules can end a level before reaching the portal. **Next level** inserts a portal and resets progress on the new trail.

Drag a **When** event onto an existing rule, or tap an event to change the selected rule. Choose **Add if / otherwise** to split the action based on the number of gems held. Drop an action on either path to replace it. **Test this rule** shows the outcome for the supplied gem count and score at the moment the rule runs. It evaluates only that rule. **Play** runs the whole flow. The project menu contains **Try Dusk Dash**, a timed two-level example with a branching reward.

To continue in 3D, choose **Export → Advanced 3D tools → Edit a 3D copy**. Review the prompt in the advanced editor before opening the copy. The previous project is retained in the undo history for that session.

The project menu downloads an editable flow or a standalone HTML game. Browser storage remembers the active flow and five optional copies per origin. Download it before switching browsers or deployments. The lightweight player uses the simulation and a perspective canvas renderer for trail games. Export a separate 3D project to import it into **Advanced editor** at `/?advanced`, or download the Babylon WebGL game directly. Advanced scene edits stay separate from the flow. The full editor workflows below are available from **Advanced editor**.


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

## Open a complete 3D campaign

Choose **Load Skyforge Expedition** in the Workspace. The starter campaign contains three editable levels, a rigged character, distinct fogged environments, emissive shard materials, checkpoint-preserved progress, counter-locked portal gates and pushable physics objects. Its Cloud Bridges level requires jumping between isolated supports and riding the moving Cloudlift across a wide gap, with a patrolling hazard near the exit. Press **Play campaign** to run it, then use **Export playable HTML** to package the same campaign for offline hosting. All content is generated from the project model and remains editable in the scene, character, environment, material and gameplay panels.

## Make a first game

Choose **Create a game**. Drag a piece onto the island, or tap a piece and then a square. Hero and Exit move when placed again. Erase all gems for a race, or add gems to lock the exit until every gem is collected. Try **Patrol** for a moving hazard and **Checkpoint** to keep collected gems after a fall. **Undo placement** reverses map edits. The draft stays in memory until the page reloads.

Choose **Open in 3D** to replace the current project in one undoable step. Use **Play** to test the route and **Export playable HTML** to download it. The board creates a fresh level. Later 3D edits stay in the main editor and do not update the board.
