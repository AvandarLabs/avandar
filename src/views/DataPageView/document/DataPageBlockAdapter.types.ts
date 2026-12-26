import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { JSONContent, Node } from "@tiptap/core";

/** Where a block sits: on the page itself, or in a column or canvas item. */
export type BlockPlace = "page" | "cell";

/** What an adapter needs to turn a block into an editor node. */
export type ToNodeTools = {
  place: BlockPlace;

  /** The editor nodes for the blocks inside this one. */
  makeNodes: (
    blocks: readonly DataPageDocument.Block[],
    place: BlockPlace,
  ) => JSONContent[];
};

/** What an adapter needs to turn an editor node into a block. */
export type FromNodeTools = {
  /** The blocks for the editor nodes inside this one. */
  makeBlocks: (nodes: readonly JSONContent[]) => DataPageDocument.Block[];

  /** For a part of the block that nobody has given an id yet. */
  makeId: () => string;
};

/** A block without the fields that every adapter shares. */
type OwnFields<TBlock> = TBlock extends unknown
  ? Omit<TBlock, "id" | "spaceAbove" | "align" | "wide">
  : never;

/**
 * How one type of page block looks inside the editor. Each block type has one
 * in `DataPageBlockAdapters`. A type without one is locked: the editor keeps it
 * whole and cannot change it.
 */
export type DataPageBlockAdapter<
  TBlock extends DataPageDocument.Block = DataPageDocument.Block,
> = {
  blockType: TBlock["type"];

  /** The editor nodes it needs, including ones that are only parts of it. */
  nodes: readonly Node[];

  /** Those of its nodes that stand for a whole block. */
  nodeNames: readonly string[];

  /** Which of the shared fields its blocks can have. */
  traits: { canAlign?: true; canBeWide?: true };

  /** The node for a block. The caller adds the shared fields. */
  toNode: (block: TBlock, tools: ToNodeTools) => JSONContent;

  /** The block for a node, without the shared fields. */
  fromNode: (node: JSONContent, tools: FromNodeTools) => OwnFields<TBlock>;
};

/** An adapter in a list with others, where its own block type is not known. */
export type AnyDataPageBlockAdapter = Omit<
  DataPageBlockAdapter,
  "toNode" | "fromNode"
> & {
  toNode: (block: never, tools: ToNodeTools) => JSONContent;
  fromNode: (
    node: JSONContent,
    tools: FromNodeTools,
  ) => OwnFields<DataPageDocument.Block>;
};
