import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type {
  GadgetDescriptor,
  GadgetLoadRequest,
  GadgetSources,
  PublishNeeds,
  ReadonlySourceFields,
} from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";
import type { Json } from "$/types/database.types.ts";

/** A descriptor whose settings type is hidden for storage in a shared list. */
export type AnyGadgetDescriptor = {
  kind: string;
  open: (settings: Json) => OpenedGadgetDescriptor | undefined;
};

/** A gadget's validated settings and operations for reading and publishing. */
export type OpenedGadgetDescriptor = {
  kind: string;
  isReady: boolean;
  sources: GadgetSources;
  loadRequest: GadgetLoadRequest;
  getFilterFields: (
    fields: ReadonlySourceFields,
  ) => DataPageDocument.FieldTarget[];
  selectFields: DataPageDocument.FieldTarget[];
  getPublishNeeds: (fields: ReadonlySourceFields) => PublishNeeds;
  toPublished: () => Json;
};

/**
 * Hides a gadget's settings type so callers can open different kinds from one
 * list, for example when reading or preparing a page for publication.
 */
export function defineGadgetDescriptor<Settings extends Json>(
  descriptor: Readonly<GadgetDescriptor<Settings>>,
): AnyGadgetDescriptor {
  return {
    kind: descriptor.kind,
    open: (json) => {
      const { success, data: settings } =
        descriptor.settingsSchema.safeParse(json);
      if (!success) {
        return undefined;
      }
      return {
        kind: descriptor.kind,
        isReady: descriptor.isReady(settings),
        sources: descriptor.getSources(settings),
        loadRequest: descriptor.getLoadRequest(settings),
        selectFields: descriptor.getSelectFields(settings),
        getFilterFields: (fields) => {
          return descriptor.getFilterFields(settings, fields);
        },
        getPublishNeeds: (fields) => {
          return descriptor.getPublishNeeds(settings, fields);
        },
        toPublished: () => {
          return descriptor.toPublished(settings);
        },
      };
    },
  };
}
