import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures as fixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "retry-backoff";
test("retry inventory retains repeated outcomes and only enabled nonfinal waits", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "operationLabel",
      "attempts.0.wait",
      "attempts.0.delayAfter",
      "attempts.0.delayUnit",
      "attempts.0.label",
      "attempts.0.outcome",
      "attempts.1.wait",
      "attempts.1.delayAfter",
      "attempts.1.delayUnit",
      "attempts.1.label",
      "attempts.1.outcome",
      "attempts.2.label",
      "attempts.2.outcome",
    ],
  );
  const hidden = fixtures.slots(preset, {
    ...input,
    showDelayValues: false,
    showAttemptLabels: false,
  });
  assert.deepEqual(
    hidden.map((slot) => {
      return slot.slotId;
    }),
    [
      "operationLabel",
      "attempts.0.wait",
      "attempts.0.outcome",
      "attempts.1.wait",
      "attempts.1.outcome",
      "attempts.2.outcome",
    ],
  );
  assert.deepEqual(
    slots
      .filter((slot) => {
        return slot.slotId.endsWith(".outcome");
      })
      .map((slot) => {
        return slot.fieldPath;
      }),
    [
      ["outcomeLabels", "retry"],
      ["outcomeLabels", "retry"],
      ["outcomeLabels", "complete"],
    ],
  );
});

test("retry fixtures paint the exact checked lines in every curated face and pose", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      for (const frame of [0, 25, 62, 85, 114, 150]) {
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
test("retry outcomes have a real-font height boundary without changing authored size", () => {
  const original = stockContracts[preset].defaultInput;
  const input = {
    ...original,
    outcomeLabels: { ...original.outcomeLabels, retry: "W".repeat(18) },
  };
  assert.equal(
    fixtures.report(preset, input, getChartSource("jetbrainsMono", 4)).ok,
    true,
  );
  const report = fixtures.report(
    preset,
    input,
    getChartSource("figtreeStudio", 4),
  );
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["attempts.0.outcome", "word-overflow"],
      ["attempts.0.outcome", "height-overflow"],
      ["attempts.1.outcome", "word-overflow"],
      ["attempts.1.outcome", "height-overflow"],
    ],
  );
  assert.throws(() => {
    return fixtures.render(preset, input, getChartSource("figtreeStudio", 4));
  }, /retry-backoff.*attempts\.0\.outcome/);
});
test("retry reports unsupported glyphs on the source field before painting", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    operationLabel: "界",
  };
  const report = fixtures.report(preset, input);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.fieldPath, issue.reason];
    }),
    [["operationLabel", ["operationLabel"], "unsupported-sequence"]],
  );
  assert.throws(() => {
    return fixtures.render(preset, input);
  }, /retry-backoff.*operationLabel/);
});
test("retry rejects incomplete and invalid wait ordering before slot production", () => {
  const original = stockContracts[preset].defaultInput;
  for (const input of [
    {},
    { ...original, operationLabel: "Q".repeat(25) },
    {
      ...original,
      attempts: original.attempts.map((attempt) => {
        return {
          ...attempt,
          delayAfter: 0,
        };
      }),
    },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, input);
    });
  }
});

test("retry-backoff checked paint selects all twelve real instances through its data role", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    operationLabel: "a\tCafe\u0301 01 ␍",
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
      const heading = report.layouts.operationLabel;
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
test("retry-backoff retains large Classic tracking edits while generic reports actual geometry", () => {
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

test("retry corner certificates respect independently clamped elliptical radii", () => {
  const original = stockContracts[preset].defaultInput;
  const input = {
    ...original,
    showAttemptLabels: false,
    outcomeLabels: { ...original.outcomeLabels, retry: "g", complete: "g" },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                corner: { label: 9999 },
                text: { graphic: { data: { stroke: 1 } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["attempts.0.outcome", "word-overflow"],
      ["attempts.1.outcome", "word-overflow"],
      ["attempts.2.outcome", "word-overflow"],
    ],
  );
});

test("retry rounded corner inset stays clamped to radiusY when vertical ink also overflows", () => {
  const original = stockContracts[preset].defaultInput;
  const input = {
    ...original,
    showAttemptLabels: false,
    outcomeLabels: {
      ...original.outcomeLabels,
      retry: "WWWWWWWWWWWWWW",
      complete: "OK",
    },
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio", 4),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                corner: { label: 30 },
                text: { graphic: { data: { letterSpacing: 0.25 } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = fixtures.report(preset, input, source);
  const reasons = report.issues
    .filter((issue) => {
      return issue.slotId === "attempts.0.outcome";
    })
    .map((issue) => {
      return issue.reason;
    });
  assert.ok(reasons.includes("height-overflow"), JSON.stringify(reasons));
  assert.ok(reasons.includes("word-overflow"), JSON.stringify(reasons));
});
