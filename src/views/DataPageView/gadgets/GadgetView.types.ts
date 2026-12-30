import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Json } from "$/types/database.types";
import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";
import type { ComponentType } from "react";

/** What every gadget's own component gets. */
export type GadgetBodyProps = { block: DataPageDocument.GadgetBlock };

/** One kind of gadget: how it is offered, how big it is, and what draws it. */
export type AnyGadgetView = {
  /** What a gadget block stores to say which kind it is. */
  kind: string;
  label: MessageDescriptor;
  icon: Icon;

  /** Other words the add menu finds it by. */
  keywords?: MessageDescriptor;

  /** What a new one starts with. */
  defaultSettings: Json;

  /** In pixels, for a gadget whose block has no height of its own. */
  defaultHeight: number;
  minHeight: number;

  /** Does not grow to match a taller block it is put beside. */
  keepsHeight?: true;

  /** Drawn on pages that have it, but not offered in the add menu. */
  canAdd?: false;
  Body: ComponentType<GadgetBodyProps>;
};
