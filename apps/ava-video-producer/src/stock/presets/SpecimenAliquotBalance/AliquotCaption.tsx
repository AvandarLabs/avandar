import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useThemedType } from "./useThemedType";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const SCENE = { y: 40, bottom: 52, width: 850, maxLines: 2 } as const;
const UNIT = { y: 66, bottom: 100, width: 620, maxLines: 2 } as const;

/** Persistent fictional qualifier and common material unit. */
export function AliquotCaption({ input }: Readonly<Props>): ReactNode {
  const scene = useThemedType({
    step: "xs",
    rooms: [{ ...SCENE, text: input.sceneLabel }],
  });
  const unit = useThemedType({
    step: "md",
    rooms: [{ ...UNIT, text: input.unitLabel }],
  });
  return (
    <g>
      <LabelInRoom
        {...SCENE}
        text={input.sceneLabel}
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
        x={50}
        y={SCENE.y + scene.drop}
        fontSize={scene.fontSize}
      />
      <LabelInRoom
        {...UNIT}
        text={input.unitLabel}
        fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"] }}
        x={50}
        y={UNIT.y + unit.drop}
        fontSize={unit.fontSize}
      />
    </g>
  );
}
