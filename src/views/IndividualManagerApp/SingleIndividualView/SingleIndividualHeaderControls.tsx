import { Group } from "@mantine/core";
import { RecordAssigneeControl } from "@/views/IndividualManagerApp/SingleIndividualView/RecordAssigneeControl/RecordAssigneeControl";
import { RecordStatusControl } from "@/views/IndividualManagerApp/SingleIndividualView/RecordStatusControl/RecordStatusControl";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { ReactNode } from "react";

type Props = {
  sortedStatuses: readonly ConceptStatus.T[] | undefined;
  displayedStatusId: ConceptStatus.Id;
  isSavingStatus: boolean;
  onChangeStatus: (statusId: ConceptStatus.Id) => void;
  members: readonly UserProfile.WithRole[] | undefined;
  isMembersError: boolean;
  displayedAssigneeId: string | undefined;
  isSavingAssignee: boolean;
  onChangeAssignee: (userId: User.Id | undefined) => void;
  canEdit: boolean;
};

/**
 * Status and assignee controls rendered beside the title in
 * `SingleIndividualView`.
 */
export function SingleIndividualHeaderControls({
  sortedStatuses,
  displayedStatusId,
  isSavingStatus,
  onChangeStatus,
  members,
  isMembersError,
  displayedAssigneeId,
  isSavingAssignee,
  onChangeAssignee,
  canEdit,
}: Readonly<Props>): ReactNode {
  return (
    <Group gap="xs" wrap="nowrap">
      {sortedStatuses ? (
        <RecordStatusControl
          statuses={sortedStatuses}
          currentStatusId={displayedStatusId}
          canEdit={canEdit}
          isSaving={isSavingStatus}
          onChange={onChangeStatus}
        />
      ) : null}
      <RecordAssigneeControl
        members={members}
        isMembersError={isMembersError}
        assigneeId={displayedAssigneeId}
        canEdit={canEdit}
        isSaving={isSavingAssignee}
        onChange={onChangeAssignee}
      />
    </Group>
  );
}
