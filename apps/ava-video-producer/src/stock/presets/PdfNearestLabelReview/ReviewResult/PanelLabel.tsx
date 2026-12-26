import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCenteredBaseline } from "../reviewLayout.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  width: number;
  /** The height its line, or the middle of its two lines, is on. */
  center: number;
  fontSize: FitTextSize;
  fit: TextFitHint;
};

/** From the middle of a row to where its words must end. */
const HALF_ROW = 23;

/** Words in a row of the panel, centered on it also on two lines. */
export function PanelLabel({
  center,
  fontSize,
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({ ...label, maxLines: 2, role, fontSize });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  const usual = getCenteredBaseline({ center, fontSize });
  return (
    <RoomyLabel
      {...label}
      y={Math.max(center - HALF_ROW + fontSize, usual - rise / 2)}
      maxLines={2}
      bottom={center + HALF_ROW}
      type={{ fontSize, drop: 0 }}
      card="surface"
    />
  );
}
