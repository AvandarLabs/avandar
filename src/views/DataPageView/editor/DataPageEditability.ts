import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

type ViewEditability = {
  isEditable: boolean;
  listeners: Set<(isEditable: boolean) => void>;
};

const watchers = new WeakMap<EditorView, ViewEditability>();

function _sync(view: EditorView): void {
  const state = watchers.get(view);
  if (!state || state.isEditable === view.editable) {
    return;
  }
  state.isEditable = view.editable;
  state.listeners.forEach((listener) => {
    listener(state.isEditable);
  });
}

/**
 * Keeps controls in `createColumnNodeView`, `createGadgetNodeView`, and
 * `createBoxNodeView` in sync when editing is enabled or disabled without a
 * document change. `createDataPageExtensions` installs the view observer.
 */
export const DataPageEditability = {
  /** Observes editability changes even when node views need no redraw. */
  extension: Extension.create({
    name: "dataPageEditability",
    addProseMirrorPlugins: () => {
      return [
        new Plugin({
          view: (view) => {
            _sync(view);
            // Plugin views can rebuild while existing node views stay mounted.
            return {
              update: _sync,
            };
          },
        }),
      ];
    },
  }),

  /**
   * Calls back when editability changes. Node views read the initial value
   * from their view and unsubscribe when destroyed.
   */
  subscribe: (
    options: Readonly<{
      view: EditorView;
      onChange: (isEditable: boolean) => void;
    }>,
  ): (() => void) => {
    const { view, onChange } = options;
    const state = watchers.get(view) ?? {
      isEditable: view.editable,
      listeners: new Set<(isEditable: boolean) => void>(),
    };
    watchers.set(view, state);
    state.listeners.add(onChange);
    return () => {
      state.listeners.delete(onChange);
      if (state.listeners.size === 0 && watchers.get(view) === state) {
        watchers.delete(view);
      }
    };
  },
};
