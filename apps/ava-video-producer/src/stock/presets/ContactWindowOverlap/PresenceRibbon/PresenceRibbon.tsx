import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPresenceWindowIntersection } from "../getPresenceWindowIntersection";
import { RecordedInterval } from "../RecordedInterval";
import { SceneLabel } from "../SceneLabel";
import { OverlapBand } from "./OverlapBand";
import { type Props } from "./PresenceRibbonShared.types";
import type { ReactNode } from "react";
/** Unknown times never acquire a ribbon or a positive overlap. */
export function PresenceRibbon({
  record,
  index,
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = 215 + index * 45;
  const intersection = getPresenceWindowIntersection(
    record,
    input.investigationWindow,
  );
  return (
    <g
      data-presence={record.id}
      data-state={intersection.state}
      opacity={motion.reveal(frame, 12 + index * motion.scaleStagger(2))}
    >
      <PersonGlyph x={45} y={y} size={28} color={accent} />
      <SceneLabel
        text={record.label}
        fieldPath={["records", index, "label"]}
        x={70}
        y={y - 3}
        width={195}
        lines={3}
      />
      <RecordedInterval record={record} axisEnd={input.axis.end} y={y} />
      {intersection.state === "overlap" ? (
        <OverlapBand
          {...{ record, index, frame, accent, y }}
          start={intersection.start}
          end={intersection.end}
          axisEnd={input.axis.end}
        />
      ) : undefined}
    </g>
  );
}
