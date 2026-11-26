import { ObservationFieldCheckRow } from "./ObservationFieldCheckRow";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the checked field-check index, label, and value entries. */
export function ObservationFieldCheckValues({
  input,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.fieldChecks.map((check, index) => {
        return (
          <ObservationFieldCheckRow
            key={check.id}
            index={index}
            highlightColor={tokens.color.highlight}
          />
        );
      })}
    </>
  );
}
