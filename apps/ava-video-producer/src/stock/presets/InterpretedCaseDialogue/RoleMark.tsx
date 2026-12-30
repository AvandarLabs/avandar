import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROLE_MARK_SIZE, type WordingRole } from "./getDialogueLayout";
import type { ReactNode } from "react";

type Props = {
  role: WordingRole;
  /** The left of the mark. */
  x: number;
  /** The top of the mark. */
  y: number;
  accent: string;
};

/** A solid speech bubble: these are the speaker's own words. */
const BUBBLE =
  "M3 0 H15 Q18 0 18 3 V8 Q18 11 15 11 H9 L5 15 V11 H3 Q0 11 0 8 V3 Q0 0 3 0 Z";
/** Two opposed arrows: these words were carried from language to language. */
const ARROWS =
  "M1 4 H16 M12.5 0.5 L16 4 L12.5 7.5 M17 11 H2 M5.5 7.5 L2 11 L5.5 14.5";

/**
 * The shape that says what a wording is. The headings and the cards share it,
 * so the roles can be told apart whatever they are called and without colour.
 */
export function RoleMark({ role, x, y, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-role-mark={role} transform={`translate(${x} ${y})`}>
      {role === "original" ? (
        <path d={BUBBLE} fill={accent} />
      ) : (
        <SteadyShape
          shape={{ kind: "path", d: ARROWS }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.accentAlt}
          strokeWidth={Math.min(
            scales.stroke(tokens.stroke.default),
            ROLE_MARK_SIZE.height / 5,
          )}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}
