// A pr video: what a change does, shown as the same steps on the old version
// and then on the new one, with a gate on both sides of every claim.
//
// From the root of a project that has Playwright installed:
//
//   node <skill-dir>/scripts/capture.mjs <skill-dir>/examples/pr-scene.mjs --out <dir>
//
// demo-app.html sits next to this file, and its `?version=old` stands in for
// the base revision. In your own scene, BEFORE_URL is the base revision and
// AFTER_URL the changed one, each running from its own checkout on its own
// port. Never make the new version act like the old one.
const BEFORE_URL = new URL("./demo-app.html?version=old", import.meta.url).href;
const AFTER_URL = new URL("./demo-app.html", import.meta.url).href;

/** Names the video and records it in pr mode. */
export const video = { name: "team-tasks-count-change", mode: "pr" };

/** Records the old version, then the same steps on the changed one. */
export default async function record(capture) {
  await _recordBefore(capture);
  await _recordAfter(capture);
}

function _getLocators({ page }) {
  return {
    openCount: page.getByRole("status", { name: "Open tasks" }),
    venueCheckbox: page.getByRole("checkbox", { name: "Done: Book the venue" }),
    clearButton: page.getByRole("button", { name: "Clear completed" }),
  };
}

async function _gateCount({ shot, label, shouldBeTicked, expected }) {
  const { openCount, venueCheckbox } = _getLocators(shot);
  await shot.gate(label, async () => {
    const isTicked = await venueCheckbox.isChecked();
    const text = await openCount.textContent();
    return {
      ok: isTicked === shouldBeTicked && text === expected,
      detail: `ticked=${isTicked}, header reads "${text}"`,
    };
  });
}

async function _gateCountAfterTick({ shot, expected }) {
  await _gateCount({
    shot,
    label: `the header says ${expected} after the tick`,
    shouldBeTicked: true,
    expected,
  });
}

/**
 * Opens one version of the app for `_recordBefore` or `_recordAfter`, and
 * gates that both start from the same two open tasks.
 */
async function _openTeamTasks({ capture, name, url }) {
  const shot = await capture.segment(name);
  await shot.page.goto(url);
  await shot.page.getByRole("list", { name: "Tasks" }).waitFor();
  await _gateCount({
    shot,
    label: "starts with two open tasks",
    shouldBeTicked: false,
    expected: "2 open",
  });
  return shot;
}

/**
 * Ticks the venue task. `_recordBefore` and `_showCountIsRight` both use it,
 * so the two versions are compared after the same step.
 */
async function _tickVenueTask(shot) {
  await shot.hold(2);
  await shot.click(_getLocators(shot).venueCheckbox);
  await shot.hold(1.5);
}

/**
 * Points at the count in the same place for `_recordBefore` and
 * `_showCountIsRight`, so a viewer can compare the two versions.
 */
async function _showCount({ shot, label, tone }) {
  const { openCount } = _getLocators(shot);
  await shot.box(openCount, label, { tone, side: "left" });
  await shot.zoom(openCount, {
    at: { x: 1260, y: 120 },
    label: "Zoomed in",
    scale: 2.5,
    tone,
  });
  await shot.hold(4.5);
}

async function _recordBefore(capture) {
  const shot = await _openTeamTasks({
    capture,
    name: "before",
    url: BEFORE_URL,
  });
  const { clearButton } = _getLocators(shot);
  // The new side badges this button New, which is a claim about this version.
  await shot.gate("there is no Clear completed button", async () => {
    const numClearButtons = await clearButton.count();
    return {
      ok: numClearButtons === 0,
      detail: `Clear completed buttons: ${numClearButtons}`,
    };
  });
  shot.start();

  // Every caption is at the top, because the new version adds a footer.
  await shot.caption("Two tasks are open. I finish one and tick it off.", {
    step: "Before",
    position: "top",
  });
  await _tickVenueTask(shot);

  await _gateCountAfterTick({ shot, expected: "2 open" });
  await shot.caption(
    "**Broken:** one task is done, but it still says **2 open**.",
    { step: "Before", position: "top" },
  );
  await _showCount({ shot, label: "Should be 1 open", tone: "problem" });
  await shot.end();
}

async function _recordAfter(capture) {
  const shot = await _openTeamTasks({ capture, name: "after", url: AFTER_URL });
  shot.start();
  await _showCountIsRight(shot);
  await _showClearCompleted(shot);
  await shot.card({
    title: "The open count follows completed tasks",
    rows: [
      ["Fixed", "Ticking a task updates the open count. It used to stay put."],
      ["New", "Clear completed removes finished tasks in one click."],
      ["Not shown", "What unticking a task does to the count."],
    ],
  });
  await shot.hold(6);
  await shot.end();
}

async function _showCountIsRight(shot) {
  await shot.caption("Same tasks, same step, with the change.", {
    step: "Now works",
    position: "top",
  });
  await _tickVenueTask(shot);

  await _gateCountAfterTick({ shot, expected: "1 open" });
  await shot.caption("The header now counts it: **1 open**.", {
    step: "Now works",
    position: "top",
  });
  await _showCount({ shot, label: "Was stuck at 2 open", tone: "fine" });
  await shot.clear();
}

async function _showClearCompleted(shot) {
  const { clearButton, venueCheckbox } = _getLocators(shot);
  await shot.caption("**Clear completed** removes the finished tasks.", {
    step: "New",
    position: "top",
  });
  await shot.box(clearButton, "Not there before", { tone: "info" });
  await shot.hold(2.5);
  await shot.click(clearButton);
  await shot.gate("the finished task is gone", async () => {
    const numFinishedTasks = await venueCheckbox.count();
    return {
      ok: numFinishedTasks === 0,
      detail: `finished tasks left: ${numFinishedTasks}`,
    };
  });
  await shot.hold(3);
}
