import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
const CLINIC_DOOR_PATH = "M760 130 V450 H925 V130 Z M760 130 L925 105 V450";
const CALENDAR_PATH =
  "M500 130 H700 V450 H500 Z M500 155 H700 M530 120 V143 M670 120 V143";

type SettingLabelSpec = {
  slotId: string;
  text: string;
  x: number;
  y: number;
  width: number;
};

function _getSettingLabels(input: Readonly<Input>): SettingLabelSpec[] {
  return [
    { slotId: "sceneLabel", text: input.sceneLabel, x: 32, y: 30, width: 700 },
    {
      slotId: "places.homeLabel",
      text: input.places.homeLabel,
      x: 32,
      y: 75,
      width: 230,
    },
    {
      slotId: "places.calendarLabel",
      text: input.places.calendarLabel,
      x: 485,
      y: 75,
      width: 220,
    },
    {
      slotId: "places.clinicLabel",
      text: input.places.clinicLabel,
      x: 745,
      y: 75,
      width: 185,
    },
  ];
}

/**
 * Homes, booking calendar and clinic doorway keep distinct physical regions.
 */
export function ReconnectSetting({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {_getSettingLabels(input).map((label) => {
        return <SceneLabel key={label.slotId} {...label} />;
      })}
      <g data-clinic-door="760">
        <SketchedShape
          shape={{ kind: "path", d: CLINIC_DOOR_PATH }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
        />
      </g>
      <SketchedShape
        shape={{ kind: "path", d: CALENDAR_PATH }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
      />
    </g>
  );
}
