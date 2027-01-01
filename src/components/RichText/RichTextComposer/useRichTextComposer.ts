import { Extension } from "@tiptap/core";
import { useEditor, useEditorState } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isRichTextDocument,
  RICH_TEXT_MAX_TEXT_LENGTH,
  richTextToPlainText,
} from "$/models/RichTextDocument/RichTextDocument";
import { createRichTextExtensions } from "@/components/RichText/createRichTextExtensions";
import { createMentionMenuSuggestion } from "@/components/RichText/MentionMenu/createMentionMenuSuggestion";
import { useIsMounted } from "@/lib/hooks/state/useIsMounted";
import { isSameStoredValue } from "@/lib/utils/objects/isSameStoredValue";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { Editor } from "@tiptap/core";
import type { MutableRefObject, RefObject } from "react";

/** Resolves a mentioned workspace member ID to its display name. */
type MembersLookup = {
  getMemberName: (userId: string) => string | undefined;
};

/** Configuration accepted by `useRichTextComposer` from `RichTextComposer`. */
type UseRichTextComposerOptions = {
  label: string;
  placeholder: string;
  initialContent?: RichTextDocument.T;
  mentionCandidates: readonly MentionCandidate[];
  workspaceId?: string;
  isSubmitting: boolean;
  isSubmitBlocked: boolean;
  onSubmit: (
    document: RichTextDocument.T,
    plainText: string,
  ) => Promise<boolean>;
  onChange?: (document: RichTextDocument.T) => void;
  subscribeToSaved?: (
    onSaved: (savedDocument: RichTextDocument.T) => void,
  ) => () => void;
};

/** Editor instance, mention lookup, and submit state for `RichTextComposer`. */
type RichTextComposerState = {
  editor: Editor;
  membersLookup: MembersLookup;
  isSaving: boolean;
  hasDisallowedLink: boolean;
  plainTextLength: number;
  isOverLimit: boolean;
  isSubmitDisabled: boolean;
  onSubmitClick: () => void;
};

function _getPlainTextLength({
  editor,
  membersLookup,
}: {
  editor: Editor;
  membersLookup: MembersLookup;
}): number {
  return richTextToPlainText(editor.getJSON() as RichTextDocument.T, {
    getMentionLabel: membersLookup.getMemberName,
  }).length;
}

function useMembersLookup(
  mentionCandidates: readonly MentionCandidate[],
): MembersLookup {
  return useMemo((): MembersLookup => {
    const namesById = new Map(
      mentionCandidates.map((candidate) => {
        return [candidate.userId, candidate.displayName];
      }),
    );
    return {
      getMemberName: (userId: string) => {
        return namesById.get(userId);
      },
    };
  }, [mentionCandidates]);
}

function useComposerExtensions(options: {
  placeholder: string;
  candidatesRef: MutableRefObject<readonly MentionCandidate[]>;
  workspaceIdRef: MutableRefObject<string | undefined>;
  submitRef: MutableRefObject<() => void>;
}): ReturnType<typeof createRichTextExtensions> {
  // Built once: `useEditor` calls `setOptions` whenever an option changes
  // identity, so a fresh array or object per render would do it per
  // keystroke.
  const [extensions] = useState(() => {
    return [
      ...createRichTextExtensions({
        placeholder: options.placeholder,
        mentionSuggestion: createMentionMenuSuggestion({
          getCandidates: () => {
            return options.candidatesRef.current;
          },
          getWorkspaceId: () => {
            return options.workspaceIdRef.current;
          },
        }),
      }),
      Extension.create({
        name: "submitShortcut",
        addKeyboardShortcuts: () => {
          return {
            "Mod-Enter": () => {
              options.submitRef.current();
              return true;
            },
          };
        },
      }),
    ];
  });
  return extensions;
}

type RunSaveDocumentOptions = {
  editor: Editor;
  membersLookup: MembersLookup;
  isMountedRef: Readonly<RefObject<boolean>>;
  isSavingRef: MutableRefObject<boolean>;
  setIsSaving: (isSaving: boolean) => void;
  setHasDisallowedLink: (hasDisallowedLink: boolean) => void;
  onSubmit: UseRichTextComposerOptions["onSubmit"];
};

function _runSaveDocument(options: RunSaveDocumentOptions): void {
  const { editor, membersLookup, isSavingRef, setIsSaving } = options;
  const document = editor.getJSON() as RichTextDocument.T;
  // The editor only makes documents the schema accepts, except for a
  // link whose href slipped past the link extension's check.
  if (!isRichTextDocument(document)) {
    options.setHasDisallowedLink(true);
    return;
  }
  const plainText = richTextToPlainText(document, {
    getMentionLabel: membersLookup.getMemberName,
  });
  isSavingRef.current = true;
  setIsSaving(true);
  editor.setEditable(false, false);
  void Promise.resolve()
    .then(() => {
      return options.onSubmit(document, plainText);
    })
    .catch(() => {
      return false;
    })
    .then((didSave) => {
      isSavingRef.current = false;
      setIsSaving(false);
      // The editor lives on for a moment after the box closed. Emptying it then
      // would report a change, which can replace what the next box has saved.
      if (!options.isMountedRef.current || editor.isDestroyed) {
        return;
      }
      editor.setEditable(true, false);
      if (didSave) {
        editor.commands.clearContent(true);
      }
    });
}

type UseComposerEditorInstanceOptions = {
  label: string;
  placeholder: string;
  initialContent?: RichTextDocument.T;
  mentionCandidates: readonly MentionCandidate[];
  workspaceId?: string;
  onChange?: (document: RichTextDocument.T) => void;
  submitRef: MutableRefObject<() => void>;
  onResetDisallowedLink: () => void;
};

function useComposerEditorInstance(
  options: UseComposerEditorInstanceOptions,
): Editor {
  const candidatesRef = useRef(options.mentionCandidates);
  candidatesRef.current = options.mentionCandidates;
  const workspaceIdRef = useRef(options.workspaceId);
  workspaceIdRef.current = options.workspaceId;
  const onChangeRef = useRef(options.onChange);
  onChangeRef.current = options.onChange;
  const extensions = useComposerExtensions({
    placeholder: options.placeholder,
    candidatesRef,
    workspaceIdRef,
    submitRef: options.submitRef,
  });
  const [content] = useState(() => {
    return options.initialContent ?? "";
  });
  const editorProps = useMemo(() => {
    return {
      attributes: {
        "aria-label": options.label,
        "aria-multiline": "true",
        role: "textbox",
      },
    };
  }, [options.label]);

  return useEditor({
    extensions,
    content,
    editorProps,
    onUpdate: ({ editor: updatedEditor }) => {
      options.onResetDisallowedLink();
      onChangeRef.current?.(updatedEditor.getJSON() as RichTextDocument.T);
    },
  });
}

/**
 * Empties the editor when its text is saved by another editor. While this one
 * saves, the result of its own save decides instead.
 */
function useClearWhenSavedElsewhere({
  editor,
  isSavingRef,
  subscribeToSaved,
}: {
  editor: Editor;
  isSavingRef: MutableRefObject<boolean>;
  subscribeToSaved: UseRichTextComposerOptions["subscribeToSaved"];
}): void {
  useEffect(
    function clearSavedDocument() {
      return subscribeToSaved?.((savedDocument) => {
        if (
          !isSavingRef.current &&
          isSameStoredValue({ left: editor.getJSON(), right: savedDocument })
        ) {
          editor.commands.clearContent(true);
        }
      });
    },
    [editor, isSavingRef, subscribeToSaved],
  );
}

function useComposerEditorSummary({
  editor,
  membersLookup,
}: {
  editor: Editor;
  membersLookup: MembersLookup;
}): { isEmpty: boolean; plainTextLength: number } {
  // Stable so the selector, and the document walk inside it, only runs on
  // editor transactions or a change of members, not on every render.
  const selectEditorSummary = useCallback(
    ({ editor: currentEditor }: { editor: Editor }) => {
      return {
        isEmpty: currentEditor.isEmpty,
        plainTextLength: _getPlainTextLength({
          editor: currentEditor,
          membersLookup,
        }),
      };
    },
    [membersLookup],
  );
  return useEditorState({ editor, selector: selectEditorSummary });
}

function _getComposerSubmitFlags({
  summary,
  options,
  isSaving,
}: {
  summary: { isEmpty: boolean; plainTextLength: number };
  options: Pick<UseRichTextComposerOptions, "isSubmitBlocked" | "isSubmitting">;
  isSaving: boolean;
}): { isOverLimit: boolean; isSubmitDisabled: boolean } {
  const isOverLimit = summary.plainTextLength > RICH_TEXT_MAX_TEXT_LENGTH;
  return {
    isOverLimit,
    isSubmitDisabled:
      summary.isEmpty ||
      isOverLimit ||
      options.isSubmitBlocked ||
      options.isSubmitting ||
      isSaving,
  };
}

/** What is known about saving the box's text. */
function useSaveState(): Pick<
  RunSaveDocumentOptions,
  "isMountedRef" | "isSavingRef" | "setIsSaving" | "setHasDisallowedLink"
> & { isSaving: boolean; hasDisallowedLink: boolean } {
  const isMountedRef = useIsMounted();
  const isSavingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasDisallowedLink, setHasDisallowedLink] = useState(false);
  return {
    isMountedRef,
    isSavingRef,
    isSaving,
    setIsSaving,
    hasDisallowedLink,
    setHasDisallowedLink,
  };
}

/** Manages TipTap editor state, mention lookup, validation, and submit. */
export function useRichTextComposer(
  options: UseRichTextComposerOptions,
): RichTextComposerState {
  const submitRef = useRef<() => void>(() => {});
  const saveState = useSaveState();
  const { isSavingRef, isSaving, hasDisallowedLink } = saveState;
  const membersLookup = useMembersLookup(options.mentionCandidates);
  const editor = useComposerEditorInstance({
    ...options,
    submitRef,
    onResetDisallowedLink: () => {
      saveState.setHasDisallowedLink(false);
    },
  });
  useClearWhenSavedElsewhere({
    editor,
    isSavingRef,
    subscribeToSaved: options.subscribeToSaved,
  });
  const summary = useComposerEditorSummary({ editor, membersLookup });
  const { isOverLimit, isSubmitDisabled } = _getComposerSubmitFlags({
    summary,
    options,
    isSaving,
  });
  const onSubmitClick = (): void => {
    if (!isSavingRef.current && !isSubmitDisabled) {
      const { onSubmit } = options;
      _runSaveDocument({ ...saveState, editor, membersLookup, onSubmit });
    }
  };
  submitRef.current = onSubmitClick;

  return {
    editor,
    membersLookup,
    isSaving,
    hasDisallowedLink,
    plainTextLength: summary.plainTextLength,
    isOverLimit,
    isSubmitDisabled,
    onSubmitClick,
  };
}
