import assert from "node:assert/strict";
import test from "node:test";
/** Qualify Apparent Conflict checked slot inventory and fixture outcomes. */
import { prop } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const preset = "qualify-apparent-conflict";

function _zeroDividerTheme(font: string): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font),
    inner: {
      patches: [{ other: { video: { semantic: { stroke: { default: 0 } } } } }],
    },
  });
}

test("qualify apparent conflict declares opening, mark, statement, connector, and qualifier slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map(prop("slotId")),
    [
      "openingLabel",
      "mark",
      "statements.0.claim",
      "statements.0.context",
      "statements.1.claim",
      "statements.1.context",
      "connectorLabel",
      "qualifier",
    ],
  );
});

test("qualify apparent conflict classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classicSource = fixtures.theme("arial");
    const classicReport = fixtures.report(preset, fixture.input, classicSource);
    assert.equal(
      classicReport.ok,
      true,
      `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
    );
    [0, 18, 36, 60, 90, 120, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classicSource, frame);
      });
    });

    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(report.ok, false, `${fixture.id}/${font}`);
      assert.ok(
        report.issues.some((issue) => {
          return issue.slotId === "mark" && issue.reason === "word-overflow";
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      if (fixture.id === "dense") {
        assert.ok(
          [
            "openingLabel",
            "statements.0.claim",
            "statements.0.context",
            "statements.1.claim",
            "statements.1.context",
            "connectorLabel",
            "qualifier",
          ].every((slotId) => {
            return report.issues.some((issue) => {
              return (
                issue.slotId === slotId &&
                issue.reason === "unsupported-sequence"
              );
            });
          }),
          JSON.stringify(report.issues),
        );
        return;
      }
      const noDivider = _zeroDividerTheme(font);
      const cleanReport = fixtures.report(preset, fixture.input, noDivider);
      assert.equal(
        cleanReport.ok,
        true,
        `${fixture.id}/${font}/zero-divider:${JSON.stringify(cleanReport.issues)}`,
      );
      assert.ok(
        fixtures
          .render(preset, fixture.input, noDivider, 150)
          .includes("<text"),
      );
    });
  });
});
