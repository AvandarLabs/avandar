import { useState } from "react";
import { ChartGadgetSettings } from "../../../ChartGadget/ChartGadgetSettings";
import { initialChartSettings } from "./GadgetSetupCard.fixtures";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { ReactElement } from "react";

/** Renders chart settings with updates written back for interaction tests. */
export function ControlledChart({
  onChange,
}: {
  onChange: (value: Settings) => void;
}): ReactElement {
  const [settings, setSettings] = useState(initialChartSettings);
  return (
    <ChartGadgetSettings
      settings={settings}
      onChange={(nextSettings) => {
        setSettings(nextSettings);
        onChange(nextSettings);
      }}
    />
  );
}
