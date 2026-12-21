// A showcase video: a quick, good-looking tour of one feature.
//
// From the root of a project that has Playwright installed:
//
//   node <skill-dir>/scripts/capture.mjs <skill-dir>/examples/showcase-scene.mjs --out <dir>
//
// demo-app.html sits next to this file. In your own scene, set APP_URL to
// your app's URL instead.
const APP_URL = new URL("./demo-app.html", import.meta.url).href;

/** Names the video and records it in showcase mode. */
export const video = { name: "team-tasks-showcase", mode: "showcase" };

/** Records the feature tour: add a task, tick it off, clear it. */
export default async function record(capture) {
  const shot = await capture.segment("tour");
  const { page } = shot;
  await page.goto(APP_URL);
  await page.getByRole("list", { name: "Tasks" }).waitFor();
  shot.start();

  await shot.caption(
    "Team tasks keeps the whole team's to-do list in one place.",
  );
  await shot.hold(3.5);

  await _showAddTask(shot);
  await _showTickTask(shot);
  await _showClearCompleted(shot);

  await shot.card({
    title: "Team tasks",
    points: [
      "Add a task in one step",
      "Tick it off when it is done",
      "Clear the finished ones in one click",
    ],
  });
  await shot.hold(4);
  await shot.end();
}

async function _showAddTask(shot) {
  const { page } = shot;
  await shot.caption("Add a task by typing it and pressing **Add task**.", {
    step: "1",
  });
  await shot.hold(1);
  await shot.type(
    page.getByRole("textbox", { name: "New task" }),
    "Order the catering",
  );
  await shot.click(page.getByRole("button", { name: "Add task" }));
  await shot.box(page.getByText("Order the catering"), "New task", {
    tone: "fine",
  });
  await shot.hold(2.5);
  await shot.clear();
}

async function _showTickTask(shot) {
  const { page } = shot;
  await shot.caption(
    "Tick a task when it is done. The count at the top keeps up.",
    { step: "2" },
  );
  await shot.hold(1);
  await shot.click(
    page.getByRole("checkbox", { name: "Done: Book the venue" }),
  );
  await shot.box(page.getByRole("status", { name: "Open tasks" }), "2 open", {
    side: "left",
  });
  await shot.hold(2.5);
  await shot.clear();
}

async function _showClearCompleted(shot) {
  // This button sits under where the caption would be: the caption moves
  // to the top on its own before the cursor gets there.
  await shot.caption("**Clear completed** tidies the list in one click.", {
    step: "3",
  });
  await shot.hold(1);
  await shot.click(shot.page.getByRole("button", { name: "Clear completed" }));
  await shot.hold(2.5);
}
