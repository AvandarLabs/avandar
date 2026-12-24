import assert from "node:assert/strict";
import { describe, it } from "node:test";
import record from "../../examples/pr-scene.mjs";

async function _doNothing() {}

/**
 * Creates a segment whose page is a fake app. The header reads `startCount`
 * until a tick updates it, which happens when `isCountFixed`. The Clear
 * completed button is there when `hasClearButton`. Adds the scene's clicks and
 * caption badges to `log`.
 */
function _createFakeShot({
  name,
  startCount = "2 open",
  isCountFixed,
  hasClearButton,
  log,
}) {
  let isTicked = false;
  let isCleared = false;
  const locators = {
    checkbox: {
      isChecked: async () => isTicked,
      count: async () => (isCleared ? 0 : 1),
    },
    status: {
      textContent: async () => {
        return isTicked && isCountFixed ? "1 open" : startCount;
      },
    },
    button: { count: async () => (hasClearButton ? 1 : 0) },
    list: { waitFor: _doNothing },
  };
  return {
    page: {
      goto: _doNothing,
      getByRole: (role, { name: accessibleName }) => {
        return { ...locators[role], role, accessibleName };
      },
      getByText: () => ({}),
    },
    start: () => {},
    hold: _doNothing,
    click: async ({ role, accessibleName }) => {
      isTicked ||= role === "checkbox";
      isCleared ||= role === "button";
      log.push({ name, clicked: accessibleName });
    },
    gate: async (label, check) => {
      const { ok, detail } = await check();
      assert.ok(ok, `${name}, ${label}: ${detail}`);
    },
    caption: async (_text, { step } = {}) => {
      log.push({ name, step });
    },
    box: _doNothing,
    zoom: _doNothing,
    clear: _doNothing,
    card: _doNothing,
    end: _doNothing,
  };
}

/**
 * Records the pr example against two fake versions of the app. Returns what
 * the scene did in each, and the error, if any.
 */
async function _recordAgainstFakeApps({ before = {}, after = {} } = {}) {
  const log = [];
  const versions = {
    before: { isCountFixed: false, hasClearButton: false, ...before },
    after: { isCountFixed: true, hasClearButton: true, ...after },
  };
  const capture = {
    segment: async (name) => _createFakeShot({ name, log, ...versions[name] }),
  };
  const error = await record(capture).then(
    () => null,
    (thrown) => thrown,
  );
  return { log, error };
}

describe("the pr example", () => {
  it("shows the old version first, then the same click on the new one", async () => {
    const { log, error } = await _recordAgainstFakeApps();
    assert.equal(error, null);
    const clicks = log.filter((entry) => entry.clicked);
    assert.deepEqual(clicks, [
      { name: "before", clicked: "Done: Book the venue" },
      { name: "after", clicked: "Done: Book the venue" },
      { name: "after", clicked: "Clear completed" },
    ]);
  });

  it("badges every caption with the side of the change it is on", async () => {
    const { log } = await _recordAgainstFakeApps();
    const steps = log.filter((entry) => !entry.clicked);
    assert.deepEqual(
      [...new Set(steps.map(({ name, step }) => `${name}: ${step}`))],
      ["before: Before", "after: Now works", "after: New"],
    );
  });

  it("fails when the old version was not broken", async () => {
    const { error } = await _recordAgainstFakeApps({
      before: { isCountFixed: true },
    });
    assert.match(error?.message ?? "", /^before.*1 open/);
  });

  it("fails when the old version already had what is badged New", async () => {
    const { error } = await _recordAgainstFakeApps({
      before: { hasClearButton: true },
    });
    assert.match(error?.message ?? "", /^before.*Clear completed/);
  });

  it("fails when the new version said 1 open before the tick", async () => {
    const { error } = await _recordAgainstFakeApps({
      after: { startCount: "1 open" },
    });
    assert.match(error?.message ?? "", /^after.*ticked=false.*1 open/);
  });

  it("fails when the new version is still broken", async () => {
    const { error } = await _recordAgainstFakeApps({
      after: { isCountFixed: false },
    });
    assert.match(error?.message ?? "", /^after.*2 open/);
  });
});
