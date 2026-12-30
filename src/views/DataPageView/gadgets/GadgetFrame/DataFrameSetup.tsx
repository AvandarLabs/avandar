import { GadgetSetupCard } from "@/views/DataPageView/gadgets/GadgetSetup/GadgetSetupCard";
import { MapSetupCard } from "@/views/DataPageView/gadgets/MapGadget/MapSetupCard";
import { NumberSetupCard } from "@/views/DataPageView/gadgets/NumberGadget/NumberSetupCard";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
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
  return block.kind === "chart" ? (
    <GadgetSetupCard
      kind="chart"
      settings={block.settings as ChartGadgetSettings}
      onChange={saveSettings}
      onAdded={added}
    />
  ) : block.kind === "number" ? (
    <NumberSetupCard
      settings={block.settings as NumberGadgetSettings}
      onChange={saveSettings}
      onAdded={added}
    />
  ) : (
    <MapSetupCard
      settings={block.settings as MapGadgetSettings}
      onChange={saveSettings}
      onAdded={added}
    />
  );
}
