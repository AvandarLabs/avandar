import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getOfflineLedgerTextSlots } from "./getOfflineLedgerTextSlots/getOfflineLedgerTextSlots";
import { LedgerCasing } from "./LedgerCasing";
import { LedgerConnection } from "./LedgerConnection/LedgerConnection";
import { LedgerCopy } from "./LedgerCopy";
import { LedgerEntry } from "./LedgerEntry";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

/** Complete notebook rendering input. */
export type Props = GraphicProps & { input: Input };

/** The page's corner before the corner style scales it. */
const PAGE_CORNER = 3;

const PAGE_RECT = { x: 194, y: 162, width: 572, height: 252 } as const;
const STORAGE_PATH = {
  kind: "path" as const,
  d: "M194 434 h572 v48 h-572 z M200 430 h560",
};

/** Writing continues at a fixed cadence after the connection arc collapses. */
export function OfflineLedger(props: Readonly<Props>): ReactNode {
  const { frame, accent, input } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const slots = getOfflineLedgerTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <LedgerCasing shape={input.deviceShape} accent={accent} />
        <LedgerConnection frame={frame} accent={accent} />
        <StockRect
          {...PAGE_RECT}
          rx={scales.corner(PAGE_CORNER)}
          fill={tokens.color.ground}
          stroke={tokens.color.line}
        />
        <SketchedShape
          shape={STORAGE_PATH}
          profile={tokens.sketch.shape}
          fill={tokens.color.ground}
          stroke={tokens.color.line}
        />
        {input.entries.map((entry, index) => {
          return (
            <LedgerEntry
              key={entry.id}
              entry={entry}
              index={index}
              frame={frame}
              accent={accent}
              input={input}
            />
          );
        })}
        <LedgerCopy frame={frame} input={input} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
