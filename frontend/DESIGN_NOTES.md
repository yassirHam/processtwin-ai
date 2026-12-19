# ProcessTwin AI frontend

## Desktop workspace

Open workspace leads directly to `/overview`. Load the navigation and overview with the application so either can render while the event log loads. Keep heavier views behind the workspace loading boundary. Show separate recovery actions for a failed request, an empty registry and a view that fails to load.

Group the collapsible sidebar into Analysis, Planning and Data. Keep the active log and import action in the header. The overview presents four metrics, monthly trends beside deadline performance, then the highest scoring bottleneck with links to inspect it or test a change.

Give each tool one main task at a time. Predictions separates the risk list, scoring and diagnostics. The digital twin keeps controls beside the comparison chart. The process map and advisor expose further details on demand.

Use DM Sans for headings and controls and JetBrains Mono for identifiers. The workspace uses a slate canvas (`#f5f7fc`), white panels, navy navigation (`#101831`) and indigo actions (`#4854dc`). Keep shared values in `src/styles/tokens.css`.

With the API running, a populated sample log, Vite, Chrome and Python Playwright installed, run `python tests/workspace_smoke.py http://localhost:5173` from the project root. Substitute the active Vite origin if needed.

## Desktop landing page

The root route uses an independent WebGL art direction. The light workspace described above begins at `/overview`. The landing page renders the curved LED wall and wordmark into a texture, then samples that texture through an original bevelled glass sculpture. Four 10-second films follow a synthetic order, a model forecast, a simulation across orders and a proposed review rule. The gallery stays on the landing page. Only Open workspace leads to the dashboard.

Use wheel gestures, the arrow keys or header navigation to change chapters. Drag the sculpture to rotate it. Reset view clears the manual rotation. Glass changes transmission. Sound starts muted. Reduced motion stops idle animation, and a WebGL-free fallback preserves the routes.

[Four chapter films](../docs/assets/processtwin-story.mp4) · [Opening frame](../docs/assets/processtwin-landing.jpg)


### Rebuild the desktop films

From the project root use the backend Python environment to run `python scripts/landing_story.py`. It retrains the sample model in a temporary directory and writes `frontend/src/pages/storyData.json`. This is a historical replay of one held-out snapshot. Other snapshots of the same order can occur in training. The simulated wait times come from `ppt_world/sim_data.json`. The advisor chapter illustrates proposed checks.

With the Vite dev server running, run `python scripts/render_landing.py http://localhost:5176` using a Python installation with Playwright, Chrome and imageio-ffmpeg. Substitute your local Vite origin. The renderer evaluates the same drawing code as the still previews at 24 fps. The four MP4s in `frontend/public/` are loaded one at a time by the active chapter. Playback pauses in hidden tabs. Reduced motion starts with the result visible. Use the timeline to seek, pause or replay.
