import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAY } from "./releaseLayout.constants";
import { SETUP_CUE } from "./releaseScheduleHelpers";
import type { Input } from "./ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "recipientLabel"> & {
  frame: number;
  accent: string;
};

const ROOM = { y: 402, bottom: 438, width: BAY.width, maxLines: 3 };
const CENTERED = { x: BAY.x + BAY.width / 2, anchor: "middle" } as const;

/** The empty place for the page, with the name of who gets it under it. */
export function ReleaseRecipientBay({
  recipientLabel: text,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const { dash } = GraphicThemeHooks.useGraphicTheme().atomic;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const type = useRoomyType({ step: "md", rooms: [{ ...ROOM, text }] });
  return (
    <>
      <SteadyRect
        data-recipient-bay="true"
        x={BAY.x}
        y={BAY.y}
        width={BAY.width}
        height={BAY.height}
        rx={scales.corner(corner.card)}
        fill="none"
        stroke={useQuietLineColor({ accent, on: "ground" })}
        strokeWidth={useCappedStroke("hairline")}
        strokeDasharray={dash.long.join(" ")}
      />
      <CueFadeIn frame={frame} {...SETUP_CUE}>
        <RoomyLabel
          {...ROOM}
          {...{ text, type }}
          {...CENTERED}
          fit={{ slotId: "recipientLabel", fieldPath: ["recipientLabel"] }}
        />
      </CueFadeIn>
    </>
  );
}
