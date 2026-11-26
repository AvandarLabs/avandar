import { propEq } from "@avandar/utils";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CHOSEN_SERVICE_ACCESS_ITEM,
  getServiceAccessTimelineFromTheme,
  getServiceAccessXFromIndex,
} from "../ChosenServiceAccessTextGeometry";
import { clearServiceAccessTextSlots } from "./clearServiceAccessTextSlots";
import { getServiceAccessClearanceRelations } from "./getServiceAccessClearanceRelations";
import { getServiceAccessObstaclesForPose } from "./getServiceAccessObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChosenServiceAccess.schema";

function _createUpperBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const labelWidth = input.services.length === 3 ? 204 : 280;
  const serviceSlots = input.services.map((service, index): WrappedTextSlot => {
    return {
      ...getStockLabelSlot(
        theme,
        CHOSEN_SERVICE_ACCESS_ITEM,
        ["services", index, "label"],
        service.label,
        getServiceAccessXFromIndex(index, input.services.length),
        118,
        labelWidth,
        14,
        3,
      ),
      anchor: "middle",
    };
  });
  if (!input.showChoiceLabel) {
    return serviceSlots;
  }
  const chosenIndex = input.services.findIndex(
    propEq("id", input.chosenServiceId),
  );
  return [
    ...serviceSlots,
    {
      ...getStockLabelSlot(
        theme,
        CHOSEN_SERVICE_ACCESS_ITEM,
        ["labels", "choice"],
        input.labels.choice,
        getServiceAccessXFromIndex(chosenIndex, input.services.length),
        50,
        260,
        14,
        3,
      ),
      anchor: "middle",
    },
  ];
}

function _createBottomBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const specs = [
    [["labels", "participant"], input.labels.participant, 50, 524, 380, 14, 2],
    [["labels", "staff"], input.labels.staff, 530, 524, 380, 14, 2],
    [["scenarioCaption"], input.scenarioCaption, 50, 577, 860, 12, 2],
  ] as const;
  return specs.map(([path, text, x, y, width, fontSize, maxLines]) => {
    return getStockLabelSlot(
      theme,
      CHOSEN_SERVICE_ACCESS_ITEM,
      path,
      text,
      x,
      y,
      width,
      fontSize,
      maxLines,
    );
  });
}

/**
 * Declares every mounted service, choice, actor, and caption text slot for
 * `chosen-service-access` with post-clearance 2D obstacle checks and
 * differential attribution.
 */
export function getChosenServiceAccessTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getServiceAccessTimelineFromTheme(input, theme);
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getServiceAccessObstaclesForPose({ input, theme, pose }),
    };
  });
  const baseSlots = [
    ..._createUpperBaseSlots(input, theme),
    ..._createBottomBaseSlots(input, theme),
  ];
  const cleared = withStockTextClearance(
    baseSlots,
    getServiceAccessClearanceRelations(input),
  );
  return clearServiceAccessTextSlots(cleared, theme, poseObstacles);
}
