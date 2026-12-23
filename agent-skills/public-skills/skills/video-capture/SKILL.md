---
name: video-capture
description: Use when asked to record, capture, or film a short video of a web app - a bug report or repro video for a developer, a feature demo or walkthrough, a before-and-after video of what a pull request, branch or fix changes, a screen recording to attach to an issue or pull request - or when an existing app video has no captions, no visible cursor, or clicks a viewer cannot follow.
---

# Video capture

Records a scripted, captioned mp4 of a web app with headless Playwright and
ffmpeg. You write one **scene file** per video: what to click, what each
caption says, what to box. The bundled scripts do everything else the same way
every time: a cursor that glides to every click, a click effect, captions that
move out of the way of what is clicked, boxes, zooms, a closing card, the
encode, an SRT sidecar, and review frames. No Playwright MCP is needed.

## Pick the mode

| Mode | Use when | Looks like |
| --- | --- | --- |
| `showcase` (default) | Showing what a feature does: a demo, a walkthrough, a release note | Soft yellow burst on each click, quiet translucent captions, soft boxes, a summary card |
| `pr` | Showing what a change does: a pull request, a before and after, a fix working | The `showcase` look, with captions edged and badged red for the old version, green for what now works, and blue for what is new |
| `bug` | The video exists to show something broken, with no fix to show yet: the user says bug, repro, or broken; the issue is labeled Bug; or its description has steps to reproduce or expected versus actual | Orange ring plus an outline on each clicked element, bold captions with step badges, red and green labeled boxes, zooms, an expected-versus-actual card |

Aesthetics win in `showcase`. In `bug`, being obvious wins. In `pr`, telling
old from new wins, so it needs **both versions of the app running**. The mode
changes the persona and the story too, not only the styling: read
[references/modes.md](references/modes.md) before writing the captions.

## Workflow

1. **Plan the beats.** One beat is one caption: what the viewer must notice,
   and the action that shows it. Bug and pr videos follow the structure in
   [references/modes.md](references/modes.md).
2. **Get the app running and find stable locators** (`getByRole`,
   `getByLabel`). Script any setup the viewer should not watch: sign in inside
   `prepare()`, and do setup in a segment before `shot.start()`.
3. **Write the scene file.** Copy
   [examples/showcase-scene.mjs](examples/showcase-scene.mjs),
   [examples/pr-scene.mjs](examples/pr-scene.mjs) or
   [examples/bug-scene.mjs](examples/bug-scene.mjs). The full API is in
   [references/scene-api.md](references/scene-api.md).
4. **Run it from the project root**, so Playwright resolves from that project:
   `node <this-skill>/scripts/capture.mjs path/to/scene.mjs`. Outputs go to
   `out/` next to the scene file unless you pass `--out`.
5. **Review the frames before calling it done.** Read
   `out/review/<name>/contact-sheet.jpg` (one frame per caption) and
   `clicks-sheet.jpg` (one frame per click), then any frame that looks off.
   Check every item in the review checklist below, and fix every warning the
   run printed.
6. **Fix and rerun** until the checklist passes. Trims only:
   `node <this-skill>/scripts/build.mjs <out-dir> <name>`.
7. **Deliver.** For Linear, follow
   [references/linear-upload.md](references/linear-upload.md) so the video
   plays inline. Otherwise hand over the mp4 path.

## Rules

- **Every on-camera click goes through `shot.click()` or `shot.type()`.** A
  bare `locator.click()` happens with no cursor and no click effect, so the
  viewer sees the app change by itself.
- **Caption first, then act.** Set the caption that explains a beat, hold
  about 1 to 1.5 s so the viewer starts reading, then click. Every caption
  stays on screen at least 3 s in total (4.5 s for two lines). The run warns
  about any caption under 3 s.
- **Gate every claim about state.** Before a caption says something was saved,
  cleared, or broken, `shot.gate()` must read the real state (database, API,
  or DOM). A failed gate fails the run and builds no video. A timing bug may
  need several runs. Never caption a state you did not check. In `pr`, what the old
  version did is a claim too.
- **Box the thing the caption names.** If a caption says "the count is
  wrong", a box or zoom must be on the count while it shows.
- **Keep secrets and private data out of frame**, and out of any public
  upload. Use test accounts and seed data.
- **Do not add Playwright's `recordVideo.showActions`.** The overlay draws its
  own cursor, and the two would show two cursors.

## Review checklist

| Check | What to look for in the frames |
| --- | --- |
| Clicks are visible | In `clicks-sheet.jpg`, the cursor is on the target at every click, with the mode's click effect |
| Captions never hide the action | No caption covers a click target, box, zoom, or the result of a click |
| Boxes are on the right thing | Each box frames what its label and caption name |
| Text is readable | Captions and labels are not cut off; zoomed text is on one line where the original is |
| The story is complete | Bug: before, steps, symptom, saved state, card. Showcase: setup, each feature beat, card. PR: the task on the old version, what was broken, the same steps on the new one, each new thing, card with what is not shown |
| Old and new are never mixed up (`pr`) | Every caption has its colored badge, and red is only on the old version. Nothing flashes or breaks on the new one: that is a finding to report |
| Nothing private | No real customer names, emails, tokens, or keys in any frame |

## Requirements

Node 18 or later, Playwright in the project (`playwright` or
`@playwright/test`, e.g. `npm i -D playwright`), a downloaded Chromium
(`npx playwright install chromium`), and `ffmpeg` plus
`ffprobe` on `PATH` (or `FFMPEG` and `FFPROBE` set to their paths). If
Playwright's pinned Chromium is missing, the newest installed headless shell
is used instead. Set `VIDEO_CAPTURE_CHROMIUM` to choose a binary.

## Common mistakes

| Mistake | Fix |
| --- | --- |
| Recording the sign-in or setup | Sign in inside `prepare()`, and call `shot.start()` after setup |
| Captions describing what already happened | Caption the beat, then act |
| A caption that claims a bug the run did not hit | Gate first. Rerun on a failed gate instead of loosening it |
| A `pr` video that only shows the new version, or calls a fix new | Run the old version and record it first. What it did there picks each badge |
| An old version staged by breaking the new one | Record the old version's own checkout, or say that it could not be recorded |
| One giant segment for two users | Use one `capture.segment()` per browser profile |
| A zoom placed on top of the thing it copies | Pass `at` (the zoom's top-left corner) in empty space near the original |
| A caption gone before anyone can read it | Hold before the click, and fix every short-caption warning |
| Treating a passing run as done | Read the contact sheet. Most defects only show in the frames |
