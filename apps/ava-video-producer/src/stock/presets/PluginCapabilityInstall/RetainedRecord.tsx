import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  index: number;
  input: Input;
  accent: string;
};
function _createRecordIdFits({
  index,
  container,
}: Readonly<{
  index: number;
  container: TextFitHint["container"];
}>): TextFitHint[] {
  return [
    {
      slotId: `records.${index}.id`,
      fieldPath: ["records", index, "id"],
      container,
    },
  ];
}

function _createCategoryFits({
  index,
  categoryIndex,
  container,
}: Readonly<{
  index: number;
  categoryIndex: number;
  container: TextFitHint["container"];
}>): TextFitHint[] {
  return [
    {
      slotId: `records.${index}.categoryLabel`,
      fieldPath: ["categories", categoryIndex, "label"],
      container,
    },
  ];
}

/** Original record identity and category stay together in a fixed strip row. */
export function RetainedRecord(props: Readonly<Props>): ReactNode {
  const { record, index, input, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const y = 153 + index * 48;
  const categoryIndex = input.categories.findIndex(
    propEq("id", record.categoryId),
  );
  const category = input.categories[categoryIndex];
  const radius = scales.corner(5);
  const container = {
    left: 45,
    top: y,
    width: 420,
    height: 47,
    radius,
    stroke: 0.5,
  };
  return (
    <g data-source-record={record.id} data-source-category={record.categoryId}>
      <StockRect
        x={45}
        y={y}
        width={420}
        height={47}
        rx={radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <circle cx={53} cy={y + 14} r={3} fill={accent} />
      {input.showRecordIds ? (
        <LabelSlots
          fits={_createRecordIdFits({ index, container })}
          labels={[[record.id, 63, y + 12, 180, 12, 3]]}
        />
      ) : null}
      <LabelSlots
        fits={_createCategoryFits({ index, categoryIndex, container })}
        labels={[[category.label, 250, y + 12, 205, 12, 3]]}
      />
    </g>
  );
}
