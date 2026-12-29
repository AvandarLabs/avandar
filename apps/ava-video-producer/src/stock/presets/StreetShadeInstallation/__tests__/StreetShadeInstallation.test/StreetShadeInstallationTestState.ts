import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StreetShadeInstallation } from "../../StreetShadeInstallation";
import { streetShadeInstallationContract } from "../../StreetShadeInstallation.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../StreetShadeInstallation.fixtures";
import { inputSchema, type Input } from "../../StreetShadeInstallation.schema";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";

/** Inputs consumed by the corresponding rendered assertions. */
export type AssertConcentratedInstallationsTileTheirLeftOptions = {
  left: number;
  right: number;
  width: number;
  footprint: RegExpMatchArray[number];
  /** The top of the bar the footprint lies on. */
  groundY: number;
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert concentrated installations tile their zone. */
export type AssertConcentratedInstallationsTileTheirZoneOptions = {
  zone: Readonly<Input["zones"][number]>;
  index: number;
  markup: ReturnType<typeof _render>;
  input: Readonly<Input>;
};

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>) {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(StreetShadeInstallation, {
        frame,
        input,
        accent: "#78d4bc",
        id: "test",
      }),
    ),
  );
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>) {
  const { copy, decision, zones, installations } = input;
  const isAfter = (cue: number) => {
    return frame >= cue;
  };
  return [
    copy.map,
    input.referenceCondition,
    decision.actorLabel,
    decision.actionLabel,
    copy.existing,
    ...zones.map(prop("label")),
    ...(isAfter(30)
      ? [copy.added, copy[decision.stage], ...installations.map(prop("label"))]
      : []),
    ...(isAfter(95) ? [copy.shaded, copy.unshaded] : []),
    ...(isAfter(105) && input.showAreaBalance
      ? [
          `Total across ${zones.length} ${zones.length === 1 ? "site" : "sites"}`,
        ]
      : []),
    copy.disclaimer,
  ];
}

const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: streetShadeInstallationContract,
  render: _render,
  excludedTextFields: [
    "id",
    "initialHostId",
    "finalHostId",
    "zoneId",
    "kind",
    "route",
    "stage",
    "assemblyShape",
    "overflowSide",
    "emptyHostState",
  ],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
} satisfies PresetAssertions<Input>;
/** Shared authored fixtures and renderers for this preset's assertions. */
export const StreetShadeInstallationTestState = {
  /** Render used by the street shade installation test assertions. */
  render: _render,
  /** Options used by the street shade installation test assertions. */
  options,
};
