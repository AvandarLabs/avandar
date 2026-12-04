import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { buildPlaceKeyLetter } from "../buildPlaceKeyLetter";
import { CoordinationKey } from "../CoordinationKey";
import { getCoordinationRingFit } from "../coordinationTextFitHelpers";
import { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = { index: number; x: number; accent: string };

/** The open place's letter in a ring of its place colour. */
export function OpenPlaceKey({ index, x, accent }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const color = getCoordinationPlaceColorFromIndex({
    index,
    accent,
    color: tokens.color,
  });
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: 82, r: 9 }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={color}
      />
      <CoordinationKey
        text={buildPlaceKeyLetter(index)}
        x={x}
        y={86}
        dataAttribute="open-place-key"
        fill={color}
        fit={getCoordinationRingFit({
          theme,
          slotId: `openRequests.${index}.key`,
          fieldPath: ["places", index],
          centerX: x,
          centerY: 82,
        })}
      />
    </>
  );
}
