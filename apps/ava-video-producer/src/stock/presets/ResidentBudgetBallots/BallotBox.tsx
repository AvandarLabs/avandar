import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEADING_COLUMNS } from "./ballotCopy/ballotCopy.constants";
import { getCenteredTextLayout } from "./ballotCopy/getCenteredTextLayout";
import { getNumTextLines } from "./ballotCopy/getNumTextLines";
import { BALLOT_BOX } from "./ballotScene/ballotScene.constants";
import { BallotText } from "./BallotText";
import type { ReactNode } from "react";

type Props = { label: string; opacity: number };

/**
 * The front of the box, with its label printed on it. Papers paint before it,
 * so whatever is still inside stays hidden.
 */
export function BallotBox({ label, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = tokens.text.graphic.data;
  const { box } = HEADING_COLUMNS;
  const { x, width, top, height } = BALLOT_BOX;
  return (
    <g data-ballot-box="shared" opacity={opacity}>
      <SteadyRect
        x={x}
        y={top}
        width={width}
        height={height}
        rx={scales.corner(6)}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <BallotText
        {...box}
        text={label}
        x={x + width / 2}
        anchor="middle"
        {...getCenteredTextLayout({
          top,
          height,
          role,
          fontSize: box.fontSize,
          numLines: getNumTextLines({ ...box, text: label, role }),
        })}
        fit={{ slotId: "labels.box", fieldPath: ["labels", "box"] }}
      />
    </g>
  );
}
