import { propEq } from "@avandar/utils";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SharedWorkshopCheckedLabel } from "./SharedWorkshopCheckedLabel";
import type { Input } from "./SharedWorkshopBooking.schema";
import type { ReactNode } from "react";
/** Inputs for WorkshopCaptions. */
type Props = { input: Input };
/** Captions stay outside actor travel, with a guide to the agreed strip row. */
export function WorkshopCaptions({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const hasUnresolved = input.requests.some(propEq("agreedSlotId", null));
  return (
    <g>
      <g>
        <SharedWorkshopCheckedLabel
          slotId="labels.example"
          text={input.labels.example}
        />
        <SharedWorkshopCheckedLabel
          slotId="labels.requested"
          text={input.labels.requested}
        />
        <SharedWorkshopCheckedLabel
          slotId="labels.agreed"
          text={input.labels.agreed}
        />
        {hasUnresolved ? (
          <SharedWorkshopCheckedLabel
            slotId="labels.unresolved"
            text={input.labels.unresolved}
          />
        ) : undefined}
      </g>
      <g data-agreed-caption-guide="">
        <SketchedShape
          shape={{
            kind: "path",
            d: "M330 320 H354 V480 H384 M379 476 L384 480 L379 484",
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.inactive}
          strokeWidth={scales.stroke(tokens.stroke.outline)}
        />
      </g>
    </g>
  );
}
