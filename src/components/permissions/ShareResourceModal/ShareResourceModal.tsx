import { ShareResourceModalContent } from "./ShareResourceModalContent";
import { SharingSettingsLoading } from "./SharingSettingsLoading";
import { useShareResourceModalState } from "./useShareResourceModalState/useShareResourceModalState";
import type { ShareResourcePublishing } from "./ShareResourceModal.types";
import type { ResourceType } from "@/clients/permissions/ResourceShareClient";
import type { ReactNode } from "react";

type Props = {
  resourceName: string;
  resourceType: ResourceType;
  resourceId: string;
  /** Only dashboards have a published form; datasets omit this entirely. */
  publishing?: ShareResourcePublishing;
  /**
   * Whether the viewer may write share rows. Defaults to `true` because every
   * caller but the dashboard one only opens this modal for resource admins. A
   * dashboard editor may publish without being allowed to hand out access, so
   * the sharing half renders read-only for them while publishing stays live.
   */
  canManageShares?: boolean;
  onClose: () => void;
};

/**
 * Drive-style share modal body. Renders the four sections of the new
 * layout; `useShareResourceModalState` holds every query, mutation and
 * derived list behind them.
 */
export function ShareResourceModal(props: Readonly<Props>): ReactNode {
  const { resourceType, publishing, canManageShares = true, onClose } = props;
  const state = useShareResourceModalState({
    resourceName: props.resourceName,
    resourceType,
    resourceId: props.resourceId,
    publishing,
  });

  if (state.isLoading) {
    return <SharingSettingsLoading />;
  }

  return (
    <ShareResourceModalContent
      resourceType={resourceType}
      publishing={publishing}
      canManageShares={canManageShares}
      state={state}
      onClose={onClose}
    />
  );
}
