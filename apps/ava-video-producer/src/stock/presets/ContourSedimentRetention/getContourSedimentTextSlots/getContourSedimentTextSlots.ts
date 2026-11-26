import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONTOUR_SEDIMENT_ITEM,
  getContourThemeMetrics,
  getContourTimelineFromTheme,
} from "../ContourSedimentRetentionTextGeometry";
import { clearContourTextSlots } from "./clearContourTextSlots";
import { getContourClearanceRelations } from "./getContourClearanceRelations";
import { getContourObstacleBoxes } from "./getContourObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContourSedimentRetention.schema";

type LabelSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
}>;

function _createLabelSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
): LabelSpec {
  return { fieldPath, text, x, y, width, maxLines };
}

function _getUpperSpecs(input: Readonly<Input>): LabelSpec[] {
  const { boundary, decision, intervention, copy } = input;
  const rows: ReadonlyArray<
    readonly [
      ReadonlyArray<string | number>,
      string,
      number,
      number,
      number,
      number,
    ]
  > = [
    [["boundary", "slopeLabel"], boundary.slopeLabel, 45, 32, 415, 3],
    [["boundary", "periodLabel"], boundary.periodLabel, 500, 32, 415, 3],
    [["decision", "actorLabel"], decision.actorLabel, 45, 78, 415, 3],
    [["decision", "actionLabel"], decision.actionLabel, 500, 78, 415, 3],
    [["intervention", "label"], intervention.label, 365, 430, 540, 2],
    [["copy", "boundary"], copy.boundary, 710, 240, 200, 3],
  ];
  return rows.map(([fieldPath, text, x, y, width, maxLines]) => {
    return _createLabelSpec(fieldPath, text, x, y, width, maxLines);
  });
}

function _getTermSpecs(
  input: Readonly<Input>,
  incoming: number,
  retained: number,
  exported: number,
): LabelSpec[] {
  const unit = input.copy.unit;
  const terms = [
    { labelKey: "mobilized", valueKey: "mobilizedValue", value: incoming },
    { labelKey: "retained", valueKey: "retainedValue", value: retained },
    { labelKey: "exported", valueKey: "exportedValue", value: exported },
  ] as const;
  return terms.flatMap(({ labelKey, valueKey, value }, index) => {
    const xPos = 45 + index * 300;
    return [
      _createLabelSpec(
        ["copy", labelKey],
        input.copy[labelKey],
        xPos,
        470,
        265,
        3,
      ),
      _createLabelSpec(
        ["sediment", valueKey],
        `${value} ${unit}`,
        xPos,
        520,
        265,
        3,
      ),
    ];
  });
}

function _getQuantitySpecs(input: Readonly<Input>): LabelSpec[] {
  const incoming = input.sediment.mobilizedKg;
  const retained = input.sediment.retainedKg;
  const exported = incoming - retained;
  const unit = input.copy.unit;
  return [
    ..._getTermSpecs(input, incoming, retained, exported),
    _createLabelSpec(
      ["sediment", "balance"],
      `${incoming} = ${retained} + ${exported} ${unit}`,
      45,
      560,
      860,
      1,
    ),
    _createLabelSpec(
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      45,
      590,
      860,
      1,
    ),
  ];
}

function _createLabelSlot(
  spec: LabelSpec,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    CONTOUR_SEDIMENT_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    12,
    spec.maxLines,
  );
}

/**
 * Declares all fourteen slope, decision, intervention, boundary, quantity, and
 * disclaimer text slots for `contour-sediment-retention`.
 */
export function getContourSedimentTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getContourTimelineFromTheme(input, theme);
  const metrics = getContourThemeMetrics(theme);
  const obstacles = getContourObstacleBoxes(input, timeline, metrics);
  const baseSlots = [..._getUpperSpecs(input), ..._getQuantitySpecs(input)].map(
    (spec) => {
      return _createLabelSlot(spec, theme);
    },
  );
  const clearedByText = withStockTextClearance(
    baseSlots,
    getContourClearanceRelations(),
  );
  return clearContourTextSlots(clearedByText, theme, obstacles);
}
