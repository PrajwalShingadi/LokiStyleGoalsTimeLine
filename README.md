# T.G.A. — Temporal Goals Authority

A retro, 70s-bureaucracy / CRT-terminal goal tracker that shows each goal as a **timeline branching off your Prime Timeline**. The look is inspired by the TVA from *Loki*.

## Run it
No build step. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## How it works
- **Open New Timeline**: register a goal with a start (branch point), a target (convergence) and milestones (`Milestone | YYYY-MM-DD`, date optional).
- **Timeline Monitor**: each goal branches off the Prime Timeline. A solid line shows progress made and a dashed line shows what's left. Milestones are nodes and the ◇ marks the target date. Drag to pan; use Ctrl/⌘ + scroll or the zoom buttons to zoom.
- **Statuses**
  - `STABLE`: on track.
  - `BRANCHING`: a milestone is overdue, or progress is well behind the time elapsed.
  - `NEXUS EVENT`: past the target date. The branch flickers red.
  - `SEALED`: achieved. The branch merges back into the Prime Timeline.
- **Case Files**: click a card or a branch to open its file. Tick off milestones, add log entries, edit, seal, or prune the timeline.
- **Archive**: everything is saved in your browser's `localStorage`. Use Export/Import to back it up as JSON.

Demo timelines are seeded on first launch. Prune them when you're ready.
