import { Trans } from "@lingui/react/macro";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { ReactNode } from "react";

/** Shows the setup card for a gadget without a configured source. */
export function DataFrameSetup({
  block,
  saveSettings,
  added,
}: {
  block: GadgetFrameProps["block"];
  saveSettings: (settings: Json) => void;
  added: (message: string) => void;
}): ReactNode {
  const drawing = GadgetViews.get(block.kind)?.drawing;
  return drawing?.type === "data" && drawing.renderSetup ? (
    drawing.renderSetup({
      settings: block.settings,
      onChange: saveSettings,
      onAdded: added,
    })
  ) : (
    <Trans>Set up this block.</Trans>
  );
}
