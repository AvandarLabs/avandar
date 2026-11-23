import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures as fixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "tradeoff-pivot";
test("tradeoff inventory includes priority, both leaves and every point before reveal", () => {
  const slots = fixtures.slots(preset, stockContracts[preset].defaultInput);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "approach",
      "priorityStatement",
      "sideLabels.gain",
      "gains.0.label",
      "gains.1.label",
      "sideLabels.concession",
      "concessions.0.label",
    ],
  );
  assert.deepEqual(
    slots.map((slot) => {
      return [slot.x, slot.y, slot.fontSize];
    }),
    [
      [480, 60, 24],
      [480, 548, 18],
      [258, 206, 18],
      [100, 278, 18],
      [100, 350, 18],
      [702, 206, 18],
      [544, 278, 18],
    ],
  );
});

test("every tradeoff fixture preserves Classic admission and explicit curated coverage", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(report.ok, fixture.id !== "dense", `${fixture.id}/${font}`);
      if (!report.ok) {
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source);
        }, /tradeoff-pivot.*approach/);
        continue;
      }
      for (const frame of [0, 50, 85, 150]) {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          Object.keys(report.layouts).length,
        );
        Object.values(report.layouts).forEach((layout) => {
          return assertGeospatialSlotPaint(layout, markup);
        });
      }
    }
  }
});
test("tradeoff priority has a real-font height boundary at its authored baseline", () => {
  const input = {
    ...stockContracts[preset].fixtures[1].input,
    priorityStatement: "W".repeat(58),
  };
  const narrow = fixtures.report(
    preset,
    input,
    getChartSource("jetbrainsMono", 3),
  );
  const wide = fixtures.report(
    preset,
    input,
    getChartSource("figtreeStudio", 3),
  );
  assert.equal(narrow.ok, true);
  assert.equal(wide.ok, false);
  assert.deepEqual(
    wide.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["priorityStatement", "height-overflow"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, input, getChartSource("figtreeStudio", 3));
  }, /tradeoff-pivot.*priorityStatement/);
});
test("tradeoff rejects malformed source before slot lookup", () => {
  const input = stockContracts[preset].defaultInput;
  for (const invalid of [
    null,
    {},
    { ...input, approach: "A".repeat(41) },
    { ...input, gains: [] },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  }
});

test("tradeoff-pivot checked paint selects all twelve real instances through its data role", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    approach: "a\tCafe\u0301 01 ␍",
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = fixtures.source(font, weight);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = fixtures.render(preset, input, source);
      Object.values(report.layouts).forEach((layout) => {
        return assertGeospatialSlotPaint(layout, markup);
      });
      const heading = report.layouts.approach;
      assert.ok(heading.profile === "generic");
      assert.equal(heading.style.font.fontId, font);
      assert.equal(heading.style.font.weight, Number(weight));
      assert.equal(heading.layout.lines[0].text, "A CAFÉ 01 ␍");
      const glyphs = heading.layout.lines.flatMap((line) => {
        return line.run.graphemes;
      });
      const accent = glyphs.find((glyph) => {
        return glyph.text === "É";
      });
      const control = glyphs.find((glyph) => {
        return glyph.text === "␍";
      });
      assert.deepEqual([accent?.start, accent?.end], [5, 7]);
      assert.equal(control?.source.fontId, "controlSymbols");
      assert.equal(control?.source.weight, 400);
      assert.equal(heading.style.figures, "tabular");
    }
  }
});
test("tradeoff-pivot retains large Classic tracking edits while generic reports actual geometry", () => {
  const input = stockContracts[preset].defaultInput;
  assert.equal(
    fixtures.report(preset, input, fixtures.source("arial", "700", 5)).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fixtures.source("arial", "700", 5));
  });
  assert.throws(() => {
    return fixtures.render(preset, input, fixtures.source("inter", "700", 5));
  }, new RegExp(preset));
  const generic = fixtures.report(
    preset,
    input,
    fixtures.source("inter", "700", 5),
  );
  assert.equal(generic.ok, false);
  assert.ok(
    generic.issues.some((issue) => {
      return ["line-overflow", "height-overflow", "word-overflow"].includes(
        issue.reason,
      );
    }),
  );
});

test("tradeoff custom travel rejects uncertified poses at their actual source token", () => {
  const source = fixtures.motionSource({
    easingProfile: "authored",
    travel: { easing: [0.3, 2, 0.6, 2] },
  });
  const report = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.every((issue) => {
      return (
        issue.reason === "unsupported-geometry" &&
        issue.field === "motion.travel.easing"
      );
    }),
  );
  assert.deepEqual(report.issues[0].relatedSlots, [
    {
      item: preset,
      slotId: "gains.panel",
      fieldPath: ["gains"],
      tokenPath: "sketch.box",
    },
    {
      item: preset,
      slotId: "concessions.panel",
      fieldPath: ["concessions"],
      tokenPath: "sketch.box",
    },
  ]);
});
