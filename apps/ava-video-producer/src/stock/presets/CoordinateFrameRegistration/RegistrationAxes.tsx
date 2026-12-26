import { Text } from "../../graphics-common/Text";
import type { ReactNode } from "react";

type Props = { x: number; index: number };
/** Source circle and target diamond also key their coordinate-pair rows. */
export function RegistrationAxes({ x, index }: Readonly<Props>): ReactNode {
  return (
    <g>
      <Text
        x={x - 20}
        y={185}
        role="data"
        anchor="end"
        fit={{
          slotId: `axes.${index ? "target" : "source"}.minimum`,
          fieldPath: ["frames", index ? "target" : "source"],
        }}
      >
        0
      </Text>
      <Text
        x={x - 20}
        y={425}
        role="data"
        anchor="end"
        fit={{
          slotId: `axes.${index ? "target" : "source"}.maximum`,
          fieldPath: ["frames", index ? "target" : "source"],
        }}
      >
        100
      </Text>
      <Text
        x={x - 20}
        y={167}
        role="data"
        anchor="end"
        fit={{
          slotId: `axes.${index ? "target" : "source"}.symbol`,
          fieldPath: ["frames", index ? "target" : "source"],
        }}
      >
        {index ? "◇" : "○"}
      </Text>
    </g>
  );
}
