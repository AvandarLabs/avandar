import { Trans } from "@lingui/react/macro";
import { Button, Loader } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isLoading: boolean;
  isAuthenticated: boolean;
  onPickSheet: () => void;
  onConnect: () => void;
};

/** Right-side action control for the Google Sheets connector row. */
export function GoogleSheetsConnectorAction({
  isLoading,
  isAuthenticated,
  onPickSheet,
  onConnect,
}: Props): ReactNode {
  if (isLoading) {
    return <Loader size="xs" />;
  }
  if (isAuthenticated) {
    return (
      <Button variant="default" size="compact-sm" onClick={onPickSheet}>
        <Trans>Pick a sheet</Trans>
      </Button>
    );
  }
  return (
    <Button size="compact-sm" onClick={onConnect}>
      <Trans>Connect</Trans>
    </Button>
  );
}
