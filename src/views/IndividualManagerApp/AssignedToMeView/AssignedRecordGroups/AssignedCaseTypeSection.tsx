import { NavLinkList } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { StatusDot } from "@/components/caseStatuses/StatusDot/StatusDot";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { CaseTypeRecordGroup } from "@/views/IndividualManagerApp/groupRecordsByCaseType/groupRecordsByCaseType";
import type { NavLinkProps } from "@avandar/ui";
import type { ReactNode } from "react";

type Props = {
  group: CaseTypeRecordGroup;
  concept: Concept.T | undefined;
  statusesById: ReadonlyMap<ConceptStatus.Id, ConceptStatus.T>;
};

function _makeRecordLink(options: {
  workspaceSlug: string;
  record: Individual.T;
  statusesById: Props["statusesById"];
}): NavLinkProps & { key: string } {
  const { workspaceSlug, record, statusesById } = options;
  const status = statusesById.get(record.statusId);
  const appLink = AppLinks.individualManagerIndividualView({
    workspaceSlug,
    conceptId: record.conceptId,
    individualId: record.id,
    individualName: record.name,
  });

  return {
    ...appLink,
    label: appLink.label(),
    leftSection: status ? (
      <StatusDot color={status.color} label={status.name} />
    ) : undefined,
  };
}

/**
 * One case type's section in `AssignedRecordGroups`, listing its loaded
 * records with their status dots.
 */
export function AssignedCaseTypeSection({
  group,
  concept,
  statusesById,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();

  return (
    <AppViewSection
      title={concept?.name ?? t`Case type`}
      meta={String(group.records.length)}
    >
      <NavLinkList
        gap="xs"
        links={group.records.map((record) => {
          return _makeRecordLink({
            workspaceSlug: workspace.slug,
            record,
            statusesById,
          });
        })}
      />
    </AppViewSection>
  );
}
