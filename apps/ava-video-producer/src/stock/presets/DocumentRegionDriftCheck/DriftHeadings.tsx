import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DocumentRegionFitBounds } from "./DocumentRegionFitBounds";
import { COLUMN_WIDTH, COLUMN_X, SIDES } from "./driftLayout.constants";
import { HeadingAbove } from "./HeadingAbove";
import { SetupFadeIn } from "./SetupFadeIn";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

/** The room of the document's name, over both pages. */
const CONTEXT = {
  ...{ x: COLUMN_X.saved, width: 872 },
  ...{ y: 48, bottom: 78, maxLines: 2 },
};
/** The rooms over a page: what it is a copy of, then its own name. */
const SOURCE = { width: COLUMN_WIDTH, y: 96, bottom: 128, maxLines: 3 };
const NAME = { width: COLUMN_WIDTH, y: 140, bottom: 174, maxLines: 3 };
/** The copy field that belongs to each page. */
const COPY_FIELDS = { saved: "source", current: "result" } as const;

/** The names of the document and of its two pages. */
export function DriftHeadings({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const bounds = DocumentRegionFitBounds.getHeadingBounds({ input, stroke });
  const context = { ...CONTEXT, text: input.copy.context };
  const contextType = useRoomyType({ step: "xl", rooms: [context] });
  const getFit = (fieldPath: readonly ["copy" | "labels", string]) => {
    return {
      slotId: fieldPath.join("."),
      fieldPath,
      bounds,
    };
  };
  return (
    <SetupFadeIn frame={frame}>
      <RoomyLabel
        {...context}
        type={contextType}
        fit={getFit(["copy", "context"])}
      />
      {SIDES.map((side) => {
        const field = COPY_FIELDS[side];
        return (
          <g key={side}>
            <HeadingAbove
              {...{ ...SOURCE, x: COLUMN_X[side], step: "3xs" }}
              text={input.copy[field]}
              fit={getFit(["copy", field])}
            />
            <HeadingAbove
              {...{ ...NAME, x: COLUMN_X[side], step: "xs" }}
              text={input.labels[side]}
              fit={getFit(["labels", side])}
            />
          </g>
        );
      })}
    </SetupFadeIn>
  );
}
