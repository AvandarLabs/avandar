import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getCardPlace } from "../draftLayout";
import { getTransfer } from "../draftSchedule";
import { getDraftItems } from "../getDraftItems";
import { SetupFadeIn } from "../SetupFadeIn";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/**
 * Where the cards of both things and of their relation will be. An attribute
 * is not announced, since a draft may do without one.
 */
export function EmptyPlaces({
  frame,
  input,
  accent,
}: Readonly<{ frame: number; input: Input; accent: string }>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SetupFadeIn frame={frame}>
      {getDraftItems(input)
        .filter((item) => {
          return (
            item.kind !== "attributes" &&
            frame < getTransfer({ input, item }).land
          );
        })
        .map((item) => {
          return (
            <SteadyRect
              key={item.id}
              data-empty-place={item.id}
              {...{ ...getCardPlace({ input, item }), ...CARD }}
              {...{ stroke, strokeWidth }}
              rx={scales.corner(corner.cell)}
              fill="none"
            />
          );
        })}
    </SetupFadeIn>
  );
}
