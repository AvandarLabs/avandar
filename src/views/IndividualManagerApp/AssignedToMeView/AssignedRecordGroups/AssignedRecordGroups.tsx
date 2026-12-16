import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { AssignedCaseTypeSection } from "@/views/IndividualManagerApp/AssignedToMeView/AssignedRecordGroups/AssignedCaseTypeSection";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { CaseTypeRecordGroup } from "@/views/IndividualManagerApp/groupRecordsByCaseType/groupRecordsByCaseType";
import type { ReactNode } from "react";

type Props = {
  groups: readonly CaseTypeRecordGroup[];
  conceptsById: ReadonlyMap<Concept.Id, Concept.T>;
  statusesById: ReadonlyMap<ConceptStatus.Id, ConceptStatus.T>;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onShowMore: () => unknown;
};

/** One section per case type, then Show more while another page exists. */
export function AssignedRecordGroups({
  groups,
  conceptsById,
  statusesById,
  hasNextPage,
  isFetchingNextPage,
  onShowMore,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xl">
      {groups.map((group) => {
        return (
          <AssignedCaseTypeSection
            key={group.conceptId}
            group={group}
            concept={conceptsById.get(group.conceptId)}
            statusesById={statusesById}
          />
        );
      })}
      {hasNextPage ? (
        <Button
          variant="default"
          size="compact-sm"
          w="fit-content"
          loading={isFetchingNextPage}
          onClick={onShowMore}
        >
          <Trans>Show more</Trans>
        </Button>
      ) : null}
    </Stack>
  );
}
