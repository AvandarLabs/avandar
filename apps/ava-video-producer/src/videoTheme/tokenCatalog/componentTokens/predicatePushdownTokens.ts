import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the predicate pushdown boundary. */
export const PREDICATE_PUSHDOWN_TOKENS = {
  /** Theme value for boundary width. */
  boundaryWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Boundary width",
    description: "Width of the dashed transfer boundary.",
  }),
  /** Theme value for boundary dash. */
  boundaryDash: ComponentTokenDefinitions.makeDashToken({
    label: "Boundary dash",
    description: "Dash pattern of the transfer boundary, in pixels.",
  }),
  /** Theme value for predicate radius. */
  predicateRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Predicate card radius",
    description: "Corner radius of the predicate card.",
  }),
  /** Theme value for predicate stroke width. */
  predicateStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Predicate card outline width",
    description: "Width of the predicate card's accent outline.",
  }),
  /** Theme value for row radius. */
  rowRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Row radius",
    description: "Corner radius of a data row.",
  }),
  /** Theme value for row stroke width. */
  rowStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Row outline width",
    description: "Width of a data row's outline.",
  }),
  /** Theme value for gate width. */
  gateWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Gate width",
    description: "Width of the gate that stops a row at the source.",
  }),
} as const;
