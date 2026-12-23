import { propEq } from "@avandar/utils";
import { SketchedShape } from "../../primitives/SketchedShape";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
};

/** Early reach marks retain the authored first requested resource. */
export function LockReaches({
  input,
  tokens,
  atomic,
}: Readonly<Props>): ReactNode {
  return input.operations.map((operation, index) => {
    const resourceIndex = input.resources.findIndex(
      propEq("id", operation.requestedIds[0]),
    );
    return (
      <g key={operation.id} data-reach={operation.id}>
        <SketchedShape
          shape={{
            kind: "path",
            d: `M300 ${205 + index * 200} L${560 + resourceIndex * 260} 145`,
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.highlight}
          strokeDasharray={atomic.dash.boundary.join(" ")}
          opacity={atomic.opacity["65"]}
        />
      </g>
    );
  });
}
