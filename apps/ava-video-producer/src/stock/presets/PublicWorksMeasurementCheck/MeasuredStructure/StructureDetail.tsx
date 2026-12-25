import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STRUCTURE_FOOT, ZERO_X } from "../measurementLayout.constants";
import type { ReactNode } from "react";

type Props = { isLowWall: boolean; endX: number; accent: string };

/** The heights of the joints between a wall's courses. */
const COURSES = [354, 375];
/** The foot of the rail, and how far its posts stand in from the ends. */
const POSTS = { top: 343, inset: 2 };

/** Courses across a low wall, or posts under both ends of a handrail. */
export function StructureDetail({
  isLowWall,
  endX,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, alpha } = GraphicThemeHooks.useGraphicTokens();
  const courseStroke = useCappedStroke("hairline");
  const postStroke = useCappedStroke("emphasis");
  const lines = isLowWall
    ? COURSES.map((y) => {
        return `M${ZERO_X} ${y} H${endX}`;
      })
    : [ZERO_X + POSTS.inset, endX - POSTS.inset].map((x) => {
        return `M${x} ${POSTS.top} V${STRUCTURE_FOOT}`;
      });
  return (
    <SteadyShape
      shape={{ kind: "path", d: lines.join(" ") }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={isLowWall ? courseStroke : postStroke}
      opacity={isLowWall ? alpha.dimmed : undefined}
    />
  );
}
