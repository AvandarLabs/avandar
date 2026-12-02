import { Trans, useLingui } from "@lingui/react/macro";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { ReactNode } from "react";

type Props = {
  codes: ColumnCodes.T;
};

/** The version a pinned conversion was given, and the current one. */
export function CodeListPinnedSentence({ codes }: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const appliedVersion = i18n.number(codes.appliedDictionaryVersion);
  const current = codes.currentDictionaryVersion;
  if (current !== undefined && current > codes.appliedDictionaryVersion) {
    const currentVersion = i18n.number(current);
    return (
      <Trans>
        Converted with version {appliedVersion} of the dictionary. The
        dictionary is now at version {currentVersion}.
      </Trans>
    );
  }
  return (
    <Trans>Converted with version {appliedVersion} of the dictionary.</Trans>
  );
}
