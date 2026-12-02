import { Callout } from "@avandar/ui";
import { makeBucketMap } from "@avandar/utils";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Loader,
  Select,
  Stack,
  Text,
  Tooltip,
  type BoxProps,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconChevronDown,
  IconDatabase,
} from "@tabler/icons-react";
import { clsx } from "clsx";
import { useId, useState } from "react";
import { PostgresRelationId } from "$/connectors/postgres/PostgresRelationId/PostgresRelationId";
import { ConnectorRow } from "@/views/DataManagerApp/DataImportView/ConnectorRow/ConnectorRow";
import { DatasetImportForm } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm";
import { formatSavedConnectionLabel } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/formatSavedConnectionLabel";
import { PostgresConnectionForm } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorImportView.module.css";
import { useLoadPostgresTable } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  PostgresConnectionFormValues,
  PostgresTableLoad,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";

type Props = BoxProps & {
  /**
   * When set, this callback is invoked with the newly saved dataset instead
   * of the default navigation to the dataset detail page.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

type RelationOptionGroup = {
  group: string;
  items: Array<{ value: string; label: string }>;
};

const NEW_DATABASE_VALUE = "new" as const;

const EMPTY_FORM_VALUES: PostgresConnectionFormValues = {
  name: "",
  host: "",
  port: 5432,
  databaseName: "",
  username: "",
  password: "",
  sslMode: "require",
};

/**
 * Groups relations by schema for Mantine's grouped `Select`, since real
 * databases hold hundreds of tables across many schemas.
 */
function _buildRelationOptions(
  relations: readonly ConnectorRelation[] | undefined,
): RelationOptionGroup[] {
  const relationsBySchema = makeBucketMap(relations ?? [], {
    keyFn: (relation) => {
      return (
        PostgresRelationId.splitRelationId(relation.relationId)?.schemaName ??
        ""
      );
    },
    valueFn: (relation) => {
      return { value: relation.relationId, label: relation.label };
    },
  });
  return [...relationsBySchema.entries()].map(([group, items]) => {
    return { group, items };
  });
}

type SavedConnectionPanelProps = {
  load: PostgresTableLoad;
  relationOptions: RelationOptionGroup[];
};

/**
 * The table/view picker, loading indicators, and error notice shown inside the
 * Postgres accordion once a database is connected.
 */
function SavedConnectionPanel({
  load,
  relationOptions,
}: Readonly<SavedConnectionPanelProps>): JSX.Element {
  const { t } = useLingui();

  return (
    <Stack gap="sm">
      {load.isLoadingRelations ? (
        <Group gap="xs">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">
            <Trans>Loading tables and views...</Trans>
          </Text>
        </Group>
      ) : null}

      {/* A saved connection has no form to show this inside of, so a listing
          or preview failure needs its own surface here. */}
      {load.connectionError ? (
        <Callout.Error
          title={load.connectionError.title}
          titleOrder={3}
          titleSize="sm"
          message={load.connectionError.message}
          messageSize="sm"
          icon={<IconAlertCircle size={18} aria-hidden />}
        />
      ) : null}

      {load.relations !== undefined ? (
        load.relations.length > 0 ? (
          <Select
            className={css.relationSelect}
            label={t`Table or view to import`}
            placeholder={t`Search tables and views`}
            searchable
            data={relationOptions}
            value={load.selectedRelationId ?? null}
            onChange={(value) => {
              if (value !== null) {
                load.onSelectRelation(value);
              }
            }}
          />
        ) : (
          <Text size="sm" c="dimmed" maw="65ch">
            <Trans>
              No tables or views were found in this database. Check that the
              database user has permission to read the schemas you want to
              import.
            </Trans>
          </Text>
        )
      ) : null}

      {load.isLoadingPreview ? (
        <Group gap="xs">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">
            <Trans>Loading preview...</Trans>
          </Text>
        </Group>
      ) : null}
    </Stack>
  );
}

type HeaderActionProps = {
  isLoadingSavedConnections: boolean;
  hasSavedConnections: boolean;
  hasActiveConnection: boolean;
  isExpanded: boolean;
  panelId: string;
  savedConnections: PostgresTableLoad["savedConnections"];
  selectedConnectionId: PostgresTableLoad["selectedConnectionId"];
  onPickConnection: (value: string | null) => void;
  onToggleSavedPanel: () => void;
  onToggleWithoutSavedConnections: () => void;
};

/**
 * The trailing header control for the Postgres connector row: a "Connect to a
 * database" / "Collapse" toggle when no databases are saved yet, or the saved
 * database picker paired with a collapse button once any exist.
 */
function PostgresHeaderAction({
  isLoadingSavedConnections,
  hasSavedConnections,
  hasActiveConnection,
  isExpanded,
  panelId,
  savedConnections,
  selectedConnectionId,
  onPickConnection,
  onToggleSavedPanel,
  onToggleWithoutSavedConnections,
}: Readonly<HeaderActionProps>): JSX.Element {
  const { t } = useLingui();
  const chevronClassName = clsx(css.chevron, isExpanded && css.chevronOpen);

  if (isLoadingSavedConnections) {
    return <Loader size="xs" />;
  }

  if (hasSavedConnections) {
    return (
      <Group gap="xs" wrap="nowrap">
        <Select
          size="xs"
          className={css.connectionPicker}
          aria-label={t`Database`}
          allowDeselect={false}
          data={[
            ...(savedConnections ?? []).map((details) => {
              return {
                value: details.connection.id,
                label: formatSavedConnectionLabel(details),
              };
            }),
            { value: NEW_DATABASE_VALUE, label: t`+ New database` },
          ]}
          value={selectedConnectionId ?? null}
          onChange={onPickConnection}
        />
        <Tooltip label={isExpanded ? t`Collapse` : t`Expand`}>
          <ActionIcon
            variant="subtle"
            color="neutral"
            size="sm"
            aria-expanded={isExpanded}
            aria-controls={panelId}
            aria-label={isExpanded ? t`Collapse Postgres` : t`Expand Postgres`}
            onClick={onToggleSavedPanel}
          >
            <IconChevronDown
              size={16}
              stroke={1.75}
              aria-hidden
              className={chevronClassName}
            />
          </ActionIcon>
        </Tooltip>
      </Group>
    );
  }

  return (
    <Button
      variant={isExpanded ? "subtle" : "default"}
      color={isExpanded ? "neutral" : undefined}
      size="compact-sm"
      rightSection={
        <IconChevronDown
          size={14}
          stroke={1.75}
          aria-hidden
          className={chevronClassName}
        />
      }
      aria-expanded={isExpanded}
      aria-controls={panelId}
      onClick={onToggleWithoutSavedConnections}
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

/**
 * Postgres connector accordion plus the dataset import form after a table or
 * view is sniffed.
 *
 * Starts collapsed with a "Connect to a database" toggle when no databases are
 * saved yet, expands inline into the connection form, and folds back via the
 * header toggle or form cancel button. Once a database is saved, the header
 * holds the database picker alongside a collapse toggle.
 */
export function PostgresConnectorImportView({
  onSaveSuccess,
  ...props
}: Props): JSX.Element {
  const panelId = useId();
  const load = useLoadPostgresTable();
  const [formValues, setFormValues] =
    useState<PostgresConnectionFormValues>(EMPTY_FORM_VALUES);
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [lastSavedConnectionId, setLastSavedConnectionId] = useState<
    DatabaseConnection.Id | undefined
  >();

  const hasSavedConnections = (load.savedConnections?.length ?? 0) > 0;
  const showForm = load.selectedConnectionId === NEW_DATABASE_VALUE;
  const hasActiveConnection =
    load.selectedConnectionId !== undefined &&
    load.selectedConnectionId !== NEW_DATABASE_VALUE;
  const isExpanded =
    !load.isLoadingSavedConnections &&
    !isPanelCollapsed &&
    (showForm || hasSavedConnections || hasActiveConnection);

  const onToggleWithoutSavedConnections = () => {
    if (isExpanded) {
      if (showForm) {
        load.onClearSelection();
      } else {
        setIsPanelCollapsed(true);
      }
      return;
    }
    setIsPanelCollapsed(false);
    if (!hasActiveConnection) {
      load.onSelectConnection(NEW_DATABASE_VALUE);
    }
  };

  const onCancelConnectionForm = () => {
    if (hasSavedConnections) {
      const fallbackId =
        lastSavedConnectionId ?? load.savedConnections?.[0]?.connection.id;
      setIsPanelCollapsed(false);
      if (fallbackId) {
        load.onSelectConnection(fallbackId);
        return;
      }
    }
    load.onClearSelection();
  };

  const onPickConnection = (value: string | null) => {
    if (value === null) {
      return;
    }
    if (
      value === NEW_DATABASE_VALUE &&
      load.selectedConnectionId !== undefined &&
      load.selectedConnectionId !== NEW_DATABASE_VALUE
    ) {
      setLastSavedConnectionId(load.selectedConnectionId);
    } else if (value !== NEW_DATABASE_VALUE) {
      setLastSavedConnectionId(value as DatabaseConnection.Id);
    }
    setIsPanelCollapsed(false);
    setFormValues(EMPTY_FORM_VALUES);
    load.onSelectConnection(
      value === NEW_DATABASE_VALUE
        ? NEW_DATABASE_VALUE
        : (value as DatabaseConnection.Id),
    );
  };

  const connectorStatus =
    !load.isLoadingSavedConnections && hasSavedConnections ? (
      <Plural
        value={load.savedConnections?.length ?? 0}
        one="# saved database available"
        other="# saved databases available"
      />
    ) : (
      <Trans>
        Import a table or view from a database your organization runs
      </Trans>
    );

  const relationOptions = _buildRelationOptions(load.relations);

  return (
    <Box {...props}>
      <Stack gap="xl">
        <ConnectorRow
          icon={<IconDatabase size={20} stroke={1.6} aria-hidden />}
          name={<Trans>Postgres</Trans>}
          status={connectorStatus}
          action={
            <PostgresHeaderAction
              isLoadingSavedConnections={load.isLoadingSavedConnections}
              hasSavedConnections={hasSavedConnections}
              hasActiveConnection={hasActiveConnection}
              isExpanded={isExpanded}
              panelId={panelId}
              savedConnections={load.savedConnections}
              selectedConnectionId={load.selectedConnectionId}
              onPickConnection={onPickConnection}
              onToggleSavedPanel={() => {
                setIsPanelCollapsed((collapsed) => {
                  return !collapsed;
                });
              }}
              onToggleWithoutSavedConnections={onToggleWithoutSavedConnections}
            />
          }
          isExpanded={isExpanded}
          panelId={panelId}
        >
          {showForm ? (
            <PostgresConnectionForm
              formValues={formValues}
              onFormValuesChange={setFormValues}
              connectionError={load.connectionError}
              isTestingConnection={load.isTestingConnection}
              onSubmit={() => {
                load.onSubmitConnectionForm(formValues);
              }}
              onCancel={onCancelConnectionForm}
            />
          ) : (
            <SavedConnectionPanel
              load={load}
              relationOptions={relationOptions}
            />
          )}
        </ConnectorRow>

        {load.previewRows && load.dataSourceMetadata ? (
          <DatasetImportForm
            key={load.dataSourceMetadata.datasetLoadResult.datasetId}
            initialDatasetName={
              load.dataSourceMetadata.datasetLoadResult.tableName
            }
            rows={load.previewRows}
            dataSourceMetadata={load.dataSourceMetadata}
            parseOptions={load.dataSourceMetadata.parseOptions}
            onSaveSuccess={onSaveSuccess}
            onDataSourceMetadataChange={(metadata) => {
              if (metadata.sourceType !== "postgres_table") {
                return;
              }
              load.setDataSourceMetadata(metadata);
            }}
            isProcessing={load.isLoadingPostgresTable}
            onRequestDataReparse={load.onRequestDataReparse}
          />
        ) : null}
      </Stack>
    </Box>
  );
}
