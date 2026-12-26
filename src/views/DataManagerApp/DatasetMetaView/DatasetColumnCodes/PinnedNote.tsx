import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  appliedVersion: number;
  currentVersion: number | undefined;
  canReapply: boolean;
  action?: ReactNode;
};

/**
 * The pinned version, how far behind the dictionary it is, and `action`
 * when it is behind and a pinned column still has a code list to re-pin.
 */
export function PinnedNote({
  appliedVersion,
  currentVersion,
  canReapply,
  action,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const isBehind =
    currentVersion !== undefined && currentVersion > appliedVersion;
  const appliedText = i18n.number(appliedVersion);
  const nowText = i18n.number(currentVersion ?? appliedVersion);
  return (
    <>
      <Trans>Converted this dataset · version {appliedText}</Trans>
      {isBehind ? (
        <Text span display="block" size="xs" fw={500}>
          <Trans>
            Applied version {appliedText}, now version {nowText}
          </Trans>
        </Text>
      ) : null}
      {isBehind && canReapply ? action : null}
    </>
  );
}
