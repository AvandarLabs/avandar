import { useLingui } from "@lingui/react/macro";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import type { ReactNode } from "react";

/**
 * Tab label for the drawer's Visualizations tab. Carries the onboarding
 * spotlight anchor directly so the spotlight targets the label rather than
 * the entire expanded drawer.
 */
export function DrawerVizTabLabel(): ReactNode {
  const { t } = useLingui();
  return (
    <span {...NuxAnchors.props(NuxAnchors.ids.explorerVizTab)}>
      {t`Visualizations`}
    </span>
  );
}
