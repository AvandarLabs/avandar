import { useLingui } from "@lingui/react/macro";
import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

/** The link to a dashboard a card added its block to. */
export function AgentDashboardOpenLink({
  dashboardId,
  dashboardName,
}: {
  dashboardId: string;
  dashboardName: string;
}): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  return (
    <Link
      to="/$workspaceSlug/dashboards/edit/$dashboardId"
      params={{ workspaceSlug: workspace.slug, dashboardId }}
      className={cardClasses.openLink}
    >
      {t`Open ${dashboardName}`}
      <IconArrowRight size={13} aria-hidden className={cardClasses.openArrow} />
    </Link>
  );
}
