import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import {
  getInterfaceReport,
  getInterfaceSource,
  renderInterface,
} from "./interfaceSlots.fixtures";

function _createRoughBoxSource() {
  return getScopedVideoThemeSource({
    outer: getInterfaceSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                sketch: {
                  box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                },
              },
            },
          },
        },
      ],
    },
  });
}

test("fixed masks preserve positions and report the actual curated font boundary", () => {
  const input = {
    words: [{ word: "Make", accented: false }],
    showArrow: false,
  };
  const narrow = getInterfaceReport("word-reveal", input);
  assert.equal(narrow.ok, true);
  const slot = narrow.layouts["words.0.word"].slot;
  assert.ok(slot.policy === "single-line");
  assert.deepEqual(
    [slot.x, slot.y, slot.fontSize, slot.width, slot.availableBounds],
    [76, 263, 91, 232, { x: 74, y: 172, width: 232, height: 99 }],
  );
  const wide = getInterfaceReport(
    "word-reveal",
    input,
    getInterfaceSource("inter"),
  );
  assert.equal(wide.ok, false);
  assert.ok(
    wide.issues.some((issue) => {
      return (
        issue.slotId === "words.0.word" &&
        issue.availableWidth === 232 &&
        issue.requiredWidth === 241.8125
      );
    }),
  );
  assert.throws(() => {
    return renderInterface("word-reveal", input, getInterfaceSource("inter"));
  }, /words.0.word/);
});

test("short authored words pass every curated style without fitting or repositioning", () => {
  const input = {
    words: [
      { word: "A", accented: false },
      { word: "B", accented: true },
      { word: "C", accented: false },
    ],
    showArrow: false,
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getInterfaceSource(font);
    const report = getInterfaceReport("word-reveal", input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.deepEqual(
      [0, 1, 2].map((index) => {
        const slot = report.layouts[`words.${index}.word`].slot;
        return [slot.x, slot.y, slot.fontSize, slot.width];
      }),
      [
        [76, 263, 91, 232],
        [329, 263, 91, 236],
        [72, 417, 137, 414],
      ],
    );
    assert.match(
      renderInterface("word-reveal", input, source),
      /data-text-slot="words.2.word"/,
    );
  }
});

for (const preset of ["dot-matrix", "stagger-cards", "status-cycle"] as const) {
  test(`${preset} generic rough-box clearance stays explicitly unsupported`, () => {
    const report = getInterfaceReport(
      preset,
      stockContracts[preset].defaultInput,
      _createRoughBoxSource(),
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
  });
}

test("repeated identical cards keep distinct stable field identities", () => {
  const card = stockContracts["stagger-cards"].defaultInput.cards[0];
  const input = {
    ...stockContracts["stagger-cards"].defaultInput,
    cards: [card, card],
  };
  const report = getInterfaceReport("stagger-cards", input);
  assert.equal(report.ok, true);
  assert.deepEqual(report.layouts["cards.0.label"].slot.fieldPath, [
    "cards",
    0,
    "label",
  ]);
  assert.deepEqual(report.layouts["cards.1.label"].slot.fieldPath, [
    "cards",
    1,
    "label",
  ]);
  assert.equal(report.layouts["cards.0.label"].slot.x, 86);
  assert.equal(report.layouts["cards.1.label"].slot.x, 370);
  const markup = renderInterface("stagger-cards", input);
  assert.match(markup, /data-text-slot="cards.0.label"/);
  assert.match(markup, /data-text-slot="cards.1.label"/);
});

test("status timeline labels cannot paint through their authored connectors", () => {
  const input = stockContracts["status-cycle"].defaultInput;
  const report = getInterfaceReport(
    "status-cycle",
    input,
    getInterfaceSource("jetbrainsMono"),
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "states.1.timeline" &&
        issue.requiredWidth! >= 96 &&
        issue.availableWidth < 84
      );
    }),
  );
  assert.equal(
    getInterfaceReport("status-cycle", input, getInterfaceSource("arial")).ok,
    true,
  );
});
