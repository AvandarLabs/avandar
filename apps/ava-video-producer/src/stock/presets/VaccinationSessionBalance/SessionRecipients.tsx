import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getRecipientFit({
  index,
  radius,
}: Readonly<{ index: number; radius: number }>) {
  return {
    slotId: `recipients.${index}.label`,
    fieldPath: ["recipients", index, "label"],
    container: {
      left: 280,
      top: 180,
      width: 375,
      height: 290,
      radius,
      stroke: 0.5,
    },
  };
}
/** Only referenced recipients appear, with stable dose-adjacent label slots. */
export function SessionRecipients({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      {input.recipients.map((recipient, index) => {
        return (
          <g
            key={recipient.id}
            data-recipient={recipient.id}
            opacity={motion.ramp(
              frame,
              70 + index * motion.stagger.list,
              motion.word,
              motion.reveal.easing,
            )}
          >
            <PersonGlyph
              x={310 + (index % 2) * 185}
              y={200 + Math.floor(index / 2) * 90}
              size={30}
              color={accent}
            />
            <SceneLabel
              fit={_getRecipientFit({ index, radius: scales.corner(24) })}
              text={recipient.label}
              x={290 + (index % 2) * 185}
              y={240 + Math.floor(index / 2) * 90}
              width={168}
              lines={3}
            />
          </g>
        );
      })}
    </g>
  );
}
