# Angular contact physics increment

The optional body.angular setting enables rotational dynamics on a dynamic primitive. Existing projects and bodies without that setting retain their translational solver and authored rotation. The inspector exposes initial angular velocity in radians per second (three components, each ±20) and exponential angular damping (0–10). Project parsing validates and retains those fields. The shared viewport applies the runtime quaternion to Babylon meshes in both editor play and exported games, without changing authored transforms.

The solver integrates normalized world-space quaternions, uses box inertia or uniform-sphere inertia, transforms inverse inertia into world coordinates, and computes normal and Coulomb-bounded tangential impulses from contact-point velocity. Dynamic contacts use the midpoint of the overlapping AABB faces as an approximate contact point. Static surface contacts use the center of the colliding face. Rotation updates use conservative rotated box bounds and are blocked if a candidate orientation overlaps a solid, other body, player or support. Uniform spheres retain their spherical extent while spinning; friction converts sliding velocity into rolling. Angular velocity is bounded to 80 rad/s after contact. Respawn restores the initial orientation and spin.

This is **not complete rigid-body/contact physics**: the existing axis-swept broad/narrow collision approximation remains, contact ordering is sequential, arbitrary convex/manifold collision, stable resting angular stacks, gyroscopic integration, true joint constraints and shape-specific contact geometry remain open. Blocking an overlapping rotation is intentionally conservative and dissipative. No new acceptance points are claimed.

Verification: the exact angularContacts.ts Git blob 18da2e175dd0fc3336f758a0f708c4f59930337b and bodies.ts blob aabbdc395c7c82229b9a7e2b1da8cadb7dd8ff35 were compiled with strict TypeScript using minimal project type stubs and the existing collision.ts blob c4b6aed86c1e8ef18205b888593bedd8bc35448b. Local numerical checks passed normalized orientation, rotated bounds, rolling friction cap, off-center equal/opposite impulses, separating contact, free spin, rolling sphere under gravity and invalid angular velocity rejection. Full repository test/build/browser verification is required on the staging PR before integration.

## Torque-free anisotropic rotation candidate

The optional angular body runtime now evolves the orientation with a midpoint angular velocity derived from world angular momentum and the rotated inertia tensor. Without external impulses, damping or the existing velocity/rotation safety limits, world angular momentum is conserved to numerical precision while asymmetric bodies precess. Energy conservation is approximate, not exact. Exponential drag acts on momentum. The existing AABB collision approximation, blocked rotation, 80 rad/s clamp and no general constraints/manifolds remain limitations. Regression tests cover precession, momentum, energy drift, damping and uniform-sphere spin. No additional acceptance credit until the unchanged physics gate is fully satisfied.

## Spherical narrow-phase candidate

Two uniform spheres with angular dynamics enabled now use exact radial overlap, inverse-mass penetration correction and a swept sphere-pair intersection within each existing sequential axis sweep. Contact impulses use the true center-to-center normal and radial contact offsets; frictionless impacts do not create artificial spin. Other shapes, static surfaces, player collision and the sequential moving-body approximation remain conservative AABB or existing terrain handling. This is not general convex collision, simultaneous continuous collision detection, joints, or full contact physics. Numerical and runtime regressions cover diagonal false positives, grazing sweeps, glancing momentum conservation and coincident centers. Full CI required.

## Rounded static bounds candidate

Uniform angular spheres now sweep against rounded Minkowski expansions of static AABBs, including radial normals at corners and edges. A diagonal path outside the rounded corner no longer registers a false static collision. The existing broad-phase index is retained; player, terrain, floor, non-spherical dynamics and overlap recovery retain their existing approximations. Static authored geometry itself is still represented by conservative bounds. Added deterministic helper and runtime regressions; full CI is required before merging. No general convex collision or full physics gate credit.


## World-point pin candidate

Enable angular dynamics and Pin body to world in the dynamic-body inspector. The bounded local attachment offset (scene units, relative to the unscaled body center) is rotated by the initial authored orientation and fixed at that world position when play starts. A bilateral sequential effective-mass velocity solver pulls and pushes, including off-center torque. Drift correction is bounded and collision sweeps remain active; no direct position teleport is used. A central pin holds position while allowing spin; an off-center pin can swing. This is not a general multi-body joint graph, hinge, motor or contact manifold; pin/contact conflicts may drift. Respawn resets authored state. The project parser retains and validates the optional pin field; old projects are unchanged. Added runtime regressions for central and off-center pins. Full CI required; no acceptance points claimed.


## World hinge candidate

The optional pin can now restrict rotation to one authored local X/Y/Z axis, fixed in world space at play start. The solver alternates bilateral point impulses and transverse angular impulses with bounded alignment bias. The free-rotation pin remains available. Existing unpinned bodies are unchanged. This is a world-attached hinge without limits or motors, not a general two-body joint graph; sequential contacts may introduce drift. Unit tests cover persistence, invalid configurations, transverse spin and off-center swings. Full CI required; no new rubric credit.


## Velocity-driven world hinge candidate

A world hinge can opt into a velocity motor with signed target speed (±20 radians/second) and maximum torque (.01–1000 scene units). The solver applies one axial torque impulse capped by torque times the simulation step, then runs the existing coupled pin/angular constraints. A zero target acts as bounded braking; it is not a positional servo. Free pins and existing nonmotor hinges are unchanged. Tests cover persisted settings, target convergence, one-step torque cap and invalid inputs. This is a bounded world-hinge motor, not a generalized multi-body motor, joint limits, or full physics acceptance. Full CI required.

## Bounded travel on a world hinge

For a door or lever, enable angular dynamics, pin the body to the world, choose a hinge axis and enable **Limit hinge travel**. Author minimum and maximum angles in degrees relative to the starting pose. The allowed window includes zero and is limited to ±170° to avoid the one-turn ambiguity. Use 0°/90° for a one-way door. Either direction can have a motor; it cannot intentionally drive through a stop and can reverse out. Disabling limits leaves the original free-spinning hinge unchanged. Switching to a free pin clears hinge-only settings. These are velocity-level stops using the existing sequential contact solver; this is not a general two-body joint, servo or real-device performance claim.

## Drive a hinge to an angle

For a door or lever, enable the hinge motor and choose **Target angle** in **Hinge drive**. The target is relative to the authored starting pose (0°); the drive starts on play or restart and uses the same solver in the editor and exported games. Set a target from −170° through +170°, a maximum commanded speed from 0.1 to 20 radians per second, and a maximum torque. The drive slows as it approaches the target. Travel stops take priority and clamp the effective target without replacing what was authored. The **Target speed** mode still supports existing signed-speed motors. Unchecking **Enable hinge motor** leaves only the joint constraints.

The angle drive is torque-limited rather than a teleport or a guaranteed arrival: collisions, load or insufficient torque can stop it short. Contact impulses can also temporarily exceed its commanded speed limit. This checkpoint does not add a general multi-body joint graph or physical-device acceptance.


### Switch targets during play

Enable **Switch target using a counter** under **Target angle**. The regular angle is used while the condition is false; otherwise the hinge aims for the alternate angle. For example, in Gameplay Studio create a **collect** rule for the key object, choose **Change named counter**, and add 1 to `keys`. Set the hinge's regular angle to 0°, its alternate angle to 90°, and its condition to **keys, At least, 1**. A later event that resets the counter switches back. Both targets respect the same torque/speed settings and travel stops. This uses the current level's existing counters, including their reset on restart or respawn; the result is not persisted to a saved project.

Project diagnostics can open a counter-driven hinge whose own level has no compatible event rule capable of writing a nonzero value to that counter. The note explains which target the default value zero selects. This is advisory: a rule being present does not prove the player can trigger it or that a torque-limited hinge will reach its target.

Under **Alternate hinge target**, **Use a level rule’s counter** fills the counter name from an existing rule in the current level. A rule with a missing or incompatible object is not offered. This does not rename a counter or change its threshold, comparison, hinge angles or the rules. You can still type a name manually.
