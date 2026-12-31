# Mouse input and text selection in dif

<small>Prepared December 30, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>25</td><td>Insertions (+)</td><td>1,296</td></tr>
> <tr><td>Added</td><td>5</td><td>Deletions (-)</td><td>1,040</td></tr>
> <tr><td>Deleted</td><td>2</td><td>Net change</td><td>+256</td></tr>
> </table>

</small>

## 1. Purpose

A reviewer could copy a reference such as `file.rs:12` from the agent's output in dif<sup>G3</sup>, but a mouse-aware agent running in that same pane could not receive clicks or wheel input through dif. Reviewers still need to copy text when the agent receives mouse input, even in terminals that intercept Shift or Alt.

This change:

- Routes mouse input to the agent when it requests it and makes the review tabs clickable (§4).
- Keeps local drag-to-copy attached to the original content as a pane scrolls (§5).
- Adds **Select text<sup> G13</sup>** to copy from the focused pane with the keyboard (§6).
- Restores the drawing terminal<sup> G5</sup> on exit, error, or a panic on the drawing thread (§7).

## 2. Background technical context

```text
apps/difit-wrapper/
├── Cargo.toml                         (changed)
├── src/pty_pane.rs                    (changed)
└── src/tui/
    ├── app/                           (changed)
    │   └── select/surfaces.rs         (new)
    ├── draw.rs                        (changed)
    ├── event_loop.rs                  (changed)
    ├── guide.rs                       (changed)
    ├── palette.rs                     (changed)
    ├── start_review/control.rs        (changed)
    └── terminal.rs                    (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `Cargo.toml` | The dif<sup>G3</sup> package manifest. It adds the shared `ratatui-mouse` toolkit used to interpret gestures and copy selected text. |
| `pty_pane.rs` | Owns a parser and an input writer for each child process. |
| `app/` | Routes input to the focused view, the agent, and the clipboard. |
| `select/surfaces.rs` | Adapters that let the shared controller read and scroll the text displayed by dif's<sup>G3</sup> views. |
| `draw.rs` | Draws the terminal interface and records the rectangles used to identify views under the pointer. |
| `event_loop.rs` | Receives terminal input and gives the application and mouse controller opportunities to handle it. |
| `guide.rs` | Manages rendered Markdown views and their scroll positions in the left pane. |
| `palette.rs` | Lists the commands available in the palette. The app runs the action selected there. |
| `terminal.rs` | Sets up and restores the outer terminal<sup> G5</sup> around dif's<sup>G3</sup> event loop. |

</small>

## 3. Shape of the solution

A shared controller interprets mouse input between the time dif<sup>G3</sup> draws a frame and the time it acts on a gesture. On each frame, `draw` clears and rebuilds the rectangles that locate the tabs and content. `MouseController::handle_event` interprets input against the latest rectangles and returns a mouse report<sup> G6</sup>. dif applies the report to its tabs, focus, pane input, or clipboard. Terminal cleanup wraps the event loop independently of how any one gesture is handled.

```mermaid
flowchart TD
  Draw["dif draws panes<br/>and view tabs"]
  Areas["Drawn rectangles identify each tab and content view"]
  Controller["Shared controller interprets input against the drawn areas and visible text"]
  Report["Gesture report names the target and the outcome"]
  SideEffects["dif applies focus, tab, scroll, agent input or clipboard effects"]
  Draw --> Areas --> Controller --> Report --> SideEffects
  SideEffects -->|Next frame reflects<br/>the change| Draw
```
> *The rectangles come from the frame that drew the visible content. The controller reports the gesture to dif<sup>G3</sup>, which applies the changes to the app or the terminal child process.*

The app replaces its two pane rectangles, selection, and click counter with `HitAreas<Target>` and `MouseController<Target>`. Each rectangle identifies one of the three view tabs, the currently displayed left-pane view, or the agent pane<sup> G1</sup>. The dependency is `ratatui-mouse` v0.1.0 with `vt100` enabled. Cargo locks it to commit `1e360ebf3729c8ec2f580488041d009b1da17e01` [1].

## 4. dif routes mouse input to drawn views or to the agent

When a reviewer presses the mouse button, the controller decides whether dif<sup>G3</sup> handles the gesture locally or forwards it to the agent. The target<sup>G11</sup> chosen on press also receives the matching drag and release as the pointer moves. With no selection or forwarding gesture active, the controller looks up the target under the pointer for each wheel event.

In the left pane, the labels **Logs**, **Test plan**, and **Diff guide** open their respective views on click.

![Cropped view tabs in dif](2026-12-30_m1-dif-mouse-adoption-assets/dif-view-tabs.png)
> *Clicking a tab changes the view in the left pane.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The tabs open **Logs**, **Test plan**, or **Diff guide**. |

### 4.1 The press determines which tab or pane receives a matching drag and release

To keep a drag tied to where it started, the controller saves the button, target<sup>G11</sup>, and any forwarding request on press. It looks up the target's current rectangle for each matching drag or release and clamps the pointer to that rectangle before converting coordinates.

```mermaid
%%{init: {"flowchart": {"rankSpacing": 75}}}%%
flowchart TD
  Press["Mouse press hits a drawn tab or pane"]
  Request{"Agent requests mouse input and local selection override is off"}
  Forward["Capture the agent request for the gesture"]
  Local["Start local selection or track the button for focus or a tab click"]
  Release["Matching drag and release<br/>use the target<br/>from the press"]
  Press --> Request
  Request -->|Yes| Forward
  Request -->|No| Local
  Forward --> Release
  Local --> Release
```
> *Moving the pointer during a drag preserves the target<sup>G11</sup> from the press. Local selection<sup> G7</sup> and forwarding then use that target's current rectangle.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Yes** | The agent requests mouse input and no local selection<sup> G7</sup> override applies. |
> | **No** | The press stays in dif<sup>G3</sup> because there is no request or local selection<sup> G7</sup> takes priority. |

#### Step 1. `App::route_mouse`

`dispatch_input` calls `App::route_mouse` before regular key handling. With a modal open, dif<sup>G3</sup> cancels the active mouse gesture and lets its normal modal handler receive keyboard input. Otherwise `App::with_surfaces` temporarily borrows the visible pane content. `App::route_mouse` passes those surfaces, the frame's rectangles, and the input event to `MouseController::handle_event`. Tab rectangles need only a target<sup>G11</sup>. The active Markdown surface<sup> G9</sup> exists only when the corresponding view has rendered lines.

#### Step 2. `MouseController::handle_event`

The controller reads the pressed target<sup>G11</sup> and any mouse reporting request exposed by that target. The agent's terminal parser supplies its current request. To make the output in Logs selectable, `LogSurface` reuses `Vt100Surface` for text and scrolling while leaving the mouse request<sup> G10</sup> empty. Shift or Alt reaching dif<sup>G3</sup> on the press selects the local path, as does active keyboard selection in the pressed pane. The controller converts forwarded coordinates from outer terminal<sup> G5</sup> cells into the agent's one-based cells and keeps the request from the original press. It emits bytes only for supported events. Press-only mode drops the release, and the controller never forwards bare pointer motion. A resize or focus-loss event, a missing target rectangle, or app cancellation ends the active gesture.

#### Step 3. `App::apply_mouse_report`

dif<sup>G3</sup> uses the reported press to focus a pane and checks for a left-button click on a tab before switching views. It calls `PtyPane::send` to queue forwarded bytes for the agent's existing pseudoterminal writer. In the forwarding test, the agent requests SGR button events. The first visible cell maps to column 1 and row 1, so the test records `ESC[<0;1;1M` on press and `ESC[<0;1;1m` on release. The same test verifies that a modal, local modified drags, and a drag on the log<sup>G4</sup> contribute zero bytes to that writer. For a local copy, `MouseController::handle_event` returns the selected text. `App::apply_mouse_report` passes it to the app's clipboard function and shows the result in the footer.

#### A gesture keeps the agent's mouse reporting mode through release

If the agent changes its mouse request<sup> G10</sup> mid-gesture, the controller still uses the request it saved in step 2. The controller encodes each supported drag or release in that mode.

```mermaid
%%{init: {"state": {"nodeSpacing": 52, "rankSpacing": 50}}}%%
stateDiagram-v2
  state "No active mouse gesture" as Idle
  state "Gesture tracks the pressed target and button" as Active
  Idle --> Active: Press lands on a<br/>registered target
  Active --> Active: Matching drag uses the pressed target
  Active --> Idle: Matching button release completes the gesture
  Active --> Idle: Resize, focus loss,<br/>modal opens, or<br/>target disappears
```
> *A matching release completes the gesture. A cancellation ends it before any subsequent release can produce an outcome for that gesture.*

#### Only the agent receives forwarded bytes

In step 3, the app writes forwarded bytes only for `Target::Agent`. A program writing to **Logs** can emit mouse-mode sequences without gaining an input path.

**Replacing the agent ends the gesture.** When **Ctrl+N** or a review prompt starts a replacement process, the app forgets the old agent's target<sup>G11</sup>. The new parser takes over the main screen and scrollback with default input modes. Late output stays with the old parser. A held button's release cannot reach the new process, which must request mouse input for itself.

### 4.2 A wheel event can scroll locally, send mouse input, or send arrows

Before and after the change, ordinary local wheel input scrolls the pane under the pointer, even when the other pane has focus. Over the agent, a vertical wheel event normally forwards as mouse bytes when the agent's tracking mode supports it. When the mouse request<sup> G10</sup> has tracking off and the agent is on its alternate screen, it gets three up or down keys per notch by default, encoded for its current cursor mode. With no mouse selection or forwarding gesture active, Shift, Alt, or keyboard selection in the hovered pane keeps wheel handling local. In the application-cursor test, wheel up gives three `ESC O A` sequences and wheel down gives three `ESC O B` sequences.

A local vertical wheel report moves the Markdown pager<sup> G8</sup> or scrolls terminal history. During a mouse selection or forwarding gesture, wheel input follows the original press's target<sup>G11</sup>. With neither gesture active, both versions ignore wheel input over an unregistered cell. A local horizontal wheel event does not move the content.

## 5. Local selection follows the text through scrolling

When dif<sup>G3</sup> handles a selection locally, the controller saves its inclusive text range in the pane's content coordinates<sup> G2</sup>. This preserves the selection when scrolling changes which part of that content is visible.

### 5.1 Each view tells the controller which text is visible and how to copy it

**File: `apps/difit-wrapper/src/tui/app/select/surfaces.rs`**

```rust {3-7,11}
impl SelectableSurface for MarkdownSurface<'_> {
    fn origin(&self) -> ContentPoint {
        let (line, column) = self.guide.scroll();
        ContentPoint {
            line: i64::from(line),
            column: u32::from(column),
        }
    }
    ...
    fn text(&mut self, range: ContentRange) -> String {
        self.with_lines(|lines| lines.text(range))
    }
}
```

The Markdown adapter<sup> G9</sup> reads both offsets from the pager<sup>G8</sup> that draws its text and uses `LineSurface` to extract text from the rendered lines.

In the scrolled-view test, the pager<sup>G8</sup> cursor moves from the first rendered row, indexed 0, to row index 12. The seven-row viewport has positions 0 through 6. From offset 0, the smallest scroll that reveals the cursor places it at position 6. The new zero-based scroll offset is `12 - 6 = 6`. A drag across the top of the viewport then selects rendered row index 6 and copies `row-6.rs:12`. To paint the highlight, dif<sup>G3</sup> projects the selection in the opposite direction through the current origin<sup>G12</sup> and clips it to the currently registered target<sup>G11</sup> rectangle.

The terminal adapter subtracts the current scrollback offset from the total number of retained history rows to find its origin<sup>G12</sup>, then preserves that offset while reading text. Copying from a terminal joins rows through soft wraps. Copying Markdown reads the plain text of the rendered lines.

Both implementations focus the pane on a local left press in its content. A plain click copies nothing. An ordinary drag extends the range from the press to the pointer in the original pane's text. On release, both versions send a nonblank selection to the clipboard and leave it highlighted.

With no modal open, a left press outside all registered rectangles clears any existing selection without changing focus in both versions. The old handler ignored other buttons there. The controller applies the clearing rule to every button.

On release of a drag selection, the old handler kept the highlight and skipped copying only if the extracted string was empty. Two empty Markdown slices joined with a newline could pass that guard. The controller now checks `text.trim().is_empty()` and drops empty or whitespace-only selections without a clipboard write.

A double-click still selects a word, and a triple-click selects a line. The controller counts up to three nearby presses independently of the active gesture. It accepts consecutive presses within one cell and 500 ms on the same target<sup>G11</sup>, and extends by words or lines if the reviewer then drags. A modified press on the same target can extend a finished selection. A plain new click starts fresh, and an ordinary key press outside keyboard selection clears the highlight. Switching left-hand tabs draws only a highlight that belongs to the view on screen.

### 5.2 Scrolling continues when the pointer stops beyond an edge

A drag can keep moving the viewport without more mouse events. The event loop limits its usual 50 ms wait to the controller's next deadline and ticks the controller even when the poll returns no input. The Markdown adapter<sup> G9</sup> uses `MarkdownSurface::scroll_by` to call `Guide::scroll_selection_by`. The guide moves the pager<sup>G8</sup> cursor past the viewport edge so the following redraw keeps the new scroll position. If a modal has opened, the tick cancels the gesture and still lets the controller clear pending timing. The modal regression advances the clock one second and checks that the expired deadline is gone, so the loop can resume ordinary polling.

### 5.3 Removing a rendered document clears the text available to keyboard selection

#### The Problem

A document may disappear while dif<sup>G3</sup> is running. The first implementation of keyboard selection on this branch could read the old rendered lines after the app drew the empty view.

#### The Solution

When dif<sup>G3</sup> draws an empty Markdown view, it clears the old lines. `App::with_surfaces` only builds a Markdown surface<sup> G9</sup> from nonempty rendered lines, so selection over the empty view has no earlier text to copy. The removal regression refreshes and redraws each Markdown view after deleting its file. It checks that neither a range selected before removal nor a new selection can copy the removed text.

## 6. Select text lets reviewers copy with the keyboard without sending keys to the agent

The adapters that supply text for mouse selection also support keyboard selection through **Select text<sup> G13</sup>** in the command palette. When the reviewer chooses it, `App::execute_palette_action` calls `App::select_text` for the focused pane. The command starts at the leftmost visible column of the last visible content row, clamped to the available content.

Press **Ctrl+P** from either pane and enter **Select text<sup> G13</sup>** to find the command.

![Select text command in the dif palette](2026-12-30_m1-dif-mouse-adoption-assets/dif-select-command.png)
> *The command starts keyboard selection in the pane that has focus.*

![Keyboard selection mode in dif with the agent pane focused](2026-12-30_m1-dif-mouse-adoption-assets/dif-select-active.png)
> *In the test session, local selection<sup> G7</sup> highlights `file.rs:12` in the right agent pane<sup> G1</sup>. The footer shows the keys that dif<sup>G3</sup> handles during selection.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Agent output containing the path selected for copying. |
> | **B** | The **Select text<sup> G13</sup>** footer hint, displayed while keyboard selection is active. |

While keyboard selection is active, the controller handles selection keys before dif<sup>G3</sup> can pass them to the focused pane. The regression test enables mouse tracking on the agent's terminal parser and starts selection from the palette. The keys `g`, `W`, and `y` copy `file.rs:12`. The child receives only the `~` marker typed after selection exits. The same order protects the Markdown pager<sup> G8</sup> from selection keystrokes even when the main pane is focused.

`draw` asks `App::select_mode_position` to locate the selection cursor on screen. For Markdown, the draw pass uses that cursor's column to set horizontal scroll when the selection belongs to the active view. In the wide-line regression, `g` moves to the first row and **End** moves to the `Z` after one hundred `x` characters. The next frame places the cursor on that `Z`. The hint stays visible even if the cursor scrolls offscreen. A modal hides it. A copy result replaces it for three seconds.

```mermaid
%%{init: {"state": {"nodeSpacing": 172, "rankSpacing": 210}}}%%
stateDiagram-v2
  state "Ordinary keyboard input" as Ordinary
  state "Move the selection cursor" as MoveCursor
  state "Extend a cell, word, or line range" as ExtendRange
  Ordinary --> MoveCursor: Run Select text on selectable content
  MoveCursor --> ExtendRange: Start a selection<br/>with v, W, or V
  ExtendRange --> MoveCursor: Escape clears the range
  MoveCursor --> Ordinary: Escape leaves<br/>Select text
  ExtendRange --> Ordinary: y copies a nonblank range<br/>and exits
  MoveCursor --> Ordinary: y exits without<br/>a range to copy
```
> *Escape can clear a selection while keeping its cursor active. Copy exits Select text<sup> G13</sup> and asks dif<sup>G3</sup> to write to the clipboard if the range has nonblank text.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **v** | Start selecting individual cells. |
> | **W** | Start selecting words. |
> | **V** | Start selecting lines. |
> | **y** | Copy any nonblank selection and leave keyboard selection. |

## 7. dif restores mouse reporting and the drawing screen on exit

After input handling finishes, the outer terminal<sup> G5</sup> still needs its ordinary screen, cursor, and input mode. `tui::run` calls `terminal::with_terminal` around the event loop. The wrapper uses crossterm to manage raw mode, the alternate screen, and the cursor, and the toolkit to manage mouse reporting on the drawing stream.

**File: `apps/difit-wrapper/src/tui/terminal.rs`**

```rust {3-7}
fn restore(out: &mut impl Write) -> Result<()> {
    // Try every step even if an earlier write or flush failed.
    let mouse = disable_mouse_reporting(out).context("disabling mouse reporting");
    let alternate = execute!(out, LeaveAlternateScreen).context("leaving alternate screen");
    let cursor = execute!(out, Show).context("showing cursor");
    let raw = disable_raw_mode().context("disabling raw mode");
    mouse.and(alternate).and(cursor).and(raw)
}
```

The wrapper enables raw input, enters the alternate screen, and enables press/release, button-motion, and SGR coordinates through the toolkit. These settings for the outer terminal<sup> G5</sup> are independent of the mouse modes the embedded agent requests. Cleanup attempts every step even when an earlier operation fails. The result preserves a setup or event-loop error if one already occurred.

```mermaid
%%{init: {"state": {"nodeSpacing": 48, "rankSpacing": 99}}}%%
stateDiagram-v2
  state "Ordinary terminal state" as Ordinary
  state "Raw mode and<br/>drawing setup" as Setup
  state "Event loop runs with mouse reporting" as Drawing
  state "Cleanup attempts all four restoration operations" as Cleanup
  Ordinary --> Setup: dif enables raw mode
  Setup --> Drawing: Enter alternate screen and enable mouse reporting
  Setup --> Cleanup: Setup returns an error after raw mode enabled
  Drawing --> Cleanup: Loop returns or drawing thread panics
  Cleanup --> Ordinary: Restoration succeeds
```
> *If the drawing thread panics, the hook attempts restoration before calling the previous panic reporter. When leaving the alternate screen succeeds, the diagnostic appears on the ordinary screen.*

The hook checks the drawing thread's ID before restoring output and always delegates panic reporting to the previous hook. The wrapper reinstalls the prior hook behavior before returning or resuming the unwind. The Unix subprocess regression asserts mouse resets, alternate-screen exit, cursor visibility, and raw-mode restoration on success, a returned error, and an intentional panic. On panic it also checks that the alternate-screen exit precedes the diagnostic.

## 8. Interface changes

After a local copy, the footer reports the result. The tab controls appear in §4 and the keyboard controls in §6.

![Copy confirmation in the dif status line](2026-12-30_m1-dif-mouse-adoption-assets/dif-copy-status.png)
> *A successful copy of `file.rs:12` reports ten characters.*

## 9. Decisions

- **Use the tagged release of `ratatui-mouse` for text selection, gesture interpretation, and mouse reporting.** Keeping dif's<sup>G3</sup> separate implementation would leave the same gesture and text-extraction rules in two places. Revisit the pin if a supported terminal fails a retained gesture or cleanup regression.
- **Send mouse input to agent applications that request it and give reviewers a keyboard copy command.** Keeping every mouse event local would prevent features such as interacting with an agent's full-screen view. Revisit the routing if real terminal mode negotiation cannot be represented by the toolkit's current request.
- **Give each left-pane view a separate mouse target<sup> G11</sup> and keep the log<sup>G4</sup> read-only.** Sharing a target would let one document's highlight appear over another in the same pane. The log supplies text for selection without receiving forwarded input. Revisit the adapters if dif<sup>G3</sup> adds another pane with an input writer.
- **Restore the terminal running dif<sup>G3</sup> before reporting a panic on the drawing thread.** Cleanup only on normal return would leave the diagnostic on the alternate screen. Revisit who restores it if drawing moves to another thread.

## 10. Deliberately not handled

Mouse handling changes in the terminal interface. The browser review and stored review documents keep their existing formats.

The final release suites on macOS and Linux each passed 663 tests and skipped one opt-in live difit test. The 118 focused macOS terminal tests cover both restart paths, the 80-column hint, help text and copy notices. An earlier web-shell test hit a port collision in parallel and passed on serial rerun. Windows MSVC hit the same Unix-specific errors on both branches, blocking ConPTY verification.

Earlier terminal tests exercised xterm.js, Orca, and iTerm2. The real iTerm2 runs used a Tart macOS guest. The reviewed binary also passed direct, stock tmux, and full tmux checks with xterm.js and Orca, and clean copy and exit checks across the five guest iTerm2 profiles. The terminal drivers used a scripted agent. The panic tests across terminals ran before the final selection fixes. On the reviewed revision, a separate regression checks cleanup after a panic in a Unix pseudoterminal.

## 11. Open questions

There are no open questions for the reviewer.

## 12. Sources

[1] AvandarLabs, `ratatui-mouse` at the commit pinned by the dif lockfile. https://github.com/AvandarLabs/avandar-tui-kit/tree/1e360ebf3729c8ec2f580488041d009b1da17e01/crates/ratatui-mouse

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Use a mouse-reporting terminal. For clipboard checks, use local macOS or an SSH client terminal configured to accept OSC 52 clipboard writes. From the repository root, build dif<sup>G3</sup>.

   ```sh
   cargo build --release --locked --manifest-path apps/difit-wrapper/Cargo.toml
   ```

2. Launch dif<sup>G3</sup> with its usual Claude agent, or append `--codex` for Codex.

   ```sh
   apps/difit-wrapper/target/release/dif develop
   ```

3. If the review prompt opens, press `Esc` for **Not now**.
4. Click **Test plan**, **Diff guide**, and **Logs** in turn.
   - **Before this change.** Changing the left view required the keyboard.
   - **Now.** Clicking a label opens its view and focuses the left pane.
5. Open a left view with scrollable content. Click inside the right pane to focus the agent.
6. Turn the wheel over the left content. The left view should scroll and the agent should keep focus.
7. In **Diff guide**, drag across text on two rendered lines and release. If the review has no guide yet, use output in **Logs**. Verify the highlight and **Copied N characters**.
8. Paste into a scratch text editor to check the text.
9. Where more content exists beyond a visible edge, repeat the drag and hold the pointer past that edge. Check that the pane keeps scrolling.
10. Click the right agent pane<sup> G1</sup> to focus it.
11. Open the command palette with `Ctrl+P`, enter the following filter, and press `Enter`.

    > Select text<sup> G13</sup>

12. Press `g` to go to the first available row and use the arrows to move to a visible word.
13. Press `W` and `y`. Verify that the word is on the clipboard and the agent did not receive the selection keys.
14. Open **Select text<sup> G13</sup>** again, start a range with `v`, and extend it with the arrows.
15. Press `Esc` twice to clear the range and exit without copying.
16. Press `Ctrl+Q` after leaving **Select text<sup> G13</sup>**. At the shell prompt, check that the cursor is visible and mouse input no longer appears as text.
17. Run the focused terminal tests. The agent tests set known terminal modes and record the exact input bytes. Expect all tests to pass, including both wheel directions in application cursor mode, the removed-document regression (§5.3), and the subprocess checks for normal return, error, and panic.

    ```sh
    cargo test --release --locked --manifest-path apps/difit-wrapper/Cargo.toml tui::
    ```

    - **Before the fix in §5.3.** The first keyboard-selection implementation on this branch could copy old lines after the app drew the empty view.
    - **Now.** After the file disappears and the app redraws, neither a prior range nor a new selection can copy the removed text.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** agent pane | The pane containing the agent's terminal session and output. |
| **G2** content coordinates | Positions in a pane's underlying text, independent of which portion is currently visible. |
| **G3** dif | The terminal interface used to review a change alongside an agent. |
| **G4** difit output (log) | Output displayed in the Logs view, which exposes text for selection but does not receive forwarded mouse input. |
| **G5** drawing terminal (outer terminal) | The terminal running dif<sup>G3</sup>, whose screen and input modes dif sets up and restores. |
| **G6** gesture report (mouse report) | The controller's result describing the target<sup>G11</sup> and effects of an input event for dif<sup>G3</sup> to apply. |
| **G7** local selection | Selection that dif<sup>G3</sup> performs on the text a reviewer sees, using the mouse or the keyboard. |
| **G8** Markdown pager (pager) | The part of a rendered document view that keeps its cursor visible as the reviewer moves through the document. It tracks the top visible row and leftmost visible column. |
| **G9** Markdown surface (Markdown adapter) | An adapter that exposes a rendered Markdown view's text and scrolling to the selection controller. |
| **G10** mouse request | The mouse reporting mode requested by the program running in the agent's terminal. |
| **G11** mouse target (target) | The tab or content view associated with a rectangle from the latest draw. dif<sup>G3</sup> uses that association to tell which view a mouse event or highlight belongs to. |
| **G12** origin | The content position at the top-left of a selectable view's current viewport. |
| **G13** Select text | A command that lets a reviewer select and copy text from the focused pane using the keyboard. |

</small>
