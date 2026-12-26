import { matchLiteral } from "@avandar/utils";
import { Collapse, Paper } from "@mantine/core";
import { clsx } from "clsx";
import css from "@/views/GisApp/shell/MapChromePanel/MapChromePanel.module.css";
import { MapChromePanelHeader } from "@/views/GisApp/shell/MapChromePanel/MapChromePanelHeader";
import type { ChromePanelId } from "@/views/GisApp/shell/ChromePanelState/ChromePanelState";
import type { ReactNode } from "react";

/** Width and height treatment for a floating map panel. */
export type MapChromePanelVariant = ChromePanelId | "workspace";

type Props = {
  /** Which panel this is, which also picks its width. */
  variant: MapChromePanelVariant;

  /** Stable DOM id prefix for the header and body. */
  id: string;

  title: string;

  /** Shown after the title, for example a layer count. */
  itemCount?: number;

  /** Rendered before the title, for example a Back control. */
  leading?: ReactNode;

  /** Rendered in the header, to the left of the collapse control. */
  headerActions?: ReactNode;

  isCollapsed: boolean;
  onToggleCollapsed: () => void;

  /** Accessible name for the collapse control while the panel is expanded. */
  collapseLabel: string;

  /** Accessible name for it while the panel is collapsed. */
  expandLabel: string;

  /** Id of the element the skip links jump to, when this panel owns one. */
  bodyId?: string;

  children: ReactNode;
};

function _getVariantClassName(variant: MapChromePanelVariant): string {
  return matchLiteral(variant, {
    layers: css["mapChromePanel--layers"]!,
    inspector: css["mapChromePanel--inspector"]!,
    legend: css["mapChromePanel--legend"]!,
    workspace: css["mapChromePanel--workspace"]!,
  });
}

/** Renders a collapsible, accessible landmark over the map. */
export function MapChromePanel(props: Readonly<Props>): ReactNode {
  const titleId = `${props.id}-title`;
  const bodyId = props.bodyId ?? `${props.id}-body`;
  const variantClassName = _getVariantClassName(props.variant);

  return (
    <Paper
      component="section"
      className={clsx(css.mapChromePanel, variantClassName)}
      data-collapsed={props.isCollapsed}
      aria-labelledby={titleId}
      p={0}
      radius={0}
      withBorder={false}
      shadow="none"
    >
      <MapChromePanelHeader
        title={props.title}
        itemCount={props.itemCount}
        leading={props.leading}
        headerActions={props.headerActions}
        isCollapsed={props.isCollapsed}
        onToggleCollapsed={props.onToggleCollapsed}
        collapseLabel={props.collapseLabel}
        expandLabel={props.expandLabel}
        titleId={titleId}
        bodyId={bodyId}
      />
      <Collapse
        className={css.mapChromePanelBody}
        id={bodyId}
        tabIndex={props.bodyId === undefined ? undefined : -1}
        expanded={!props.isCollapsed}
      >
        {props.children}
      </Collapse>
    </Paper>
  );
}
