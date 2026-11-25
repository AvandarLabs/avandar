import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyCheckedLabel } from "./CustodyCheckedLabel";
import { CustodyObjectShape } from "./CustodyObjectShape";
import type { Input } from "./CustodyTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** One object keeps a fixed adjoining label area in all three metaphors. */
export function CustodyObject({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-object-shape={input.objectShape} opacity={motion.reveal(frame, 14)}>
      <CustodyObjectShape shape={input.objectShape} accent={accent} />
      {input.showLabels ? (
        <g>
          <CustodyCheckedLabel slotId="object.label" />
          {input.object.details.map((_text, index) => {
            return (
              // prettier-ignore
              // Detail text occupies fixed stacked lines
              // inside one object. Duplicate detail text is
              // valid and has no independent state.
              // react-doctor-disable-next-line no-array-index-as-key
              <CustodyCheckedLabel key={index} slotId={`object.details.${index}`} />
            );
          })}
        </g>
      ) : undefined}
    </g>
  );
}
