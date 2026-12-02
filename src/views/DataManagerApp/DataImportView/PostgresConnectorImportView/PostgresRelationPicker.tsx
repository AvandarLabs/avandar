import { makeBucketMap } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Loader, Select, Text } from "@mantine/core";
import { PostgresRelationId } from "$/connectors/postgres/PostgresRelationId/PostgresRelationId";
import type { PostgresConnectionError } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";
import type { ReactNode } from "react";

type Props = {
  relations: ConnectorRelation[] | undefined;
  selectedRelationId: string | undefined;
  isLoadingRelations: boolean;
  isLoadingPreview: boolean;
  connectionError: PostgresConnectionError | undefined;
  onSelectRelation: (relationId: string) => void;
};

function _buildRelationOptions(
  relations: readonly ConnectorRelation[],
): Array<{ group: string; items: Array<{ value: string; label: string }> }> {
  // Mantine's grouped Select shape is `{group, items}[]` so large databases
  // stay scannable by schema.
  const relationsBySchema = makeBucketMap(relations, {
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

/** Schema-grouped table/view picker, inline error, and loading indicators. */
export function PostgresRelationPicker(props: Props): ReactNode {
  const { t } = useLingui();
  const relationOptions = _buildRelationOptions(props.relations ?? []);

  return (
    <>
      {props.isLoadingRelations ? <Loader size="xs" /> : null}
      {/* Surface listing/preview failures for saved connections inline. */}
      {props.connectionError ? (
        <Text size="sm" c="error" role="alert">
          {props.connectionError.message}
        </Text>
      ) : null}
      {props.relations ? (
        <Select
          label={t`Table or view to import`}
          searchable
          data={relationOptions}
          value={props.selectedRelationId ?? null}
          onChange={(value) => {
            if (value !== null) {
              props.onSelectRelation(value);
            }
          }}
        />
      ) : null}
      {props.isLoadingPreview ? <Loader size="xs" /> : null}
    </>
  );
}
