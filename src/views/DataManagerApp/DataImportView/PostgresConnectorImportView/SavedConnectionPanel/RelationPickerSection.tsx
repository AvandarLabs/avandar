import { Select } from "@avandar/ui";
import { makeBucketMap } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { PostgresRelationId } from "$/connectors/postgres/PostgresRelationId/PostgresRelationId";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";

type RelationOptionGroup = {
  group: string;
  items: Array<{ value: string; label: string }>;
};

type Props = {
  relations: readonly ConnectorRelation[];
  selectedRelationId: string | undefined;
  onSelectRelation: (relationId: string) => void;
};

/**
 * Groups relations by schema for the grouped `Select`, since real databases
 * hold hundreds of tables across many schemas.
 */
function _buildRelationOptions(
  relations: readonly ConnectorRelation[] = [],
): RelationOptionGroup[] {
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

/**
 * Schema-grouped table/view selector (or empty-database notice) rendered by
 * `SavedConnectionPanel` once a database's relations have loaded.
 */
export function RelationPickerSection({
  relations,
  selectedRelationId,
  onSelectRelation,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  if (relations.length === 0) {
    return (
      <Text size="sm" c="dimmed" maw="65ch">
        <Trans>
          No tables or views were found in this database. Check that the
          database user has permission to read the schemas you want to import.
        </Trans>
      </Text>
    );
  }

  return (
    <Select
      maw="34rem"
      label={t`Table or view to import`}
      placeholder={t`Search tables and views`}
      searchable
      data={_buildRelationOptions(relations)}
      value={selectedRelationId ?? null}
      onChange={(value) => {
        if (value !== null) {
          onSelectRelation(value);
        }
      }}
    />
  );
}
