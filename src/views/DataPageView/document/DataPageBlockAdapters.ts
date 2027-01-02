import { CanvasBlockAdapter } from "@/views/DataPageView/document/blockAdapters/CanvasBlockAdapter/CanvasBlockAdapter";
import { ContainerBlockAdapter } from "@/views/DataPageView/document/blockAdapters/ContainerBlockAdapter";
import { GadgetBlockAdapter } from "@/views/DataPageView/document/blockAdapters/GadgetBlockAdapter";
import { ImageBlockAdapter } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import { RowBlockAdapter } from "@/views/DataPageView/document/blockAdapters/RowBlockAdapter";
import { TextBlockAdapters } from "@/views/DataPageView/document/blockAdapters/TextBlockAdapters";
import type { AnyDataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

const ALL_ADAPTERS: readonly AnyDataPageBlockAdapter[] = [
  ...TextBlockAdapters,
  GadgetBlockAdapter,
  ImageBlockAdapter,
  RowBlockAdapter,
  ContainerBlockAdapter,
  CanvasBlockAdapter,
];

/**
 * Every block type the editor can change. To make another one editable, add
 * its adapter to the list above. Until then it is locked and kept whole.
 */
export const DataPageBlockAdapters = {
  /** Every adapter. Text blocks come first. */
  all: ALL_ADAPTERS,

  /** The adapter for a type of page block, unless that type is locked. */
  getByBlockType: (blockType: string): AnyDataPageBlockAdapter | undefined => {
    return ALL_ADAPTERS.find((adapter) => {
      return adapter.blockType === blockType;
    });
  },

  /** The adapter whose blocks an editor node stands for. */
  getByNodeName: (nodeName: string): AnyDataPageBlockAdapter | undefined => {
    return ALL_ADAPTERS.find((adapter) => {
      return adapter.nodeNames.includes(nodeName);
    });
  },
};
