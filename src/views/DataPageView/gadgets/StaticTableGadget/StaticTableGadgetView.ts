import { msg } from "@lingui/core/macro";
import { IconTable } from "@tabler/icons-react";
import { lazy } from "react";
import { defineGadgetView } from "../defineGadgetView/defineGadgetView";
import { StaticTableGadgetWidget } from "./StaticTableGadgetWidget";
import type { StaticTableGadgetSettings } from "$/models/DataPage/gadgets/StaticTableGadgetDescriptor/StaticTableGadgetDescriptor";

const Settings = lazy(async () => {
  return {
    default: (await import("./StaticTableGadgetSettings"))
      .StaticTableGadgetSettings,
  };
});
/** The typed table view for existing pages. */
export const StaticTableGadgetView =
  defineGadgetView<StaticTableGadgetSettings>({
    kind: "static_table",
    label: msg`Table`,
    icon: IconTable,
    canAdd: false,
    defaultSettings: { rows: [], hasHeaderRow: true },
    defaultHeight: 80,
    minHeight: 80,
    Widget: StaticTableGadgetWidget,
    Settings,
  });
