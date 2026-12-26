import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MOST_LINES } from "../boundaryLayout.constants";
import { getDeferredPlace, getMovedPlace } from "../getResultPlace";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ProtectedLabelPlace } from "../getProtectedLabelPlace";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  cardWidth: number;
  accent: string;
  type: RoomyType;
  /** Where the label of the protected blocks is, which it keeps clear of. */
  label: ProtectedLabelPlace;
};

/** What came of the request, joined to its card by a short line. */
export function RequestResult({
  input,
  cardWidth,
  accent,
  type: { fontSize },
  label,
}: Readonly<Props>): ReactNode {
  const { sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { placement, agreedSlotId } = input.request;
  const field = placement === "defer" ? "deferred" : "rescheduled";
  const words = input.labels[field];
  const role = text.graphic.data;
  const { x, y, column, bottom, line } =
    placement === "defer"
      ? getDeferredPlace({ text: words, width: cardWidth, role, fontSize })
      : getMovedPlace({ input, label, role, fontSize });
  return (
    <g data-disposition-caption={placement}>
      <g data-disposition-link={agreedSlotId ?? "waiting"}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${line.x1} ${line.y1} L${line.x2} ${line.y2}`,
          }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
      <LabelInRoom
        {...{ x, y, bottom, fontSize, text: words }}
        width={column}
        maxLines={MOST_LINES}
        fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
      />
    </g>
  );
}
