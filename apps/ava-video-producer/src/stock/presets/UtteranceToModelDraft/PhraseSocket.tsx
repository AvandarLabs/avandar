import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PositionedDraftLabels } from "./PositionedDraftLabels";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  role: string;
  label: string;
  accent: string;
  slotPrefix: string;
  origin: { x: number; y: number };
};
/** The settled model has separate role and authored-label bands. */
export function PhraseSocket({
  role,
  label,
  accent,
  slotPrefix,
  origin,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.cell);
  const container = {
    left: origin.x,
    top: origin.y,
    width: 254,
    height: 96,
    radius,
    stroke: 0.5,
  };
  return (
    <g>
      <StockRect
        width={254}
        height={96}
        rx={radius}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <PositionedDraftLabels
        labels={[
          [role, 12, 19, 230, 12, 2],
          [label, 12, 53, 230, 14, 3],
        ]}
        fits={_getSocketFits(slotPrefix, container)}
        origin={origin}
      />
    </g>
  );
}

function _getSocketFits(
  slotPrefix: string,
  container: TextFitContainer,
): readonly TextFitHint[] {
  const [, collection, index] = slotPrefix.split(".");
  const roleKey =
    collection === "entities"
      ? "entity"
      : collection === "relationships"
        ? "relationship"
        : "attribute";
  return [
    {
      slotId: `${slotPrefix}.role`,
      fieldPath: ["copy", roleKey],
      container,
    },
    {
      slotId: `${slotPrefix}.label`,
      fieldPath: ["draft", collection, Number(index), "label"],
      container,
    },
  ];
}
