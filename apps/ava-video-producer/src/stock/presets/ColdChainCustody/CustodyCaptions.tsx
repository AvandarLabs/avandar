import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = { sceneLabel: string; schematic: Input["copy"]["schematic"] };

/** What the picture is, and that its route is no map, above everything. */
export function CustodyCaptions({
  sceneLabel,
  schematic,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <SceneLabel
        text={sceneLabel}
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
        x={32}
        y={30}
        width={700}
        bottom={43}
      />
      <SceneLabel
        text={schematic}
        fit={{ slotId: "copy.schematic", fieldPath: ["copy", "schematic"] }}
        x={32}
        y={55}
        width={650}
        bottom={68}
      />
    </>
  );
}
