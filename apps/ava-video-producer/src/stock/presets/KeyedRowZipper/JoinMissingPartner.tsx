import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  rowKey: string;
  y: number;
  label: string;
  progress: number;
};

function _getMissingFit({
  index,
  y,
  radius,
}: Readonly<{ index: number; y: number; radius: number }>) {
  return {
    slotId: `leftRows.${index}.missing`,
    fieldPath: ["labels", "missing"],
    container: {
      left: 480,
      top: y,
      width: 416,
      height: 60,
      radius,
      stroke: 0.5,
    },
  };
}
/** A left join retains an explicit authored absent-partner label. */
export function JoinMissingPartner(props: Readonly<Props>): ReactNode {
  const { rowKey, index, y, label, progress } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(
    tokens.corner.chip,
  );
  return (
    <g opacity={progress} data-empty-partner={rowKey}>
      <StockRect
        x={480}
        y={y}
        width={416}
        height={60}
        rx={radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeDasharray={tokens.dash.placeholder.join(" ")}
      />
      <FitText
        fit={_getMissingFit({ index, y, radius })}
        text={label}
        x={492}
        y={y + 34}
        width={390}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
