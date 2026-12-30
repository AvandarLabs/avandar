import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TOKEN_RADIUS } from "../gridPlaces.constants";
import { KeyLabel } from "../KeyLabel";
import type { GridPoint } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { DrawnGridScene } from "../useGridScene/useGridScene";
import type { ReactNode } from "react";

type Props = Pick<DrawnGridScene, "paint" | "keySize"> & {
  point: GridPoint;
  accent: string;
};

/** The heaviest outline a token has room for, around its number. */
const MOST_OUTLINE = 2;

/** One point with its number. */
export function PointToken({
  point: { id, index, cell, x, y },
  paint: { token, lineWidth },
  keySize,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SteadyShape
        data-count-token={id}
        data-token-cell={cell}
        shape={{ kind: "circle", cx: x, cy: y, r: TOKEN_RADIUS }}
        profile={sketch.shape}
        fill={token.fill}
        stroke={accent}
        strokeWidth={Math.min(lineWidth, MOST_OUTLINE)}
      />
      <KeyLabel
        {...{ index, x, y }}
        width={2 * TOKEN_RADIUS - 4}
        fontSize={keySize}
        color={token.ink}
        fit={{ slotId: `points.${index}.token`, fieldPath: ["points", index] }}
      />
    </g>
  );
}
