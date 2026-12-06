import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

function _getCaptions(input: Input) {
  const sourceX = input.direction === "left-to-right" ? 240 : 720;
  const destinationX = 960 - sourceX;
  return [
    { field: "boundary", x: 480, y: 62, width: 700 },
    { field: "source", x: sourceX, y: 108, width: 350 },
    { field: "destination", x: destinationX, y: 108, width: 350 },
    { field: "retain", x: sourceX, y: 542, width: 350 },
    { field: "share", x: destinationX, y: 542, width: 350 },
    { field: "example", x: 480, y: 580, width: 700 },
  ] as const;
}

/**
 * Source, destination and explicit policy legends retain their authored
 * wording.
 */
export function DisclosureCopy({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const captions = _getCaptions(input);
  return (
    <g>
      {captions.map(({ field, x, y, width }) => {
        return (
          <FitText
            key={field}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
            text={input.copy[field]}
            {...{ x, y, width }}
            fontSize={14}
            maxLines={2}
            anchor="middle"
            normalizeWhitespace
            breakLongWords
            color={tokens.color.textMuted}
          />
        );
      })}
    </g>
  );
}
