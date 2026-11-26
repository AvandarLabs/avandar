import { ClassroomAttendanceSymbol } from "../ClassroomAttendanceSymbol/ClassroomAttendanceSymbol";
import { ClassroomDayPresenceCheckedLabel } from "../ClassroomDayPresenceCheckedLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ReactNode } from "react";

type Props = {
  itemKey: Array<
    | { key: string; label: Input["labels"]["present"]; value: number }
    | { key: string; label: Input["labels"]["absent"]; value: number }
    | { key: string; label: Input["labels"]["unknown"]; value: number }
    | { key: string; label: Input["labels"]["roster"]; value: number }
  >[number]["key"];
  index: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  label: Array<
    | { key: string; label: Input["labels"]["present"]; value: number }
    | { key: string; label: Input["labels"]["absent"]; value: number }
    | { key: string; label: Input["labels"]["unknown"]; value: number }
    | { key: string; label: Input["labels"]["roster"]; value: number }
  >[number]["label"];
  value: Array<
    | { key: string; label: Input["labels"]["present"]; value: number }
    | { key: string; label: Input["labels"]["absent"]; value: number }
    | { key: string; label: Input["labels"]["unknown"]; value: number }
    | { key: string; label: Input["labels"]["roster"]; value: number }
  >[number]["value"];
  input: Input;
};

/** Renders the label label with authored geometry. */
export function ClassroomAttendanceTotal({
  itemKey: key,
  index,
  tokens,
  value,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g key={key}>
      <ClassroomAttendanceSymbol itemKey={key} index={index} tokens={tokens} />
      <ClassroomDayPresenceCheckedLabel slotId={`labels.${key}`} />
      <ClassroomDayPresenceCheckedLabel
        slotId={`totals.${key}`}
        overrideText={
          key === "present"
            ? `${value} / ${input.learners.length}`
            : String(value)
        }
      />
    </g>
  );
}
