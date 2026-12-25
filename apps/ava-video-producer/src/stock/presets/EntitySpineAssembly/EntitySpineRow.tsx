import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntitySpineRowWords } from "./EntitySpineRowWords";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof EntitySpineRowWords> & { accent: string };

/** The one row of a place, with its name and its ID. */
export function EntitySpineRow({
  accent,
  ...words
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { left: x, top: y, width, height, radius } = words.container;
  return (
    <>
      <SteadyRect
        data-spine-body={words.entity.id}
        {...{ x, y, width, height, strokeWidth }}
        rx={radius}
        fill={color.surface}
        stroke={accent}
      />
      <EntitySpineRowWords {...words} />
    </>
  );
}
