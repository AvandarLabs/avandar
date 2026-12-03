import { useContext } from "react";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { getStockTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { translateReleaseWrappedSlot } from "../ReleaseRepairTextGeometry";
import type {
  CheckedWrappedTextSlotContext,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
  artifactX: number;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  artifactX: Readonly<ParentProps>["artifactX"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

/** The guide artifact's corner, before the theme's corner style. */
const GUIDE_CORNER = 3;

function _getHeaderSlots(
  slots: readonly TextSlot[] | undefined,
  artifactX: number,
): CheckedWrappedTextSlotContext[] {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const specs = [
    ["artifact.label", artifactX + 20, 116],
    ["labels.limitations", artifactX + 20, 164],
  ] as const;
  return specs.map(([slotId, x, y]) => {
    const slot = getStockTextSlot(slots, slotId);
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped stock slot ${slotId}`);
    }
    return translateReleaseWrappedSlot({ ...slot, checked: true }, x, y);
  });
}

/** Renders the release artifact surface in authored paint order. */
export function ReleaseArtifactSurface(options: Readonly<Props>): ReactNode {
  const { input, accent, artifactX, tokens, scales } = options;
  const headerSlots = _getHeaderSlots(
    useContext(StockTextSlotsContext),
    artifactX,
  );
  const corner =
    input.artifact.kind === "guide" ? GUIDE_CORNER : tokens.corner.panel;
  return (
    <>
      <StockRect
        data-release-artifact={input.artifact.kind}
        x={artifactX}
        y={100}
        width={300}
        height={298}
        rx={scales.corner(corner)}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        fill={tokens.color.surface}
      />
      <LabelSlots
        labels={[
          [input.artifact.label, artifactX + 20, 116, 260, 12, 3],
          [input.labels.limitations, artifactX + 20, 164, 260, 12, 3],
        ]}
        slotContexts={headerSlots}
      />
    </>
  );
}
