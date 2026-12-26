import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardBox } from "../reviewLayout.constants";
import { KeyBadge } from "../ReviewPage/KeyBadge";
import { SetupFadeIn } from "../SetupFadeIn";
import { NAME_ROOM, useNameType } from "../useNameType";
import { CARD_TEXT_INDENT, CardDistance } from "./CardDistance";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; accent: string };

/** The key of a card from its left side. */
const KEY_INDENT = 28;

/** A name with its key and how far it is from the figure. */
export function CandidateCard({
  input,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const outline = useQuietLineColor({ accent, on: "ground" });
  const type = useNameType(input);
  const { id, text } = input.labels[index];
  const box = getCardBox(index);
  const center = { x: box.x + KEY_INDENT, y: box.y + box.height / 2 };
  return (
    <SetupFadeIn frame={frame} data-candidate-label={id}>
      <SteadyRect
        data-card-outline="true"
        {...box}
        rx={scales.corner(corner.chip)}
        fill={color.elevated}
        stroke={outline}
        strokeWidth={strokeWidth}
      />
      <KeyBadge on="card" index={index} center={center} />
      <RoomyLabel
        {...NAME_ROOM}
        {...{ text, type }}
        x={box.x + CARD_TEXT_INDENT}
        y={box.y + NAME_ROOM.y}
        bottom={box.y + NAME_ROOM.bottom}
        card="elevated"
        fit={{
          slotId: `labels.${index}.text`,
          fieldPath: ["labels", index, "text"],
        }}
      />
      <CardDistance {...{ input, index, frame }} />
    </SetupFadeIn>
  );
}
