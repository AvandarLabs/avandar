import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PopulationNormalizedMap } from "../../PopulationNormalizedMap";
import { defaultInput } from "../../PopulationNormalizedMap.fixtures";
import { type Input } from "../../PopulationNormalizedMap.schema";

/**
 * Rendered markup with each marked sketch-aware shape read as one element.
 * `SketchedShape` draws its plain shape inside a group that carries the
 * shape's markers (`data-*`, `aria-label`, `transform`), so the group's
 * attributes move onto the shape these assertions read.
 */
function _joinMarkedShapes(markup: string): string {
  return markup.replace(
    /<g((?:\s+(?:data-[\w-]+|aria-label|transform)="[^"]*")+)><(path|line|circle|rect|ellipse)\b([^>]*)><\/\2><\/g>/g,
    "<$2$1$3></$2>",
  );
}

function _render({
  frame,
  input = defaultInput,
}: Readonly<{ frame: number; input?: Input }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(
        "svg",
        {},
        createElement(PopulationNormalizedMap, {
          frame,
          input,
          accent: "#46dbc9",
          id: "packet17",
        }),
      ),
    ),
  );
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  const { copy, rateBase } = input;
  return [
    ...input.zones.map(prop("label")),
    input.periodLabel,
    copy.context,
    copy.records,
    ...(frame < 38 ? [] : [copy.population]),
    ...(frame < 90
      ? [copy.countLegend]
      : [copy.normalizedLegend, `${copy.per} ${rateBase} ${copy.population}`]),
  ];
}

const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "stratumId",
  "parcelId",
  "onsetBinId",
  "focusedBinId",
  "investigationCaseIds",
  "selectedSiteIds",
  "measure",
  "gapEmphasis",
];
/** Shared authored fixtures and renderers for this preset's assertions. */
export const PopulationNormalizedMapTestState = {
  /** Render used by the population normalized map test assertions. */
  render: _render,
  /** Returns visible texts. */
  getVisibleTexts: _getVisibleTexts,
  /**
   * Excluded text fields used by the population normalized map test assertions.
   */
  EXCLUDED_TEXT_FIELDS,
};
