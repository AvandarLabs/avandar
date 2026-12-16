import { where } from "@avandar/utils";
import { useMemo } from "react";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import { ConceptStatusClient } from "@/clients/ontology/ConceptStatusClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppViewHeader } from "@/components/layouts/AppView/AppViewHeader/AppViewHeader";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { SingleIndividualHeaderControls } from "@/views/IndividualManagerApp/SingleIndividualView/SingleIndividualHeaderControls";
import { SingleIndividualViewBody } from "@/views/IndividualManagerApp/SingleIndividualView/SingleIndividualViewBody";
import { useRecordAssigneeChange } from "@/views/IndividualManagerApp/SingleIndividualView/useRecordAssigneeChange/useRecordAssigneeChange";
import { useRecordFields } from "@/views/IndividualManagerApp/SingleIndividualView/useRecordFields/useRecordFields";
import { useRecordStatusChange } from "@/views/IndividualManagerApp/SingleIndividualView/useRecordStatusChange/useRecordStatusChange";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { UserProfile } from "$/models/User/UserProfile";

/** Stands in for the members until they load, one array for every render. */
const EMPTY_MEMBERS: readonly UserProfile.WithRole[] = [];

type Props = {
  concept: Concept.T;
  individual: Individual.T;

  /** A comment to scroll to and highlight, from a copied comment link. */
  highlightedCommentId: string | undefined;
};

type SingleIndividualData = {
  recordFields: ReturnType<typeof useRecordFields>;
  loadedMembers: readonly UserProfile.WithRole[] | undefined;
  isMembersError: boolean;
  canChangeStatus: boolean;
  statusChange: ReturnType<typeof useRecordStatusChange>;
  assignee: ReturnType<typeof useRecordAssigneeChange>;
  sortedStatuses: ConceptStatus.T[] | undefined;
};

function useSingleIndividualData({
  concept,
  individual,
}: {
  concept: Concept.T;
  individual: Individual.T;
}): SingleIndividualData {
  const recordFields = useRecordFields({ concept, individual });
  const [members, isLoadingMembers, membersQuery] =
    WorkspaceClient.useGetUsersForWorkspace({
      workspaceId: individual.workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const [statuses] = ConceptStatusClient.useGetAll(
    where("concept_id", "eq", concept.id),
  );
  const canChangeStatus = useHasPermission("case_records__can_edit_record");
  const statusChange = useRecordStatusChange(individual);
  const assignee = useRecordAssigneeChange(individual);
  const sortedStatuses = useMemo(() => {
    return statuses ? ConceptStatus.sortByPosition(statuses) : undefined;
  }, [statuses]);
  const loadedMembers = isLoadingMembers
    ? undefined
    : (members ?? EMPTY_MEMBERS);

  return {
    recordFields,
    loadedMembers,
    isMembersError: membersQuery.isError,
    canChangeStatus,
    statusChange,
    assignee,
    sortedStatuses,
  };
}

/**
 * A case's record page: its name, status, and case type in the header band,
 * its fields and record facts in a fixed band above the activity, and the
 * activity feed and composer in the scrolling region under that band.
 *
 * The fields are read through the case type's concept view, so they show the
 * values the Data Explorer and chat see. The status control is a menu for a
 * Case Records editor and a badge for everyone else. A change saves at once
 * and refreshes every view that shows the record's status, this page's loader
 * included. The assignee control follows the status control and is a menu of
 * the workspace's members for the same editors, and plain text for everyone
 * else.
 */
export function SingleIndividualView({
  concept,
  individual,
  highlightedCommentId,
}: Props): JSX.Element {
  const data = useSingleIndividualData({ concept, individual });
  const loadError = data.recordFields.isLoadError
    ? {
        isRetrying: data.recordFields.isRetrying,
        onRetry: data.recordFields.retry,
      }
    : undefined;

  return (
    <AppView>
      <AppViewHeader
        title={individual.name}
        titleAccessory={
          <SingleIndividualHeaderControls
            sortedStatuses={data.sortedStatuses}
            displayedStatusId={data.statusChange.displayedStatusId}
            isSavingStatus={data.statusChange.isSaving}
            onChangeStatus={data.statusChange.changeStatus}
            members={data.loadedMembers}
            isMembersError={data.isMembersError}
            displayedAssigneeId={data.assignee.displayedAssigneeId}
            isSavingAssignee={data.assignee.isSaving}
            onChangeAssignee={data.assignee.changeAssignee}
            canEdit={data.canChangeStatus}
          />
        }
        facts={[concept.name]}
      />
      <SingleIndividualViewBody
        individual={individual}
        rows={data.recordFields.rows}
        loadError={loadError}
        members={data.loadedMembers}
        highlightedCommentId={highlightedCommentId}
      />
    </AppView>
  );
}
