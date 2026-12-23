// A bug video: a precise repro for a developer, with every visible symptom
// boxed and a gate on real state before the video claims the bug happened.
//
// From the root of a project that has Playwright installed:
//
//   node <skill-dir>/scripts/capture.mjs <skill-dir>/examples/bug-scene.mjs --out <dir>
//
// demo-app.html sits next to this file. In your own scene, set APP_URL to
// your app's URL instead.
const APP_URL = new URL("./demo-app.html?bug=1", import.meta.url).href;

/** Names the video and records it in bug mode. */
export const video = { name: "team-tasks-count-bug", mode: "bug" };

/** Records the repro: tick a task and show the count never updating. */
export default async function record(capture) {
  const shot = await capture.segment("repro");
  const { page } = shot;
  const openCount = page.getByRole("status", { name: "Open tasks" });
  const venueCheckbox = page.getByRole("checkbox", {
    name: "Done: Book the venue",
  });
  const checkCountIsStale = async () => {
    const checked = await venueCheckbox.isChecked();
    const text = await openCount.textContent();
    return {
      ok: checked && text === "2 open",
      detail: `checked=${checked}, header reads "${text}"`,
    };
  };
  await page.goto(APP_URL);
  await page.getByRole("list", { name: "Tasks" }).waitFor();
  await shot.gate("starts with two open tasks", async () => {
    const checked = await venueCheckbox.isChecked();
    const text = await openCount.textContent();
    return {
      ok: !checked && text === "2 open",
      detail: `checked=${checked}, header reads "${text}"`,
    };
  });
  shot.start();

  await shot.caption("Before: two open tasks, and the header says **2 open**.");
  await shot.box(openCount, "2 open: correct", { tone: "fine", side: "left" });
  await shot.hold(3.5);
  await shot.clear();

  await shot.caption("Mark **Book the venue** as done.", { step: "Step 1" });
  await shot.hold(1.5);
  await shot.click(venueCheckbox);
  const completedAt = shot.now();
  await shot.hold(1.5);
  await shot.gate("count is stale after task completed", checkCountIsStale);

  await shot.caption(
    "**Bug:** one task is done, but the header still says **2 open**.",
  );
  await shot.box(page.getByText("Book the venue"), "Done", { tone: "fine" });
  await shot.box(openCount, "Should be 1 open", { side: "left" });
  // Placed in the empty space right of the list, under the header it copies.
  await shot.zoom(openCount, {
    at: { x: 1260, y: 120 },
    label: "Zoomed in",
    scale: 2.5,
  });
  await shot.hold(5);
  await shot.clear();

  // The app saves nothing, so show that waiting does not fix the count.
  await shot.gate("count is still stale seconds later", checkCountIsStale);
  const staleSeconds = Math.floor(shot.now() - completedAt);
  await shot.caption(
    `**Not a delay:** after ${staleSeconds} seconds it still says **2 open**.`,
  );
  await shot.box(openCount, "Still not 1 open", { side: "left" });
  await shot.hold(4);
  await shot.clear();

  await shot.card({
    title: "The open count ignores completed tasks",
    rows: [
      ["Steps", "Open Team tasks with two open tasks. Tick one."],
      ["Expected", "The header says 1 open."],
      ["Actual", `After ${staleSeconds} seconds the header still says 2 open.`],
    ],
  });
  await shot.hold(6);
  await shot.end();
}
