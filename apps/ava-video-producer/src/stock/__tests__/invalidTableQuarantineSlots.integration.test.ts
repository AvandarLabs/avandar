import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getQuarantineStateFromFrame } from "../presets/InvalidTableQuarantine/getQuarantineStateFromFrame";
import { InvalidTableQuarantine } from "../presets/InvalidTableQuarantine/InvalidTableQuarantine";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "invalid-table-quarantine";
test("quarantine declares conditional row sources and both readable placements before reveal", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "labels.readable.side",
      "labels.blocked",
      "labels.readable.heading",
      "labels.invalid",
      "labels.reload",
      "originalRows.0",
      "originalRows.1",
      "originalRows.2",
      "attempt.replacement",
      "reload.rows.0.committed",
      "reload.rows.1.committed",
      "reload.rows.2.committed",
      "reload.rows.0.incoming",
      "reload.rows.1.incoming",
      "reload.rows.2.incoming",
    ],
  );
  const minimum = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "minimum";
  })!.input;
  assert.equal(fixtures.slots(preset, minimum).length, 6);
});
test("quarantine shipped Classic inputs and explicit unsupported CJK outcomes retain their source identities", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
      fixture.id,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const report = fixtures.report(
        preset,
        fixture.input,
        getChartSource(font),
      );
      assert.equal(
        report.ok,
        fixture.id !== "dense",
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      if (fixture.id === "dense") {
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
        );
      }
    }
  }
});

test("quarantine checked paint follows original, attempted, incoming and committed source identities", () => {
  const input = stockContracts[preset].defaultInput;
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true);
    for (const frame of [0, 20, 62, 96, 100, 111, 112, 125, 150]) {
      const state = getQuarantineStateFromFrame({ input, frame, motion });
      const ids = [
        state.readable ? "labels.readable.side" : "labels.blocked",
        state.readable ? "labels.readable.heading" : "labels.invalid",
        ...(frame >= 96 ? ["labels.reload"] : []),
        ...input.originalRows.map((_, index) => {
          return state.isReplaced
            ? `reload.rows.${index}.committed`
            : frame >= 46 && index === 1
              ? "attempt.replacement"
              : `originalRows.${index}`;
        }),
        ...(state.incoming
          ? input.reload.rows.map((_, index) => {
              return `reload.rows.${index}.incoming`;
            })
          : []),
      ];
      const markup = fixtures.render(preset, input, source, frame);
      assert.equal((markup.match(/<text\b/g) ?? []).length, ids.length);
      for (const id of ids) {
        const layout = report.layouts[id];
        assert.ok(layout, id);
        assertGeospatialSlotPaint(
          layout,
          markup,
          id.endsWith(".incoming")
            ? { x: layout.slot.x + 60 * (1 - state.arrival), y: layout.slot.y }
            : undefined,
        );
      }
    }
  }
});
test("quarantine literal markers retain source ranges, casing and actual font weights", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    originalRows: ["a\tCafe\u0301\r\n", "B", "C"],
    attempt: { ...base.attempt, replacement: "" },
    reload: { performed: true, rows: ["\r\n", " \t", "aCafe\u0301"] },
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = GeneralFitTextFixtures.source(font, weight, 0.05);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const original = report.layouts["originalRows.0"];
      assert.ok(original.profile === "generic");
      assert.equal(original.style.font.fontId, font);
      assert.equal(original.style.font.weight, Number(weight));
      const run = original.layout.lines[0].run;
      assert.equal(run.originalText, input.originalRows[0]);
      assert.equal(original.layout.lines[0].text, "a⇥Café␍↵");
      assert.deepEqual(
        run.graphemes.find((glyph) => {
          return glyph.text === "é";
        }) && [
          run.graphemes.find((glyph) => {
            return glyph.text === "é";
          })!.start,
          run.graphemes.find((glyph) => {
            return glyph.text === "é";
          })!.end,
        ],
        [5, 7],
      );
      assert.deepEqual(
        run.graphemes
          .filter((glyph) => {
            return ["␍", "↵"].includes(glyph.text);
          })
          .map((glyph) => {
            return [glyph.start, glyph.end];
          }),
        [
          [7, 9],
          [7, 9],
        ],
      );
      const markup = fixtures.render(preset, input, source, 0);
      assertGeospatialSlotPaint(original, markup);
      assert.ok(markup.includes("data-literal-underline"));
    }
  }
});
test("quarantine strict structures, missing glyphs and disabled sources remain explicit", () => {
  const input = stockContracts[preset].defaultInput;
  for (const invalid of [
    {},
    { ...input, attempt: { ...input.attempt, rowIndex: 3 } },
    { ...input, reload: { performed: false, rows: ["A", "B"] } },
    { ...input, originalRows: ["W".repeat(19), "A"] },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  }
  const changed = {
    ...input,
    showAttempt: false,
    attempt: { ...input.attempt, replacement: "界" },
    reload: { performed: false, rows: [] },
  };
  assert.equal(fixtures.report(preset, changed).ok, true);
  const report = fixtures.report(preset, {
    ...input,
    attempt: { ...input.attempt, replacement: "界" },
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "attempt.replacement" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
test("quarantine preserves historical large raw Classic roles while generic enforces row boxes", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    labels: { readable: "A", blocked: "A", invalid: "A", reload: "A" },
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 500, weight: "700", letterSpacing: 3 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, source("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, source("arial"));
  });
  assert.equal(fixtures.report(preset, input, source("inter")).ok, false);
});

test("quarantine incoming rows reserve the actual stationary label across their full local translation", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    originalRows: ["A", "B"],
    showAttempt: false,
    labels: { readable: "A", blocked: "A", invalid: "A", reload: "A" },
    reload: { performed: true, rows: ["W".repeat(17), "B"] },
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { size: 30.5 } } } },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const report = fixtures.report(preset, input, source("figtreeStudio"));
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["reload.rows.0.incoming", "word-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(InvalidTableQuarantine, {
          id: "quarantine-boundary",
          input,
          frame: 100,
          accent: "red",
        }),
      }),
    );
  }, /reload.rows.0.incoming/);
});
