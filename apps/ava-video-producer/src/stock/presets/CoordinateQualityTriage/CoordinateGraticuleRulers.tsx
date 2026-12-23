import { Text } from "../../graphics-common/Text";
import type { ReactNode } from "react";

/** Paints the four schematic ruler ticks at their authored baselines. */
export function CoordinateGraticuleRulers(): ReactNode {
  return (
    <>
      <Text
        fit={{ slotId: "ticks.west", fieldPath: ["rows"] }}
        x={50}
        y={410}
        role="data"
      >
        −180
      </Text>
      <Text
        fit={{ slotId: "ticks.east", fieldPath: ["rows"] }}
        x={390}
        y={410}
        role="data"
        anchor="end"
      >
        180
      </Text>
      <Text
        fit={{ slotId: "ticks.north", fieldPath: ["rows"] }}
        x={30}
        y={184}
        role="data"
      >
        90
      </Text>
      <Text
        fit={{ slotId: "ticks.south", fieldPath: ["rows"] }}
        x={22}
        y={390}
        role="data"
      >
        −90
      </Text>
    </>
  );
}
