import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictField } from "./ConflictField";
import { getConflictScheduleFromMotion } from "./getConflictScheduleFromMotion";
import { useConflictOpacity } from "./useConflictOpacity";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};

const TITLE_SIZE = 24;
/** Where the title's room ends, above the first field's name. */
const TITLE_BOTTOM = 96;

/**
 * Two equal values for each field until the authored choice shows, row by row.
 * A row without a choice stays open.
 */
export function FieldConflictChoice({
  id,
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const getOpacity = useConflictOpacity(frame);
  const { fields } = input;
  const { title, rows } = getConflictScheduleFromMotion({ motion, fields });
  return (
    <g>
      <g opacity={getOpacity(title)}>
        <LabelInRoom
          fit={{ slotId: "recordTitle", fieldPath: ["recordTitle"] }}
          text={input.recordTitle}
          x={44}
          y={52}
          width={872}
          fontSize={TITLE_SIZE}
          maxLines={2}
          bottom={TITLE_BOTTOM}
        />
      </g>
      {fields.map((field, index) => {
        return (
          <ConflictField
            key={field.id}
            id={id}
            frame={frame}
            accent={accent}
            input={input}
            index={index}
            schedule={rows[index]}
          />
        );
      })}
    </g>
  );
}
