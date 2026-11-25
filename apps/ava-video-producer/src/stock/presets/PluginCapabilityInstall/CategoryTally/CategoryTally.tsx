import { propEq } from "@avandar/utils";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PluginCheckedText } from "../PluginCheckedText";
import { TallyMarks } from "../TallyMarks";
import { CategoryBar } from "./CategoryBar";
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
      <g>
        <PluginCheckedText slotId={`categories.${index}.label`} />
      </g>
      {hasTallies ? (
        <g opacity={motion.reveal(frame, 91)}>
          <g>
            <PluginCheckedText slotId={`categories.${index}.count`} />
          </g>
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
          <TallyMarks
            input={input}
            records={records}
            y={y}
            frame={frame}
            accent={accent}
          />
        </g>
      ) : null}
    </g>
  );
}
