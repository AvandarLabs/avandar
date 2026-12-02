import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { WorkspaceBillingViewContent } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingViewContent";

type Props = {
  hideTitle?: boolean;
  hideIntroText?: boolean;
};

/** Loads the active route workspace and renders WorkspaceBillingViewContent. */
export function WorkspaceBillingViewFromRoute(props: Props): JSX.Element {
  const workspace = useCurrentWorkspace();
  return <WorkspaceBillingViewContent {...props} workspace={workspace} />;
}
