import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCK_GRID } from "./lockLayout.constants";
import { LockLiteral } from "./LockLiteral";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  operation: Input["operations"][number];
  index: number;
};

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** From the upper edge of a strip to the first line, and on to the next. */
const LINES = { first: 100, next: 26 };

/** The muted text color, unless it is lost or louder than usual text. */
function useQuietInk(): string | undefined {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground,
      background: color.ground,
    });
  };
  const contrast = getContrast(color.textMuted);
  const isQuiet =
    contrast >= READABLE && contrast <= getContrast(text.graphic.data.color);
  return isQuiet ? color.textMuted : undefined;
}

/** The order an operation first asked in, which stays after its tiles sort. */
export function LockOriginalOrder({
  operation: { requestedIds },
  index,
}: Readonly<Props>): ReactNode {
  const color = useQuietInk();
  const { names, top, row } = LOCK_GRID;
  return (
    <g data-original-order={requestedIds.join(",")}>
      {requestedIds.map((resourceId, requestIndex) => {
        return (
          <LockLiteral
            key={resourceId}
            value={resourceId}
            x={names}
            y={top + index * row + LINES.first + requestIndex * LINES.next}
            color={color}
            fit={{
              slotId: `operations.${index}.original.${requestIndex}`,
              fieldPath: ["operations", index, "requestedIds", requestIndex],
            }}
          />
        );
      })}
    </g>
  );
}
