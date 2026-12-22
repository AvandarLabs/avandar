import { SceneLabel } from "./SceneLabel";
import { SessionTotalValue } from "./SessionTotalValue";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof SessionTotalValue>,
  "slotId" | "field" | "x" | "value"
> & {
  copyField: Extract<keyof Input["copy"], "unit" | "people">;
  caption: string;
  captionX: number;
  captionWidth: number;
};

/** Values and captions share one baseline below every region. */
const BASELINE = 563;

/**
 * One total with its caption beside it. `SessionTotals` draws one for the
 * units and one for the people.
 */
export function SessionTotal({
  copyField,
  caption,
  captionX,
  captionWidth,
  ...value
}: Readonly<Props>): ReactNode {
  return (
    <>
      <SessionTotalValue {...value} y={BASELINE} />
      <SceneLabel
        fit={{ slotId: `copy.${copyField}`, fieldPath: ["copy", copyField] }}
        text={caption}
        x={captionX}
        y={BASELINE}
        width={captionWidth}
      />
    </>
  );
}
