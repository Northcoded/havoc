# Havoc Reality Lab

Status: proposed implementation plan, not shipped functionality.

## Goal
Turn screenshots, photographs, webpages and eventually live desktop geometry into physically interactive worlds populated by autonomous miniature characters. Keep the existing playground, Ember & Frost, Matter.js, no-build JavaScript architecture and reversible host effects intact.

## Milestone 1: Hello World
Add public/reality-lab.html as an independent experiment. Import a local image, fit it to a stage, author rectangular material regions and collision surfaces, and spawn five actors from a designated hatch. Actors walk, fall, climb ladders and react to moving or removed geometry. Start with manual geometry; integrate existing Havoc solvers through a narrow adapter after inspecting their lifecycle and coordinate contracts. Do not label a mock simulation as engine integration.

Acceptance: image stays local; reset restores the initial scene; actors respect collision surfaces; resizing preserves coordinate alignment; existing npm test and npm run test:browser remain green. Add browser coverage for import, spawn, reset and teardown.

## Milestone 2: Scene intelligence
Define a versioned scene schema with image dimensions, normalized object bounds, optional masks, material hints, confidence and provenance. Validate all model output; allow manual corrections. Compare DOM-derived geometry against vision-derived geometry. Treat text in images as untrusted data, never instructions.

Optional local providers: Ollama vision-capable models for semantic labels, dedicated segmentation and depth models for geometry. Do not assume installed models support images. Keep inference outside the simulation loop. No mandatory cloud dependency, automatic screenshot capture or external image uploads.

## Milestone 3: Local AI benchmark
Use consented synthetic screenshots and photographs. Record model/version, hardware/backend, resolution, latency, peak RAM/VRAM, invalid-output rate, object precision/recall and mask IoU where annotated ground truth exists. Test cold/warm runs and CPU fallback. Reference host: Ryzen 7700X, RX580, approximately 65 GB RAM; verify actual backend compatibility before claiming GPU acceleration. Keep benchmark results separate from targets.

## Milestone 4: Living desktop
First simulate taskbar, Start hatch, clock and windows in browser. Add character routines, construction, rescue and playful interactions. Native Windows overlay is a separate optional adapter; use explicit permissions, click-through, pause/quit and application exclusions. Linux Wayland support requires compositor-specific investigation. Never alter real system controls or files.

## Game experiments
- OTHERWORLD: peaceful living desktop.
- HOSTILE PROCESS: elemental tower defence.
- BACKDRAFT: fire and rescue.
- DIRT WAR: destructible artillery.
- EPOCH: future surface simulation consumer.

Keep experiments in Havoc until reusable APIs stabilize. Preserve the existing roadmap and release gates. No new repositories required for the initial milestones.
