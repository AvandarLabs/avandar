import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheLiteral } from "../CacheLiteral";
import { type Props as CacheStoredEntrySharedProps } from "./CacheStoredEntryShared.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = Pick<CacheStoredEntrySharedProps, "input" | "accent"> & {
  shelf: TextFitContainer;
};

/** The entry's key over the label of the result it holds. */
export function StoredEntryLabel({
  input,
  accent,
  shelf,
}: Readonly<Props>): ReactNode {
  const { box } = GraphicThemeHooks.useGraphicTokens().sketch;
  return (
    <>
      <CacheLiteral
        slotId="request.key.stored"
        fieldPath={["request", "key"]}
        container={shelf}
        value={input.request.key}
        x={430}
        y={245}
        color={accent}
      />
      <FitText
        fit={{
          slotId: "stored.resultLabel",
          fieldPath: ["result", "label"],
          container: shelf,
          unsupportedGeometry: box.roughness ? "rough-box" : undefined,
        }}
        text={input.result.label}
        x={430}
        y={275}
        width={450}
        fontSize={16}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
      />
    </>
  );
}
