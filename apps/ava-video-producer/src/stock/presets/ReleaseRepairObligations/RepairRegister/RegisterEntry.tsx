import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReleaseOrdinalText } from "../ReleaseOrdinalText";
import { type RegisterEntryProps as Props } from "./RepairRegisterShared.types";
import type { ReactNode } from "react";

function _getRegisterFits(
  index: number,
): Parameters<typeof LabelSlots>[0]["fits"] {
  return ["label", "owner", "dueLabel"].map((field) => {
    return {
      slotId: `issues.${index}.register.${field}`,
      fieldPath: ["issues", index, field],
    };
  });
}

/** The follow-up's register entry: its port, number, owner, and due date. */
export function RegisterEntry({ issue, ordinal, x, accent }: Props): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const index = ordinal - 1;
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x - 12, cy: 434, r: 3 }}
        profile={tokens.sketch.shape}
        data-register-port={issue.id}
        fill="none"
        stroke={accent}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M${x} 434 h200` }}
        profile={tokens.sketch.shape}
        stroke={accent}
      />
      <ReleaseOrdinalText
        fit={{
          slotId: `issues.${index}.register.ordinal`,
          fieldPath: ["issues", index],
        }}
      >
        <text
          x={x - 12}
          y={452}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
          fill={tokens.text.graphic.data.color}
        >
          {ordinal}
        </text>
      </ReleaseOrdinalText>
      <LabelSlots
        fits={_getRegisterFits(index)}
        labels={[
          [issue.label, x, 452, 200, 12, 3],
          [issue.owner, x, 500, 200, 12, 3],
          [issue.dueLabel, x, 548, 200, 12, 3],
        ]}
      />
    </>
  );
}
