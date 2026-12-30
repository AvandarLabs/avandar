import { SceneLabel } from "./SceneLabel";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const { carrier, usedPanel, remainingTray, lossTray } = SESSION_GEOMETRY;

/** The text of one authored heading and its slot in the fit report. */
function _getCopyProps({
  copy,
  field,
}: Readonly<{ copy: Input["copy"]; field: keyof Input["copy"] }>) {
  return {
    text: copy[field],
    fit: { slotId: `copy.${field}`, fieldPath: ["copy", field] },
  };
}

/**
 * Names the scene and its four accounting regions. Each region is named
 * below the units it holds, because the space above every opening belongs to
 * the units passing overhead. Drawn once by `VaccinationSessionBalance`.
 */
export function SessionHeadings({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <SceneLabel
        fit={{ slotId: "sceneLabel", fieldPath: ["sceneLabel"] }}
        text={input.sceneLabel}
        x={32}
        y={34}
        // Wide enough for every accepted scene label on its only free line.
        width={896}
        lines={1}
      />
      <SceneLabel
        {..._getCopyProps({ copy: input.copy, field: "opening" })}
        x={carrier.left + 13}
        y={291}
        width={184}
        lines={5}
      />
      <SceneLabel
        {..._getCopyProps({ copy: input.copy, field: "administered" })}
        x={usedPanel.left + 10}
        y={490}
        width={350}
      />
      <SceneLabel
        {..._getCopyProps({ copy: input.copy, field: "remaining" })}
        x={remainingTray.left}
        y={299}
        width={124}
        lines={8}
      />
      <SceneLabel
        {..._getCopyProps({ copy: input.copy, field: "discarded" })}
        x={lossTray.right}
        y={440}
        width={252}
        lines={5}
        anchor="end"
      />
    </g>
  );
}
