import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PocketCheckedLabel } from "../PocketCheckedLabel";
import { ResponseStroke } from "./ResponseStroke";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Response lines are literal authored content whose quantity owns the writing
 * strokes.
 */
export function ResponseWriting({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {input.showLabels ? (
        <>
          <PocketCheckedLabel slotId="response.label" color={accent} />
          {input.response.lines.map((text, index) => {
            const slotId = `response.lines.${index}`;
            return (
              <PocketCheckedLabel
                key={`${378 + index * 34}:${text}`}
                slotId={slotId}
                color={tokens.color.text}
              />
            );
          })}
        </>
      ) : (
        input.response.lines.map((_, index) => {
          // prettier-ignore
          // This branch draws fixed decorative stroke slots,
          // not the response-line data. Only the slot index
          // determines its geometry.
          // react-doctor-disable-next-line no-array-index-as-key
          return <ResponseStroke key={index} index={index} accent={accent} />;
        })
      )}
    </g>
  );
}
