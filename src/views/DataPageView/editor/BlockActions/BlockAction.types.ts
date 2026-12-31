import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** The selected block and the page around it. */
export type BlockActionContext = {
  state: EditorState;

  /** Where the block starts. */
  position: number;
  node: ProseMirrorNode;

  /**
   * Set when the block is a canvas area, or lies on one, whose items are
   * stacked, as on a narrow page. Only the screen can tell.
   */
  isStacked?: boolean;
};

/** The parts of the block menu, in the order it shows them. */
export type BlockActionGroup = "move" | "size" | "arrange" | "look" | "block";

/** Something the block menu can do to the selected block. */
export type BlockAction = {
  id: string;
  group: BlockActionGroup;
  label: MessageDescriptor;
  icon: Icon;

  /** Whether the menu offers it. Undefined leaves it out. */
  getState: (context: BlockActionContext) => "enabled" | "disabled" | undefined;

  /** Makes the change. False when there is nothing to change. */
  apply: (tr: Transaction, context: BlockActionContext) => boolean;

  /**
   * For something that is on or off, or one of several. The menu shows a check
   * when it is on, and stays open.
   */
  isOn?: (context: BlockActionContext) => boolean;

  /** With `isOn`: only one of its group is on at a time. */
  isChoice?: true;

  /** People repeat it, so the menu stays open. */
  isRepeatable?: true;

  /** Quick repeats are one undo step, as holding down a key would be. */
  isOneUndo?: true;

  /** The keys that do the same. `createArrangeKeys` listens for them. */
  shortcut?: string;

  /** What screen readers say afterwards, about the block as it is then. */
  announce?: (context: BlockActionContext) => string;
};
