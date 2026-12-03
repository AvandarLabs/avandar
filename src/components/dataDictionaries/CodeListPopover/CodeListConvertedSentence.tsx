import { Trans } from "@lingui/react/macro";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { ReactNode } from "react";

type Props = {
  codes: ColumnCodes.T;
};

/** What a conversion did, and which entry it came from. */
export function CodeListConvertedSentence({
  codes,
}: Readonly<Props>): ReactNode {
  const { dictionaryName, entryName } = codes;
  // A converted column's `direction` is the side it holds now.
  const holdsLabels = codes.direction === "encode";
  if (codes.isSourceDeleted) {
    return holdsLabels ? (
      <Trans>
        The values were converted to these target values. The dictionary entry
        they came from was deleted.
      </Trans>
    ) : (
      <Trans>
        The values were converted to these source values. The dictionary entry
        they came from was deleted.
      </Trans>
    );
  }
  return holdsLabels ? (
    <Trans>
      From {dictionaryName} › {entryName}. The values were converted to these
      target values.
    </Trans>
  ) : (
    <Trans>
      From {dictionaryName} › {entryName}. The values were converted to these
      source values.
    </Trans>
  );
}
