import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionActors } from "./AttributionActors/AttributionActors";
import { AttributionEvent } from "./AttributionEvent";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./ActorAttributionSplit.schema";
import type { ReactNode } from "react";

const COPY_FITS = [
  { slotId: "copy.ledger", fieldPath: ["copy", "ledger"] },
  { slotId: "copy.shared", fieldPath: ["copy", "shared"] },
  { slotId: "copy.individual", fieldPath: ["copy", "individual"] },
  { slotId: "copy.choice", fieldPath: ["copy", "choice"] },
  { slotId: "copy.historyLimit", fieldPath: ["copy", "historyLimit"] },
  { slotId: "copy.example", fieldPath: ["copy", "example"] },
] as const;
const LEDGER = { x: 555, y: 110, width: 360, height: 365 };

/** Frame-driven account-attribution scene. */
export type Props = GraphicProps & { input: Input };

function _getLedgerContainer(
  radius: number,
  dataFontId: VideoFontId,
): TextFitContainer | undefined {
  if (VIDEO_FONT_REGISTRY[dataFontId].source !== "curated") {
    return undefined;
  }
  return {
    left: LEDGER.x,
    top: LEDGER.y,
    width: LEDGER.width,
    height: LEDGER.height,
    radius,
    stroke: 0.5, // Half the ledger's implicit one-unit stroke.
  };
}

/** Keeps historical shared-account records intact after account separation. */
export function ActorAttributionSplit({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.card);
  const ledger = _getLedgerContainer(radius, tokens.text.graphic.data.fontId);
  return (
    <g>
      <LabelSlots
        fits={COPY_FITS}
        labels={[
          [input.copy.ledger, 555, 42, 350, 14, 4],
          [input.copy.shared, 45, 40, 430, 14, 3],
          [input.copy.individual, 45, 100, 430, 14, 3],
          [input.copy.choice, 45, 449, 440, 12, 3],
          [input.copy.historyLimit, 555, 500, 350, 14, 4],
          [input.copy.example, 45, 575, 870, 12, 2],
        ]}
      />
      <StockRect
        {...LEDGER}
        rx={radius}
        fill="none"
        stroke={tokens.color.line}
      />
      <AttributionActors frame={frame} input={input} accent={accent} />
      {input.events.map((event, index) => {
        return (
          <AttributionEvent
            key={event.id}
            frame={frame}
            input={input}
            event={event}
            index={index}
            accent={accent}
            ledger={ledger}
          />
        );
      })}
    </g>
  );
}
