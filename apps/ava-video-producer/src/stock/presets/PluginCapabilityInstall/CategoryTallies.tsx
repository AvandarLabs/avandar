import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CategoryTally } from "./CategoryTally/CategoryTally";
import { PluginCheckedText } from "./PluginCheckedText";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Each retained row becomes one tally on the same eight-record ruler. */
export function CategoryTallies({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const hasTallies = input.installation.choice === "install" && frame >= 91;
  return (
    <g>
      {hasTallies ? (
        <g opacity={motion.reveal(frame, 91)}>
          <g>
            <PluginCheckedText slotId="copy.result" />
          </g>
        </g>
      ) : null}
      {input.categories.map((category, index) => {
        return (
          <CategoryTally
            key={category.id}
            input={input}
            category={category}
            index={index}
            frame={frame}
            accent={accent}
            hasTallies={hasTallies}
          />
        );
      })}
    </g>
  );
}
