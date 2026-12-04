import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { AccordionChevron } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresHeaderAction/AccordionChevron/AccordionChevron";

type Props = {
  hasActiveConnection: boolean;
  isExpanded: boolean;
  panelId: string;
  onTogglePanel: () => void;
};

/**
 * Header disclosure button rendered by `PostgresHeaderAction` when no saved
 * databases exist in the workspace yet.
 */
export function EmptyDatabaseToggleAction({
  hasActiveConnection,
  isExpanded,
  panelId,
  onTogglePanel,
}: Readonly<Props>): JSX.Element {
  return (
    <Button
      variant={isExpanded ? "subtle" : "default"}
      color={isExpanded ? "neutral" : undefined}
      size="compact-sm"
      rightSection={<AccordionChevron size={14} isExpanded={isExpanded} />}
      aria-expanded={isExpanded}
      aria-controls={panelId}
      onClick={onTogglePanel}
    >
      {isExpanded ? (
        <Trans>Collapse</Trans>
      ) : hasActiveConnection ? (
        <Trans>Expand</Trans>
      ) : (
        <Trans>Connect to a database</Trans>
      )}
    </Button>
  );
}
