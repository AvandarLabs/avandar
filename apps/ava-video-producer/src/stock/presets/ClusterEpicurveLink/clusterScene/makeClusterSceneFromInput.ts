import { getBracketBox } from "./bracketBoxHelpers";
import { getCaseLinksFromInput } from "./getCaseLinksFromInput";
import { getChartFromInput } from "./getChartFromInput";
import { getGuideWays } from "./getGuideWays";
import { getPinPlacesFromInput } from "./getPinPlacesFromInput";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { Edges } from "./bracketBoxHelpers";
import type { CaseLink } from "./getCaseLinksFromInput";
import type { ClusterChart } from "./getChartFromInput";
import type { PinPlace } from "./pinPlaceHelpers";
import { prop } from "@avandar/utils";

/** Where everything stands. None of it moves. */
export type ClusterScene = {
  chart: ClusterChart;
  /** The pin of each case, in the order of the cases. */
  pins: PinPlace[];
  bracket: Edges;
  links: CaseLink[];
  /** The line of each case that has one, by the ID of the case. */
  guides: ReadonlyMap<string, Point[]>;
};

/** The map, the chart and the lines between them. */
export function makeClusterSceneFromInput(
  input: Readonly<Input>,
): ClusterScene {
  const chart = getChartFromInput(input);
  const pins = getPinPlacesFromInput(input);
  const links = getCaseLinksFromInput(input);
  const heldIndexes = new Set(
    links.map(prop("index")),
  );
  const bracket = getBracketBox({
    held: pins.flatMap(({ place, pin }, index) => {
      return heldIndexes.has(index) ? [place, pin] : [];
    }),
    others: pins.filter((_place, index) => {
      return !heldIndexes.has(index);
    }),
  });
  const guides = input.showIdentityGuides
    ? getGuideWays({ chart, pins, links })
    : new Map<string, Point[]>();
  return { chart, pins, bracket, links, guides };
}
