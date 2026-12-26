import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { HEAD_CUE } from "./getGridSchedule";
import { GRID_WIDTH, GRID_X } from "./gridLayout.constants";
import { inferredLayoutMessage } from "./PdfGridReconstruction.controls";
import { SetupFadeIn } from "./SetupFadeIn";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";

const WIDE = { x: GRID_X.source, width: 856 };
/** The room of each heading, down to the next one or the page. */
const ROOMS = {
  context: { ...WIDE, y: 42, bottom: 69, maxLines: 2 },
  evidence: { ...WIDE, y: 82, bottom: 110, maxLines: 2 },
  inferred: { ...WIDE, y: 122, bottom: 132, maxLines: 1 },
  region: { y: 146, bottom: 187, width: GRID_WIDTH, maxLines: 3 },
};

/** The name over the page, or the one over the table. */
function _getRegionHeading({
  copy,
  region,
  type,
}: Readonly<{
  copy: Input["copy"];
  region: "source" | "result";
  type: RoomyType;
}>) {
  return {
    ...ROOMS.region,
    x: GRID_X[region],
    text: copy[region],
    type,
    fit: { slotId: `copy.${region}`, fieldPath: ["copy", region] },
  };
}

/** The sizes of the headings, as far as each has room for the theme's. */
function useHeadingTypes({ copy, evidenceLabel }: Readonly<Input>) {
  return {
    context: useRoomyType({
      step: "xl",
      rooms: [{ ...ROOMS.context, text: copy.context }],
    }),
    usual: useRoomyType({
      step: "xs",
      rooms: [
        { ...ROOMS.evidence, text: evidenceLabel },
        { ...ROOMS.region, text: copy.source },
        { ...ROOMS.region, text: copy.result },
      ],
    }),
    small: useRoomyType({
      step: "3xs",
      rooms: [{ ...ROOMS.inferred, text: inferredLayoutMessage.message }],
    }),
  };
}

/** The names of the page, its evidence and, once it is there, the table. */
export function GridSceneHeadings({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { copy, evidenceLabel, signal } = input;
  const types = useHeadingTypes(input);
  const inferred = {
    ...ROOMS.inferred,
    text: inferredLayoutMessage.message,
    type: types.small,
    fit: { slotId: "inferred-layout", fieldPath: ["signal"] },
  };
  const headings = [
    {
      ...ROOMS.context,
      text: copy.context,
      type: types.context,
      fit: { slotId: "copy.context", fieldPath: ["copy", "context"] },
    },
    {
      ...ROOMS.evidence,
      text: evidenceLabel,
      type: types.usual,
      fit: { slotId: "evidenceLabel", fieldPath: ["evidenceLabel"] },
    },
    ...(signal === "whitespace" ? [inferred] : []),
    _getRegionHeading({ copy, region: "source", type: types.usual }),
  ];
  return (
    <>
      <SetupFadeIn frame={frame}>
        {headings.map((heading) => {
          return <RoomyLabel key={heading.fit.slotId} {...heading} />;
        })}
      </SetupFadeIn>
      {frame >= HEAD_CUE ? (
        <RoomyLabel
          {..._getRegionHeading({ copy, region: "result", type: types.usual })}
        />
      ) : undefined}
    </>
  );
}
