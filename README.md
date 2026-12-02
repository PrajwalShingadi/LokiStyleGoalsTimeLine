# T.G.A. — Temporal Goals Authority

A retro, 70s-bureaucracy / CRT-terminal goal tracker that shows each goal as a **timeline branching off your Life Line**. The look is inspired by the TVA from *Loki*.

## Run it
No build step. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## How it works
- **Open New Timeline**: register a goal with a start (branch point), a target (convergence) and milestones (`Milestone | YYYY-MM-DD`, date optional).
- **Timeline Monitor**: each goal branches off the Life Line, a glowing line through the center of the monitor. It's bright for time lived and dimmer for time ahead, with a pulsing "you are here" marker. A solid line shows progress made and a dashed line shows what's left. Milestones are nodes and the ◇ marks the target date.
- **Scroll & zoom**:
  - **Scrubber bar**: shows your whole range of goals at a glance. Drag the highlighted window, or click anywhere on the bar, to jump there. ⏮ ◀ ▶ ⏭ step through time.
  - **Zoom**: use the − / + buttons, the slider, or the view presets **1M · 3M · 6M · 1Y · 2Y · ALL**. Your zoom level is remembered.
  - **Mouse**: drag the timeline or use the scroll wheel to travel through time. Ctrl/⌘ + scroll (or a trackpad pinch) zooms around the cursor.
  - **Touch**: swipe to scroll, and pinch with two fingers to zoom.
  - **Keyboard** (click the timeline first): ← → scroll (Shift for bigger steps), + − zoom, 0 shows all, T jumps to today, Home/End go to the start/end.
  - **◉ PRESENT**: centers today. If everything already fits on screen, it zooms in to six months around today.
  - **Goal names** slide along their branch so they stay visible while you scroll.
- **Statuses**
  - `STABLE`: on track.
  - `BRANCHING`: a milestone is overdue, or progress is well behind the time elapsed.
  - `NEXUS EVENT`: past the target date. The branch flickers red.
  - `SEALED`: achieved. The branch merges back into the Life Line.
- **Decay (inactivity)**: every action you take on a goal counts as activity: ticking or adding a milestone, writing a log note, editing it, or pressing **REPORT IN**. A live goal with no activity decays:
  - 7+ idle days: `FADING`. The branch dims and flickers now and then.
  - 14+ idle days: `UNSTABLE`. It dims further and starts to crack.
  - 30+ idle days: `DECAYING`. It's nearly transparent, broken, glitching and shedding ash, and its title is struck through. Its folder card turns grey.

  Any activity restores it straight away. Sealed goals never decay. Hover over a branch to see it clearly.
- **Case Files**: click a card or a branch to open its file. Tick off milestones, add log entries, edit, seal, or prune the timeline.
- **Storage**: there's no server or database. Everything is saved in your browser's `localStorage`, under the key `tga.archive.v1`.
  - Data stays on that one browser on that one device. It doesn't sync to other devices or browsers.
  - Clearing site data or browsing history, or using private/incognito mode, erases it.
  - Use **Export Archive** to download a `.json` backup, and **Import Archive** to restore it or move it to another device.

Demo timelines are seeded on first launch. Prune them when you're ready.
