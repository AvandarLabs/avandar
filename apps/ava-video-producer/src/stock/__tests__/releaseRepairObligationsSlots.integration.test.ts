import assert from "node:assert/strict";
import test from "node:test";
/** Release Repair Obligations checked text slot inventory and fixtures. */
import { prop } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";

const preset = "release-repair-obligations";

test("release repair obligations declares captions, artifact rows, raw ordinals, and register slots across branches", () => {
  const [defaultFixture, minimumFixture, denseFixture, changedFixture] =
    stockContracts[preset].fixtures;
  assert.deepEqual(
    fixtures.slots(preset, defaultFixture.input).map(prop("slotId")),
    [
      "recipientLabel",
      "labels.resolved",
      "labels.open",
      "labels.ready",
      "labels.register",
      "labels.example",
      "artifact.label",
      "labels.limitations",
      "artifact.issues.0.ordinal",
      "artifact.issues.0.label",
      "artifact.issues.1.ordinal",
      "artifact.issues.1.label",
      "register.1.ordinal",
      "register.1.label",
      "register.1.owner",
      "register.1.dueLabel",
    ],
  );
  assert.deepEqual(
    fixtures.slots(preset, minimumFixture.input).map(prop("slotId")),
    [
      "recipientLabel",
      "labels.resolved",
      "labels.open",
      "labels.ready",
      "labels.register",
      "labels.example",
      "artifact.label",
      "labels.limitations",
    ],
  );
  assert.deepEqual(
    fixtures.slots(preset, changedFixture.input).map(prop("slotId")),
    [
      "recipientLabel",
      "labels.resolved",
      "labels.open",
      "labels.held",
      "labels.register",
      "labels.example",
      "artifact.label",
      "labels.limitations",
      "artifact.issues.0.ordinal",
      "artifact.issues.0.label",
      "artifact.issues.1.ordinal",
      "artifact.issues.1.label",
      "register.1.ordinal",
      "register.1.label",
      "register.1.owner",
      "register.1.dueLabel",
    ],
  );
  assert.equal(fixtures.slots(preset, denseFixture.input).length, 32);
});

type ReleaseFixture =
  (typeof stockContracts)[typeof preset]["fixtures"][number];

function _assertClassicFixturePaint(fixture: ReleaseFixture) {
  const classicSource = getChartSource("arial");
  const classicReport = fixtures.report(preset, fixture.input, classicSource);
  assert.equal(
    classicReport.ok,
    true,
    `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
  );
  [0, 24, 72, 110, 150, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, fixture.input, classicSource, frame);
    });
  });
}

function _assertCuratedFontPaint(fixture: ReleaseFixture, font: string) {
  const isTightNotch = fixture.id === "changed";
  const source = getChartSource(font);
  const report = fixtures.report(preset, fixture.input, source);
  if (isTightNotch) {
    assert.equal(report.ok, false, `${fixture.id}/${font}`);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "artifact.issues.1.ordinal" &&
          issue.reason === "word-overflow"
        );
      }),
      `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, fixture.input, source, 150);
    }, /artifact\.issues\.(0|1)\.ordinal/);
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
  );
  const expectedFullCount = Object.keys(report.layouts).length;
  const markup = fixtures.render(preset, fixture.input, source, 150);
  assert.equal(
    (markup.match(/<text\b/g) ?? []).length,
    expectedFullCount,
    `${fixture.id}/${font}/frame-150`,
  );
}

test("release repair obligations classifies all shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    _assertClassicFixturePaint(fixture);
    curatedFonts.forEach((font) => {
      _assertCuratedFontPaint(fixture, font);
    });
  });

  const changedFixture = stockContracts[preset].fixtures[3];
  (["figtreeStudio", "inter"] as const).forEach((font) => {
    const thinStroke = getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          { other: { video: { semantic: { stroke: { default: 1 } } } } },
        ],
      },
    });
    const report = fixtures.report(preset, changedFixture.input, thinStroke);
    assert.equal(
      report.ok,
      true,
      `${font}/thin:${JSON.stringify(report.issues)}`,
    );
    assert.doesNotThrow(() => {
      return fixtures.render(preset, changedFixture.input, thinStroke, 150);
    });
  });
});
