import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";

(
  ["dot-matrix", "stagger-cards", "word-reveal", "status-cycle"] as const
).forEach((preset) => {
  test(`${preset} registers complete checked typography`, () => {
    assert.ok(stockContracts[preset].textLayout);
  });
});

import {
  INTERFACE_PRESETS,
  getInterfaceSource,
  getInterfaceReport,
  getInterfaceExpectedIds,
  renderInterface,
} from "./interfaceSlots.fixtures";

type InterfacePreset = (typeof INTERFACE_PRESETS)[number];
type InterfaceReport = ReturnType<typeof getInterfaceReport>;
type InterfaceFixture =
  (typeof stockContracts)[InterfacePreset]["fixtures"][number];

function _assertPaintedIdentities(
  preset: InterfacePreset,
  fixture: InterfaceFixture,
  report: InterfaceReport,
  markup: string,
) {
  const ids = [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
    return match[1];
  });
  assert.equal([...markup.matchAll(/<text\b/g)].length, ids.length);
  const expected = Object.keys(report.layouts).filter((id) => {
    return (
      preset !== "dot-matrix" ||
      !id.startsWith("groups.") ||
      stockContracts["dot-matrix"].inputSchema.parse(fixture.input).showLegend
    );
  });
  assert.deepEqual(ids.sort(), expected.sort());
}

function _assertFixtureOutcome(
  preset: InterfacePreset,
  font: string,
  fixture: InterfaceFixture,
) {
  const source = getInterfaceSource(font);
  const report = getInterfaceReport(preset, fixture.input, source);
  if (
    preset === "word-reveal" &&
    font !== "arial" &&
    font !== "figtreeStudio"
  ) {
    assert.equal(report.ok, false);
    assert.ok(report.issues.some(propEq("slotId", "words.1.word")));
    return;
  }
  if (
    preset === "status-cycle" &&
    ["inter", "jetbrainsMono"].includes(font) &&
    fixture.id !== "changed"
  ) {
    assert.equal(report.ok, false);
    assert.ok(report.issues.some(propEq("slotId", "states.1.timeline")));
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${font}/${fixture.id}: ${JSON.stringify(report.issues)}`,
  );
  assert.deepEqual(
    Object.keys(report.layouts),
    getInterfaceExpectedIds(preset, fixture.input, font),
  );
  const markup = renderInterface(preset, fixture.input, source);
  if (font !== "arial") {
    _assertPaintedIdentities(preset, fixture, report, markup);
  }
}

INTERFACE_PRESETS.forEach((preset) => {
  test(`${preset} fixtures share pure report and every painted identity`, () => {
    const fixtures: readonly InterfaceFixture[] =
      stockContracts[preset].fixtures;
    ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      fixtures.forEach((fixture) => {
        _assertFixtureOutcome(preset, font, fixture);
      });
    });
  });
});
