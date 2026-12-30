import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter, Selection } from "$/models/DataPage/filters/AppliedFilter.types";
import type { Json } from "$/types/database.types";
import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";
import type { ComponentType, ReactNode } from "react";

export type GadgetBodyProps = { block: DataPageDocument.GadgetBlock };

export type GadgetWidgetProps<Settings> = {
  block: DataPageDocument.GadgetBlock;
  settings: Settings;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  mode: "edit" | "read" | "print";
  selection?: Selection;
  onSelect?: (selection: Selection | undefined) => void;
};

export type GadgetView<Settings> = {
  kind: string;
  label: MessageDescriptor;
  icon: Icon;
  defaultSettings: Settings;
  defaultHeight: number;
  minHeight: number;
  Widget: ComponentType<GadgetWidgetProps<Settings>>;
  Settings: ComponentType<{ settings: Settings; onChange: (next: Settings) => void }>;
  keywords?: MessageDescriptor;
  canAdd?: false;
  keepsHeight?: true;
};

/** One kind of gadget: how it is offered, how big it is, and what draws it. */
export type AnyGadgetView = {
  kind: string;
  label: MessageDescriptor;
  icon: Icon;
  defaultSettings: Json;
  defaultHeight: number;
  minHeight: number;
  keywords?: MessageDescriptor;
  canAdd?: false;
  keepsHeight?: true;
  drawing:
    | {
        type: "data";
        renderWidget: (props: Omit<GadgetWidgetProps<never>, "settings">) => ReactNode;
        renderSettings: (props: { settings: Json; onChange: (next: Json) => void }) => ReactNode;
      }
    | { type: "plain"; Body: ComponentType<GadgetBodyProps> };
};
