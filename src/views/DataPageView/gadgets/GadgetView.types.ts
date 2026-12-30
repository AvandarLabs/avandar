import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type {
  AppliedFilter,
  Selection,
} from "$/models/DataPage/filters/AppliedFilter.types";
import type { Json } from "$/types/database.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";
import type { ComponentType, ReactNode } from "react";

/** Passes the stored block to a gadget with a plain body. */
export type GadgetBodyProps = { block: DataPageDocument.GadgetBlock };

/** Passes the settings and data context to a gadget widget. */
export type GadgetWidgetProps<Settings> = {
  block: DataPageDocument.GadgetBlock;
  settings: Settings;
  data: GadgetDataSource;
  filters: readonly AppliedFilter[];
  mode: "edit" | "read" | "print";
  selection?: Selection;
  onSelect?: (selection: Selection | undefined) => void;
};

/** Defines how the editor offers, sizes, and renders a gadget kind. */
export type GadgetView<Settings> = {
  kind: string;
  label: MessageDescriptor;
  icon: Icon;
  defaultSettings: Settings;
  defaultHeight: number;
  minHeight: number;
  Widget: ComponentType<GadgetWidgetProps<Settings>>;
  Setup?: ComponentType<{
    settings: Settings;
    onChange: (nextSettings: Settings) => void;
    onAdded: (message: string) => void;
  }>;
  Settings: ComponentType<{
    settings: Settings;
    onChange: (nextSettings: Settings) => void;
  }>;
  editLabel?: MessageDescriptor;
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
  editLabel?: MessageDescriptor;
  keywords?: MessageDescriptor;
  canAdd?: false;
  keepsHeight?: true;
  drawing:
    | {
        type: "data";
        renderWidget: (
          props: Omit<GadgetWidgetProps<never>, "settings">,
        ) => ReactNode;
        renderSetup?: (props: {
          settings: Json;
          onChange: (nextSettings: Json) => void;
          onAdded: (message: string) => void;
        }) => ReactNode;
        renderSettings: (props: {
          settings: Json;
          onChange: (nextSettings: Json) => void;
        }) => ReactNode;
      }
    | { type: "plain"; Body: ComponentType<GadgetBodyProps> };
};
