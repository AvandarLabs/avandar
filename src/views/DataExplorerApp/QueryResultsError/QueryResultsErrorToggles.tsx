import { Trans } from "@lingui/react/macro";
import { Anchor, Group } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isDetailsOpen: boolean;
  onToggleDetails: () => void;
  hasSql: boolean;
  isSqlOpen: boolean;
  onToggleSql: () => void;
};

/** Disclosure toggles for error details and SQL in QueryResultsError. */
export function QueryResultsErrorToggles({
  isDetailsOpen,
  onToggleDetails,
  hasSql,
  isSqlOpen,
  onToggleSql,
}: Props): ReactNode {
  return (
    <Group gap="md">
      <Anchor
        component="button"
        type="button"
        size="sm"
        aria-expanded={isDetailsOpen}
        onClick={onToggleDetails}
      >
        {isDetailsOpen ? (
          <Trans>Hide details</Trans>
        ) : (
          <Trans>Show details</Trans>
        )}
      </Anchor>
      {hasSql ? (
        <Anchor
          component="button"
          type="button"
          size="sm"
          aria-expanded={isSqlOpen}
          onClick={onToggleSql}
        >
          {isSqlOpen ? <Trans>Hide SQL</Trans> : <Trans>Show SQL</Trans>}
        </Anchor>
      ) : null}
    </Group>
  );
}
