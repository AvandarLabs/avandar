import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellLiteralValue } from "./CellLiteralValue";
import { CELL_BEFORE_SPACING } from "./CellNormalizationTextGeometry";
import type { Input } from "./CellNormalization.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  index: number;
  edit: number;
  showWhitespace: boolean;
  accent: string;
};
/** Only explicitly different pairs get an authored replacement and brackets. */
export function CleanupCells(props: Readonly<Props>): ReactNode {
  const { row, index, edit, showWhitespace, accent } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const changed = row.before !== row.after;
  const bounds = { x: 88, y: 22, showWhitespace };
  const spacing = Motion.mix({ t: edit, from: CELL_BEFORE_SPACING, to: 0 });
  const bracketOpacity =
    Math.sin(edit * Math.PI) * atomic.opacity["70"] +
    edit * atomic.opacity["30"];
  return (
    <g>
      <g data-before-cell={row.id}>
        <CellLiteralValue
          {...bounds}
          slotId={`rows.${index}.before`}
          value={row.before}
          opacity={changed ? 1 - edit : 1}
          letterSpacing={spacing}
        />
      </g>
      {changed ? (
        <g data-replacement={row.id} opacity={edit}>
          <CellLiteralValue
            {...bounds}
            slotId={`rows.${index}.after`}
            value={row.after}
            color={accent}
          />
          <g data-edit-bracket={row.id}>
            <SketchedShape
              shape={{ kind: "path", d: "M80 6h-5v26h5M468 6h5v26h-5" }}
              profile={tokens.sketch.shape}
              fill="none"
              stroke={accent}
              opacity={bracketOpacity}
            />
          </g>
        </g>
      ) : undefined}
    </g>
  );
}
