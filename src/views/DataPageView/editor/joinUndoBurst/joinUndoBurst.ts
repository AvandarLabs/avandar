import { closeHistory } from "@tiptap/pm/history";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** How long a pause ends a run of repeated edits. */
const BURST_PAUSE_MS = 800;

/** Ids for runs of edits, far above any the browser's IME uses. */
const FIRST_BURST_ID = 1_000_000;

type BurstView = Pick<EditorView, "dispatch">;
type Burst = { name: string; id: number; time: number; doc: Node };

/** The latest run of repeated edits in each editor. */
const lastBursts = new WeakMap<BurstView, Burst>();

/**
 * Makes an edit share an undo step with others of the same `name` just before
 * it, for example while a title is typed. An edit with another name, or after
 * a pause, starts a new step.
 */
export function joinUndoBurst(
  options: Readonly<{ view: BurstView; tr: Transaction; name: string }>,
): Transaction {
  const { view, tr, name } = options;
  const last = lastBursts.get(view);
  const now = Date.now();
  const isNew =
    last?.name !== name ||
    now - last.time > BURST_PAUSE_MS ||
    last.doc !== tr.before;
  const id = isNew ? (last?.id ?? FIRST_BURST_ID) + 1 : last.id;
  lastBursts.set(view, { name, id, time: now, doc: tr.doc });
  // The history keeps edits that share a composition id in one undo step,
  // which is how it treats the many edits of one IME word.
  tr.setMeta("composition", id);
  return isNew ? closeHistory(tr) : tr;
}
