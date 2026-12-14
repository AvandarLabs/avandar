import { ComponentTokenDefinitions } from "./ComponentTokenDefinitions";
/** Tokens of the query column cache growth graphic. */
export const QUERY_CACHE_TOKENS = {
  /** Theme value for table radius. */
  tableRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Cache table radius",
    description: "Corner radius of the cached relation.",
  }),
  /** Theme value for table stroke width. */
  tableStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Cache table outline width",
    description: "Width of the cached relation's outline.",
  }),
  /** Theme value for grid stroke width. */
  gridStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Cache grid width",
    description:
      "Width of the row and column lines inside the cached relation.",
  }),
  /** Theme value for missing dash. */
  missingDash: ComponentTokenDefinitions.makeDashToken({
    label: "Missing column dash",
    description: "Dash pattern of a column the cache does not hold yet.",
  }),
  /** Theme value for missing stroke width. */
  missingStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Missing column outline width",
    description: "Width of a missing column's dashed outline.",
  }),
  /** Theme value for card radius. */
  cardRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Request card radius",
    description: "Corner radius of a query request card.",
  }),
  /** Theme value for card stroke width. */
  cardStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Request card outline width",
    description: "Width of a request card's outline.",
  }),
  /** Theme value for check width. */
  checkWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Covered check width",
    description: "Width of the check on a request the cache covers.",
  }),
  /** Theme value for route stroke width. */
  routeStrokeWidth: ComponentTokenDefinitions.makeStrokeToken({
    label: "Request route width",
    description: "Width of the routes from a request to its columns.",
  }),
  /** Theme value for port radius. */
  portRadius: ComponentTokenDefinitions.makeLengthToken({
    label: "Column port radius",
    description: "Radius of the ring where a request route meets a column.",
  }),
} as const;
