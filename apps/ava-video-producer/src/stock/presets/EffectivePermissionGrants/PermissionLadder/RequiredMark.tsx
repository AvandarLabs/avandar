import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PickerLabel } from "../../GroupedValuePicker/PickerLabel";
import { usePickerStroke } from "../../GroupedValuePicker/usePickerStroke";
import { usePickerType } from "../../GroupedValuePicker/usePickerType";
import {
  getPermissionLineY,
  PERMISSION_REQUIRED,
} from "../permissionLayout.constants";
import { PERMISSION_WORDS } from "../permissionWords.constants";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = Pick<PermissionPlan, "required">;

/** The room for its word, above the line. */
const ROOM = { above: 11, bottom: 4 };

/** A pointed mark that stays at the role the action needs, and its word. */
export function RequiredMark({ required }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = usePickerStroke("hairline");
  const { left, width, reach, wordsLeft, wordsWidth } = PERMISSION_REQUIRED;
  const lineY = getPermissionLineY(required);
  const room = {
    text: PERMISSION_WORDS.required,
    x: wordsLeft,
    y: lineY - ROOM.above,
    bottom: lineY - ROOM.bottom,
    width: wordsWidth,
    maxLines: 1,
  };
  return (
    <>
      <g data-required-notch={required}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${left} ${lineY - reach} v${2 * reach} l${width} ${-reach} Z`,
          }}
          profile={sketch.shape}
          stroke={color.highlight}
          strokeWidth={strokeWidth}
          fill={color.highlight}
        />
      </g>
      <PickerLabel
        {...room}
        type={usePickerType({ step: "3xs", rooms: [room] })}
        fit={{ slotId: "requiredRole.label", fieldPath: ["requiredRole"] }}
      />
    </>
  );
}
