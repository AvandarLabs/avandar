import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PluginCheckedText } from "./PluginCheckedText";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  index: number;
  input: Input;
  accent: string;
};
/** Original record identity and category stay together in a fixed strip row. */
export function RetainedRecord({
  record,
  index,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const y = 153 + index * 48;
  return (
    <g data-source-record={record.id} data-source-category={record.categoryId}>
      <StockRect
        x={45}
        y={y}
        width={420}
        height={47}
        rx={scales.corner(5)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <circle cx={53} cy={y + 14} r={3} fill={accent} />
      {input.showRecordIds ? (
        <g>
          <PluginCheckedText slotId={`records.${index}.id`} />
        </g>
      ) : null}
      <g>
        <PluginCheckedText slotId={`records.${index}.categoryLabel`} />
      </g>
    </g>
  );
}
