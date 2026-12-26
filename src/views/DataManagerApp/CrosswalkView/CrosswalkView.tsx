import { useLingui } from "@lingui/react/macro";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { CrosswalkLoadingView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkLoadingView";
import { CrosswalkNoAccess } from "@/views/DataManagerApp/CrosswalkView/CrosswalkNoAccess";
import { NewCrosswalkView } from "@/views/DataManagerApp/CrosswalkView/NewCrosswalkView";
import { SavedCrosswalkView } from "@/views/DataManagerApp/CrosswalkView/SavedCrosswalkView";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { ReactNode } from "react";

type Props = {
  /** Undefined for a new crosswalk. */
  crosswalkId: Crosswalk.Id | undefined;
};

/**
 * A crosswalk: many datasets with different column layouts mapped onto one
 * reference layout, one layout at a time, and saved as a combined dataset.
 * Opened from Data Sources' New crosswalk or its Crosswalks list. Only
 * someone who can edit crosswalks gets in, and nothing is read before that
 * is checked.
 */
export function CrosswalkView({ crosswalkId }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [, areRolesLoading] = useUserAppRoles();
  const canEditCrosswalks = useHasPermission(
    "data_sources__can_edit_crosswalks",
  );
  if (areRolesLoading) {
    return <CrosswalkLoadingView label={t`Checking your access`} />;
  }
  if (!canEditCrosswalks) {
    return <CrosswalkNoAccess />;
  }
  return crosswalkId ? (
    <SavedCrosswalkView crosswalkId={crosswalkId} />
  ) : (
    <NewCrosswalkView />
  );
}
