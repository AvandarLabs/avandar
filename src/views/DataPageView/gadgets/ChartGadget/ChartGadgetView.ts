import { msg } from "@lingui/core/macro";
import { IconChartBar } from "@tabler/icons-react";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { ChartGadgetWidget } from "@/views/DataPageView/gadgets/ChartGadget/ChartGadgetWidget";
import { defineGadgetView } from "@/views/DataPageView/gadgets/defineGadgetView/defineGadgetView";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";

/** The chart view and its initial, unconfigured settings. */
export const ChartGadgetView = defineGadgetView<ChartGadgetSettings>({
  kind: "chart",
  label: msg`Chart`,
  icon: IconChartBar,
  defaultSettings: { query: { sql: "" }, columns: { keyedBy: "columnId", vizConfig: AvaVizConfigs.makeEmptyConfig("bar"), registry: { version: 1, scopeKey: "", sqlKey: "", columns: [] } } },
  defaultHeight: 320,
  minHeight: 160,
  Widget: ChartGadgetWidget,
  Settings: () => null,
});
