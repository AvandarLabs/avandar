import { AttrStep } from "@tiptap/pm/transform";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Mappable } from "@tiptap/pm/transform";

/**
 * Changes one attribute of a block. A plain `AttrStep` takes anything put
 * right before the block for the end of the block, so the history would forget
 * the change once the plus has opened a line there.
 */
class BlockAttributeStep extends AttrStep {
  override map(mapping: Mappable): BlockAttributeStep | null {
    const { pos, deleted } = mapping.mapResult(this.pos, 1);
    return deleted ? null : new BlockAttributeStep(pos, this.attr, this.value);
  }

  override invert(doc: ProseMirrorNode): BlockAttributeStep {
    const { attrs } = doc.nodeAt(this.pos)!;
    return new BlockAttributeStep(this.pos, this.attr, attrs[this.attr]);
  }
}

/**
 * Changes attributes of the block that starts at `position`, such as its
 * height. Everything that sizes or styles a block uses it instead of
 * `tr.setNodeAttribute`, so that undo always finds the change again.
 */
export function setBlockAttributes(
  tr: Transaction,
  options: Readonly<{
    position: number;
    attributes: Readonly<Record<string, unknown>>;
  }>,
): Transaction {
  const { position, attributes } = options;
  Object.entries(attributes).forEach(([name, value]) => {
    tr.step(new BlockAttributeStep(position, name, value));
  });
  return tr;
}
