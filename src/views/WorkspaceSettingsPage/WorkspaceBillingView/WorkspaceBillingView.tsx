import { WorkspaceBillingViewContent } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingViewContent";
import { WorkspaceBillingViewFromRoute } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingViewFromRoute";
import type { Workspace } from "$/models/Workspace/Workspace";

type Props = {
  hideTitle?: boolean;
  hideIntroText?: boolean;
  /** When set (e.g. billing modal), avoids route hooks in a portal. */
  workspace?: Workspace.WithSubscription;
};

/** Renders workspace billing view. */
export function WorkspaceBillingView(props: Props): JSX.Element {
  if (props.workspace) {
    return (
      <WorkspaceBillingViewContent {...props} workspace={props.workspace} />
    );
  }

  return <WorkspaceBillingViewFromRoute {...props} />;
}
