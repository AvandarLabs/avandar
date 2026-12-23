import assert from "node:assert/strict";
import { describe, it } from "node:test";
import record from "../../examples/bug-scene.mjs";

/**
 * Records the bug example against a fake app on a fake clock. The header
 * shows the right count `staleSeconds` after the task is ticked. Returns the
 * captions shown and the error, if any.
 */
async function _recordAgainstFakeApp({ staleSeconds }) {
  let seconds = 0;
  let tickedAt = null;
  const captions = [];
  const locator = {
    waitFor: async () => {},
    isChecked: async () => tickedAt !== null,
    textContent: async () => {
      const isFresh = tickedAt !== null && seconds - tickedAt >= staleSeconds;
      return isFresh ? "1 open" : "2 open";
    },
  };
  const doNothing = async () => {};
  const shot = {
    page: {
      goto: doNothing,
      getByRole: () => locator,
      getByText: () => locator,
    },
    now: () => seconds,
    start: () => {},
    hold: async (length) => {
      seconds += length;
    },
    click: async () => {
      tickedAt = seconds;
    },
    gate: async (label, check) => {
      const { ok, detail } = await check();
      assert.ok(ok, `${label}: ${detail}`);
    },
    caption: async (text) => {
      captions.push(text);
    },
    box: doNothing,
    zoom: doNothing,
    clear: doNothing,
    card: doNothing,
    end: doNothing,
  };
  const error = await record({ segment: async () => shot }).then(
    () => null,
    (thrown) => thrown,
  );
  return { captions, error };
}

describe("the bug example", () => {
  it("says how long the count stayed wrong", async () => {
    const { captions, error } = await _recordAgainstFakeApp({
      staleSeconds: Infinity,
    });
    assert.equal(error, null);
    assert.match(captions.at(-1), /6 seconds/);
  });

  it("fails when the count is right from the start", async () => {
    const { error } = await _recordAgainstFakeApp({ staleSeconds: 0 });
    assert.match(error?.message ?? "", /1 open/);
  });

  it("fails when the count corrects itself a few seconds later", async () => {
    const { error } = await _recordAgainstFakeApp({ staleSeconds: 4 });
    assert.match(error?.message ?? "", /1 open/);
  });
});
