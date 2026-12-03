import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getCoordinationThemeMetrics,
  getCoordinationTimelineFromTheme,
} from "../CommunityCoordinationTableTextGeometry";
import { clearCoordinationTextSlots } from "./clearCoordinationTextSlots";
import { getCoordinationClearanceRelations } from "./getCoordinationClearanceRelations";
import { getCoordinationStaticObstacles } from "./getCoordinationObstacles";
import { getCoordinationPlaceSlots } from "./getCoordinationPlaceSlots";
import { getCoordinationPlanAndContextSlots } from "./getCoordinationPlanAndContextSlots";
import { getCoordinationTeamSlots } from "./getCoordinationTeamSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CommunityCoordinationTable.schema";

type CoordinationSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

/**
 * Declares every painted text slot in `community-coordination-table` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getCommunityCoordinationTableTextSlots({
  input,
  theme,
}: Readonly<CoordinationSlotsOptions>): TextSlot[] {
  const metrics = getCoordinationThemeMetrics(theme);
  const timeline = getCoordinationTimelineFromTheme(input, theme);
  const obstacles = getCoordinationStaticObstacles(input, metrics);
  const context = { input, theme, metrics, timeline, obstacles };
  const rawSlots = [
    ...getCoordinationPlanAndContextSlots(context),
    ...getCoordinationPlaceSlots(context),
    ...getCoordinationTeamSlots(context),
  ];
  const clearedByText = withStockTextClearance(
    rawSlots,
    getCoordinationClearanceRelations(input),
  );
  return clearCoordinationTextSlots(clearedByText, context);
}
