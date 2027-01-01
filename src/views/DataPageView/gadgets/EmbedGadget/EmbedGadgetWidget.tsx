import { useLingui } from "@lingui/react/macro";
import { isWebAddress } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import css from "./EmbedGadgetWidget.module.css";
import type { EmbedGadgetSettings } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { GadgetWidgetProps } from "../GadgetView.types";
import type { ReactNode } from "react";
/** Draws a web address inside a sandboxed frame. */
export function EmbedGadgetWidget({
  block,
  settings,
}: GadgetWidgetProps<EmbedGadgetSettings>): ReactNode {
  const { t } = useLingui();
  if (!isWebAddress(settings.url)) {
    return null;
  }

  const title = block.name?.trim() ? block.name : t`Embed`;
  return (
    <iframe
      src={settings.url}
      title={title}
      loading="lazy"
      sandbox="allow-scripts allow-presentation"
      allow="fullscreen"
      className={css.embedGadgetWidgetFrame}
    />
  );
}
