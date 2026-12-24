# Scene file API

A scene file is an ES module next to where its outputs should go.

```js
export const video = {
  name: "team-tasks-count-bug", // the mp4, SRT and review folder names
  mode: "bug", // "showcase" (default), "bug" or "pr"; --mode overrides it
  viewport: { width: 1600, height: 1000 }, // the default
};

// Optional, never recorded. Its return value is record()'s second argument.
export async function prepare({ browser }) {
  return { storageState: await signIn(browser) };
}

export default async function record(capture, prepared) {
  const shot = await capture.segment("repro", {
    storageState: prepared.storageState,
  });
  await shot.page.goto(URL); // off camera: before start()
  shot.start(); // the final video starts here
  // ... beats ...
  await shot.end(); // optional: open segments end automatically
}
```

## `capture`

| Member | What it does |
| --- | --- |
| `capture.segment(name, contextOptions?)` | Opens a recorded browser context with a fresh profile and returns a `shot`. `contextOptions` go to `browser.newContext()`, e.g. `storageState`, `locale`, `colorScheme`. Segments are joined in the order they end. Each needs a unique `name`, ignoring case |
| `capture.mode` | `"showcase"`, `"bug"` or `"pr"` |
| `capture.viewport` | The recording size |

Use one segment per browser profile, for example "browser A" and "browser B"
when a bug needs two users or a fresh browser, and one per version of the app in
a `pr` video.

## `shot`

| Method | What it does |
| --- | --- |
| `shot.page` | The Playwright page, for navigation and locators |
| `shot.start()` | Cuts everything recorded before this call |
| `shot.caption(text, { step, position })` | Shows a caption. `**bold**` is allowed; everything else is escaped. `step` adds a badge (`"Step 2"`). In `pr`, the badges `"Before"`, `"Now works"`, `"Changed"` and `"New"` color the caption. `position` is the preferred edge, `"bottom"` (default) or `"top"`. The caption moves to the other edge when what is in focus is under it. `caption(null)` hides it |
| `shot.click(locator, options?)` | Glides the cursor to the element, plays the click effect, clicks. `options` go to `locator.click()` (including `position` relative to the element's padding box). A target that stays covered fails before anything is drawn, unless you pass `force` |
| `shot.type(locator, text, { delayMs })` | Clicks the field, then types at a readable pace (55 ms per key) |
| `shot.moveTo(locator, options?)` | Glides the cursor onto an element without clicking, to point at it (honors `options.position`). The element may be disabled |
| `shot.box(locator, label?, { tone, side, minWidth, id })` | Scrolls the element into view and boxes it (fails if still outside the viewport). Tones: `problem` (red), `fine` (green), `info` (blue). The default is `info` in showcase and pr, and `problem` in bug. `side` places the label: `right` (default), `left`, `top`, `bottom`. `minWidth` climbs from the element to an ancestor at least that wide, to box a whole toast when the locator found its text. Returns the id |
| `shot.zoom(locator, { at, label, scale, tone, minWidth, id })` | Scrolls the element into view and shows a magnified copy whose top-left corner is at `at` (`{ x, y }` viewport pixels). Fails if the element stays outside the viewport, or if any of the frame or its label would be outside the picture; the error says which `at` values fit. The label sits 44 px above that corner, so `at.y` is at least 44 with one. `scale` defaults to 3 |
| `shot.remove(id)` | Removes one box or zoom |
| `shot.clear({ keep })` | Removes every box and zoom. The caption stays unless `keep` is `[]` |
| `shot.card({ title, rows, points })` | Covers the frame with the closing card. `rows` is a list of `[label, text]` (bug: Steps, Expected, Actual; pr: Fixed, Changed, Removed, New, Not shown). `points` is a list of strings (showcase summary). Hides the caption |
| `shot.hold(seconds)` | Waits on camera |
| `shot.gate(label, check)` | Runs `check()`, which returns a boolean or `{ ok, detail }`. A false result throws and no video is built. Logged with its detail |
| `shot.snapshot(label)` | Saves a PNG to `out/shots/`, for debugging only |
| `shot.end()` | Closes the context and saves its recording |

## What happens automatically

- The overlay survives reloads and cross-origin navigations. The cursor's
  position and the current caption are handed to each new document before its
  own scripts run, then confirmed by the recorder once it has loaded. Nothing
  is kept in the app's storage.
- Each segment records only its primary `shot.page`. If the app opens a popup
  or second tab inside that browser context, the segment fails so unrecorded
  windows are never silently omitted from the video.
- Boxes, zoom frames, labels and click targets are "in focus" while shown (a
  click target for 2.5 s). A caption that would cover one moves to the other
  edge, with a short fade. Removing focus never moves a caption back mid-beat.
- Pausing the app's clock with `page.clock` does not pause the overlay: captions
  still move, and click effects still end.
- The cursor goes where Playwright will click: at `position`, or in the middle
  of the first part of the element that shows. An inline link or label whose
  icon or checkbox comes from `::before` is clicked in its first visible line
  instead, beside any link or button that sits in the middle of that line. An
  inline-block or flex label is always clicked in its middle, so pass `position`
  if a link sits there. If the point is covered or off screen, Playwright first
  scrolls to it with a trial hover, so the app sees the mouse there before the
  drawn cursor arrives. If that opens a hover menu early, scroll the target into
  the clear before the beat.
- The overlay lives in a closed shadow root, so app CSS cannot restyle
  captions or cards and overlay text or zooms never match Playwright locators.
- The overlay draws above modal dialogs (`showModal()`), popovers and elements
  shown full screen, and the app cannot tell. Three limits remain:
  - A dialog opened from an animation-frame callback shows for a frame or two
    before the overlay is back on top.
  - A dialog or popover that opens in a closed shadow root which already has the
    focus covers the overlay until the focus leaves that root.
  - A popover in a shadow root the focus has never been in, or a full-screen
    element, covers the overlay if it opens without moving the focus. The
    overlay is back on top once the focus next moves.
- CSS `zoom` on the app's `html` or `body` is not supported. The overlay does not
  follow it, so boxes, zooms and the cursor land in the wrong place, and the
  check that a zoom is inside the picture is wrong too.
- A zoom is a still copy of what the element looks like when `shot.zoom()` is
  called: every computed style, generated content, form values, scroll
  positions, and canvas and video pixels. Later changes in the app do not reach it. It is `inert`, has no
  scripts or inline handlers, and draws custom elements as plain boxes, so the
  app's code never runs twice. An embedded frame shows as an empty box, and a
  closed shadow root cannot be read, so its contents are missing.
- A zoom of a see-through element gets the background color behind it, but not
  a background image or gradient. Zoom the element that has it instead. Part of
  an SVG cannot be zoomed alone: zoom the whole `<svg>`. Zoom a table rather
  than one of its rows, whose collapsed borders come apart.
- A list item zoomed alone keeps its number, drawn over the edge of the frame.
  Zoom the list to have it inside. A CSS counter that starts outside the zoomed
  element starts again, so zoom the element that resets it.

## Outputs

| Path | What it is |
| --- | --- |
| `out/<name>.mp4` | H.264, 25 fps, CRF 24, faststart. Usually under 3 MB a minute at 1600 x 1000, and much less for a mostly static UI |
| `out/<name>.srt` | The captions as a sidecar, for search and accessibility (they are already burned in) |
| `out/review/<name>/` | `frame-NN.jpg`: one per caption midpoint plus one near the end, tiled in `contact-sheet.jpg`. `click-NN.jpg`: one per `shot.click()` at the click effect's peak, tiled in `clicks-sheet.jpg`. `--no-frames` makes none, and removes the ones an earlier video of that name left |
| Console warnings | Any caption on screen under 3 s, which is too short to read |
| `out/raw/<name>/` | Segment webms and `segments.json` (trims, captions, gates, boxes) |

If the scene was recorded but the build failed, the recording is kept in a
`.vc-capture-*` folder inside `out/` and the error prints the `build.mjs`
command that finishes it. The video is then written to that folder. Delete the
folder once you have the video.

## Tips

- Prefer role locators (`getByRole("button", { name: "Save" })`). They also
  document the beat.
- A race that recording slows down may fire more or less often on camera.
  Gate on it and rerun rather than adding sleeps until it "works".
- Start an app with its dev tools hidden, so they stay out of frame.
