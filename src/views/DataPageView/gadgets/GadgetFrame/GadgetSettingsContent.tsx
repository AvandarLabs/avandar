import type { Json } from "$/types/database.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type Props = {
  drawing: Extract<AnyGadgetView["drawing"], { type: "data" }>;
  settings: Json;
  onChange: (settings: Json) => void;
};

/** Renders the settings form supplied by the gadget's registered view. */
export function GadgetSettingsContent({
  drawing,
  settings,
  onChange,
}: Readonly<Props>): ReactNode {
  return drawing.renderSettings({ settings, onChange });
}
