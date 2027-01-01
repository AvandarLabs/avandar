import css from "./EmbedGadgetWidget.module.css";
import { isWebAddress } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { EmbedGadgetSettings } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { GadgetWidgetProps } from "../GadgetView.types";
import type { ReactNode } from "react";
/** Draws a web address inside a sandboxed frame. */
export function EmbedGadgetWidget({
  block,
  settings,
}: GadgetWidgetProps<EmbedGadgetSettings>): ReactNode {
  if (!isWebAddress(settings.url)) return null;
  return (
    <iframe
      src={settings.url}
      title={block.name ?? ""}
      loading="lazy"
      sandbox="allow-scripts allow-presentation"
      allow="fullscreen"
      className={css.frame}
    />
  );
}
