import { useContext } from "react";
import { CheckedLabels } from "../../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RegisterEntryOrdinal } from "./RegisterEntryOrdinal";
import { type RegisterEntryProps as Props } from "./RepairRegisterShared.types";
import type { ReactNode } from "react";

/** The follow-up's register entry: its port, number, owner, and due date. */
export function RegisterEntry({ issue, ordinal, x, accent }: Props): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const issueIndex = ordinal - 1;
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
      <RegisterEntryOrdinal ordinal={ordinal} x={x} />
      <CheckedLabels
        slots={slots}
        ids={[
          `register.${issueIndex}.label`,
          `register.${issueIndex}.owner`,
          `register.${issueIndex}.dueLabel`,
        ]}
      />
    </>
  );
}
