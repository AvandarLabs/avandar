import { useLingui } from "@lingui/react/macro";
import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import cardClasses from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

/** The link to a data page a card added its block to. */
export function AgentDataPageOpenLink({
  dataPageId,
  dataPageName,
}: {
  dataPageId: string;
  dataPageName: string;
}): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  return (
    <Link
      to="/$workspaceSlug/dashboards/edit/$dataPageId"
      params={{ workspaceSlug: workspace.slug, dataPageId }}
      className={cardClasses.openLink}
    >
      {t`Open ${dataPageName}`}
      <IconArrowRight size={13} aria-hidden className={cardClasses.openArrow} />
    </Link>
  );
}
