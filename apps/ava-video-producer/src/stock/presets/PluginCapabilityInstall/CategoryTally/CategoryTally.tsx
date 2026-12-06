import { propEq } from "@avandar/utils";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TallyMarks } from "../TallyMarks";
import { CategoryBar } from "./CategoryBar";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  category: Input["categories"][number];
  index: number;
  frame: number;
  accent: string;
  hasTallies: boolean;
};
/** Category membership derives bars and one visible mark for each source ID. */
export function CategoryTally(props: Readonly<Props>): ReactNode {
  const { input, category, index, frame, accent, hasTallies } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const records = input.records.filter(propEq("categoryId", category.id));
  const y = 432 + index * 46;
  return (
    <g
      key={category.id}
      data-tally-category={category.id}
      data-category-count={hasTallies ? records.length : undefined}
    >
      <LabelSlots
        fits={_createCategoryLabelFits(index)}
        labels={[[category.label, 500, y + 4, 245, 12, 2]]}
      />
      {hasTallies ? (
        <g opacity={motion.reveal(frame, 91)}>
          <LabelSlots
            fits={_createCountFits(index)}
            labels={[[String(records.length), 910, y + 4, 35, 14, 1]]}
          />
          <SketchedShape
            shape={{ kind: "path", d: `M760 ${y + 12} H895` }}
            profile={tokens.sketch.shape}
            stroke={tokens.color.line}
          />
          <CategoryBar
            categoryId={category.id}
            count={records.length}
            y={y}
            frame={frame}
            accent={accent}
          />
          <TallyMarks {...{ input, records, y, frame, accent }} />
        </g>
      ) : null}
    </g>
  );
}

function _createCategoryLabelFits(index: number): TextFitHint[] {
  return [
    {
      slotId: `categories.${index}.label`,
      fieldPath: ["categories", index, "label"],
    },
  ];
}

function _createCountFits(index: number): TextFitHint[] {
  return [{ slotId: `categories.${index}.count`, fieldPath: ["records"] }];
}
