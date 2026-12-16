import { Stack } from "@mantine/core";
import { ShareAddMembersSection } from "./ShareAddMembersSection";
import { ShareGeneralAccess } from "./ShareGeneralAccess/ShareGeneralAccess";
import { SharePrincipalList } from "./SharePrincipalList";
import { ShareResourceModalFooter } from "./ShareResourceModalFooter";
import { ShareSummaryLine } from "./ShareSummaryLine/ShareSummaryLine";
import type { ShareResourcePublishing } from "./ShareResourceModal.types";
import type { ShareResourceModalState } from "./useShareResourceModalState/useShareResourceModalState";
import type { ResourceType } from "@/clients/permissions/ResourceShareClient";
import type { ReactNode } from "react";

type Props = {
  resourceType: ResourceType;
  publishing: ShareResourcePublishing | undefined;
  canManageShares: boolean;
  state: ShareResourceModalState;
  onClose: () => void;
};

function _makeOnGeneralAccessChange({
  publishing,
  onChange,
}: Readonly<{
  publishing: ShareResourcePublishing | undefined;
  onChange: ShareResourceModalState["generalAccess"]["onChange"];
}>): ShareResourceModalState["generalAccess"]["onChange"] {
  return (value) => {
    // The dropdown moves the publish target and writes share state; it
    // never writes visibility. The footer button does that.
    publishing?.onGeneralAccessChange(value);
    onChange(value);
  };
}

function _isAddPrincipalDisabled({
  generalAccess,
  canManageShares,
}: Readonly<{
  generalAccess: ShareResourceModalState["generalAccess"];
  canManageShares: boolean;
}>): boolean {
  return (
    generalAccess.displayedValue === "private" ||
    generalAccess.isBusy ||
    !canManageShares
  );
}

/** Loaded body sections for the share resource modal. */
export function ShareResourceModalContent(props: Readonly<Props>): ReactNode {
  const { resourceType, publishing, canManageShares, state, onClose } = props;
  const { generalAccess } = state;

  return (
    <Stack gap="md">
      <ShareGeneralAccess
        resourceType={resourceType}
        value={generalAccess.displayedValue}
        isOwner={generalAccess.isOwner}
        isBusy={generalAccess.isBusy || !canManageShares}
        workspaceShareRole={state.workspaceShareRole}
        isPublicOptionAvailable={publishing !== undefined}
        publicOptionDisabledReason={publishing?.publicOptionDisabledReason}
        onChange={_makeOnGeneralAccessChange({
          publishing,
          onChange: generalAccess.onChange,
        })}
        onWorkspaceRoleChange={generalAccess.onWorkspaceRoleChange}
      />
      <ShareAddMembersSection
        members={state.memberOptions}
        groups={state.groupOptions}
        isAdding={state.isAddingPrincipal}
        isDisabled={_isAddPrincipalDisabled({ generalAccess, canManageShares })}
        onAdd={state.onAddPrincipal}
      />
      <SharePrincipalList
        shares={state.displayShares}
        resourceType={resourceType}
        isReadOnly={!canManageShares}
        onRoleChange={state.onRoleChange}
        onToggleRequiresAppAccess={state.onToggleRequiresAppAccess}
        onRemove={state.onRemoveShare}
      />
      <ShareSummaryLine spans={state.summarySpans} />
      {publishing?.section}
      <ShareResourceModalFooter
        publishingActions={publishing?.actions}
        onClose={onClose}
      />
    </Stack>
  );
}
