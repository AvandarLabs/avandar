import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMaterialBalanceFromInput } from "./getMaterialBalanceFromInput";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; assembled: number };
/**
 * Destination quantities remain visible even when the optional equation hides.
 */
export function MaterialQuantities({
  input,
  frame,
  assembled,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { returned, replacement, recycle, residue } =
    getMaterialBalanceFromInput(input);
  const values = [
    { kind: "returned", value: returned, x: 50, y: 350, width: 270 },
    { kind: "replacement", value: replacement, x: 50, y: 395, width: 270 },
    { kind: "assembled", value: assembled, x: 420, y: 350, width: 280 },
    { kind: "recycle", value: recycle, x: 730, y: 120, width: 210 },
    { kind: "residue", value: residue, x: 730, y: 212, width: 210 },
  ];
  return (
    <g opacity={motion.reveal(frame, 108)}>
      {values.map(({ kind, value, x, y, width }) => {
        return (
          <SceneLabel
            key={`${x}:${y}`}
            text={`${value} ${input.copy.unit}`}
            fit={{ slotId: `quantities.${kind}`, fieldPath: ["copy", "unit"] }}
            x={x}
            y={y}
            width={width}
            lines={3}
          />
        );
      })}
    </g>
  );
}
