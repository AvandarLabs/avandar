import { ReactRenderer } from "@tiptap/react";
import { isChatMentionType } from "$/agent/mentions/ChatMentionToken";
import { GADGET_TYPES } from "$/models/gadgets/Gadget/Gadget";
import { searchGadgets } from "@/clients/gadgets/searchGadgets/searchGadgets";
import { buildMentionMenuGroups } from "@/components/RichText/MentionMenu/buildMentionMenuGroups/buildMentionMenuGroups";
import { MentionMenuList } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList";
import { filterMentionCandidates } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { GadgetSearchResult } from "@/clients/gadgets/searchGadgets/searchGadgets";
import type {
  MentionMenuListHandle,
  MentionMenuListProps,
  MentionMenuSelection,
  MentionMenuVariant,
} from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList";
import type { MentionCandidate } from "@/components/RichText/UserMention/filterMentionCandidates";
import type { Editor, Range } from "@tiptap/core";
import type { MentionOptions } from "@tiptap/extension-mention";
import type { SuggestionProps } from "@tiptap/suggestion";

/** How long typing must pause before the gadget search runs. */
const GADGET_SEARCH_DEBOUNCE_MS = 150;

/**
 * The most rows the search returns for one gadget type. Mirrors
 * `type_position <= 5` in `supabase/schemas/50.rpc_gadgets__search.sql`.
 */
const GADGET_SEARCH_ROWS_PER_TYPE = 5;

/** Rows asked of the search: every type's rows, so none is cut off. */
const GADGET_SEARCH_LIMIT = GADGET_SEARCH_ROWS_PER_TYPE * GADGET_TYPES.length;

type GadgetSearchState = {
  gadgets: GadgetSearchResult[];
  isSearching: boolean;
  searchFailed: boolean;
};

const IDLE_SEARCH: GadgetSearchState = {
  gadgets: [],
  isSearching: false,
  searchFailed: false,
};

/**
 * The typed `@` query's range, plus the space right after it when there is
 * one, so the space an insert adds is not doubled. TipTap's own mention
 * command does the same.
 */
function _getQueryRangeWithSpace({
  editor,
  range,
}: {
  editor: Editor;
  range: Range;
}): Range {
  const nodeAfter = editor.view.state.selection.$to.nodeAfter;
  return nodeAfter?.text?.startsWith(" ")
    ? { from: range.from, to: range.to + 1 }
    : range;
}

/**
 * Inserts what the author chose, in place of the typed `@` query: a member
 * as a mention followed by a space, or a gadget as a link or an embed. An
 * embed that cannot go at the cursor is inserted as a link instead. The
 * chat variant always inserts a link.
 */
function _insertSelection(
  options: Readonly<{
    editor: Editor;
    range: Range;
    selection: MentionMenuSelection;
    variant: MentionMenuVariant;
  }>,
): void {
  const { editor, selection, variant } = options;
  const queryRange = _getQueryRangeWithSpace({ editor, range: options.range });
  if (selection.kind === "person") {
    editor
      .chain()
      .focus()
      .insertContentAt(queryRange, [
        { type: "userMention", attrs: { id: selection.candidate.userId } },
        { type: "text", text: " " },
      ])
      .run();
    editor.view.dom.ownerDocument.defaultView?.getSelection()?.collapseToEnd();
    return;
  }
  const { ref } = selection.result;
  editor
    .chain()
    .focus()
    .deleteRange(queryRange)
    .command(({ commands }) => {
      return variant === "comment" && selection.display === "embed"
        ? commands.insertGadgetEmbed(ref) || commands.insertGadgetLink(ref)
        : commands.insertGadgetLink(ref);
    })
    .run();
}

/**
 * Runs one gadget search for `query` after the debounce pause, reporting
 * each state through `onChange`: searching at once, keeping `previous`
 * results on screen meanwhile, then the new results or a failure. Returns a
 * cancel function that aborts the request, after which nothing more is
 * reported.
 */
function _startGadgetSearch(
  options: Readonly<{
    workspaceId: string;
    query: string;
    previous: GadgetSearchState;
    onChange: (state: GadgetSearchState) => void;
  }>,
): () => void {
  const { workspaceId, query, onChange } = options;
  const controller = new AbortController();
  // A failed search carries no gadgets, so nothing stale comes back here.
  onChange({
    gadgets: options.previous.gadgets,
    isSearching: true,
    searchFailed: false,
  });
  const timeoutId = setTimeout(() => {
    void searchGadgets({
      workspaceId,
      query,
      limit: GADGET_SEARCH_LIMIT,
      signal: controller.signal,
    }).then(
      (gadgets) => {
        if (!controller.signal.aborted) {
          onChange({ gadgets, isSearching: false, searchFailed: false });
        }
      },
      () => {
        if (!controller.signal.aborted) {
          onChange({ gadgets: [], isSearching: false, searchFailed: true });
        }
      },
    );
  }, GADGET_SEARCH_DEBOUNCE_MS);
  return () => {
    controller.abort();
    clearTimeout(timeoutId);
  };
}

/** The search results the variant offers: the chat leaves out cases. */
function _filterGadgetsForVariant({
  gadgets,
  variant,
}: {
  gadgets: readonly GadgetSearchResult[];
  variant: MentionMenuVariant;
}): readonly GadgetSearchResult[] {
  return variant === "chat"
    ? gadgets.filter((result) => {
        return isChatMentionType(result.ref.gadgetType);
      })
    : gadgets;
}

function _buildListProps({
  props,
  search,
  variant,
}: {
  props: SuggestionProps<MentionCandidate>;
  search: GadgetSearchState;
  variant: MentionMenuVariant;
}): MentionMenuListProps {
  return {
    variant,
    groups: buildMentionMenuGroups({
      gadgets: _filterGadgetsForVariant({ gadgets: search.gadgets, variant }),
      people: props.items,
    }),
    isSearching: search.isSearching,
    searchFailed: search.searchFailed,
    clientRect: props.clientRect,
    command: (selection) => {
      _insertSelection({
        editor: props.editor,
        range: props.range,
        selection,
        variant,
      });
    },
    editingArea: props.editor.view.dom,
  };
}

/** Whether a search repeats the last one, for the same workspace and query. */
function _isRepeatSearch({
  lastSearch,
  workspaceId,
  query,
}: {
  lastSearch: { workspaceId?: string; query?: string };
  workspaceId: string | undefined;
  query: string;
}): boolean {
  return workspaceId === lastSearch.workspaceId && query === lastSearch.query;
}

/**
 * The gadget search behind the `@` menu. `restart` searches for a new query,
 * cancelling any search in flight, and does nothing when neither the query
 * nor the workspace changed (the caret only moved). Without a workspace it
 * reports idle. `cancel` aborts and forgets everything, for when the menu
 * closes.
 */
function _createGadgetSearchSession({
  getWorkspaceId,
  onChange,
}: {
  getWorkspaceId: () => string | undefined;
  onChange: (state: GadgetSearchState) => void;
}) {
  let state = IDLE_SEARCH;
  let lastSearch: { workspaceId?: string; query?: string } = {};
  let cancelSearch = () => {};
  const report = (nextState: GadgetSearchState) => {
    state = nextState;
    onChange(nextState);
  };
  return {
    getState: () => {
      return state;
    },
    restart: (query: string) => {
      const workspaceId = getWorkspaceId();
      if (_isRepeatSearch({ lastSearch, workspaceId, query })) {
        return;
      }
      lastSearch = { workspaceId, query };
      cancelSearch();
      cancelSearch = () => {};
      if (!workspaceId) {
        report(IDLE_SEARCH);
        return;
      }
      cancelSearch = _startGadgetSearch({
        workspaceId,
        query,
        previous: state,
        onChange: report,
      });
    },
    cancel: () => {
      cancelSearch();
      lastSearch = {};
      state = IDLE_SEARCH;
    },
  };
}

/**
 * Mounts the `@` menu while a query is open and keeps it in step with the
 * query: people filter at once, and gadgets reload through a debounced
 * search whenever a workspace is known.
 */
/** The mounted `@` list and the latest suggestion props a rerender reads. */
type MentionMenuRendererState = {
  renderer:
    | ReactRenderer<MentionMenuListHandle, MentionMenuListProps>
    | undefined;
  latestProps: SuggestionProps<MentionCandidate> | undefined;
};

type GadgetSearchSession = ReturnType<typeof _createGadgetSearchSession>;

/** Mounts the `@` list for the current props and appends it to the page. */
function _mountMentionMenu({
  props,
  search,
  variant,
}: {
  props: SuggestionProps<MentionCandidate>;
  search: GadgetSearchState;
  variant: MentionMenuVariant;
}): ReactRenderer<MentionMenuListHandle, MentionMenuListProps> {
  const renderer = new ReactRenderer(MentionMenuList, {
    props: _buildListProps({ props, search, variant }),
    editor: props.editor,
  });
  document.body.appendChild(renderer.element);
  return renderer;
}

/** Pushes the latest candidates and gadget search into the mounted list. */
function _rerenderMentionMenu({
  state,
  variant,
  gadgetSearch,
}: {
  state: MentionMenuRendererState;
  variant: MentionMenuVariant;
  gadgetSearch: GadgetSearchSession;
}): void {
  if (state.latestProps) {
    state.renderer?.updateProps(
      _buildListProps({
        props: state.latestProps,
        search: gadgetSearch.getState(),
        variant,
      }),
    );
  }
}

/**
 * Mounts the `@` menu while a query is open and keeps it in step with the
 * query: people filter at once, and gadgets reload through a debounced
 * search whenever a workspace is known.
 */
function _createMentionMenuRenderer({
  getWorkspaceId,
  variant,
}: {
  getWorkspaceId: () => string | undefined;
  variant: MentionMenuVariant;
}) {
  const state: MentionMenuRendererState = {
    renderer: undefined,
    latestProps: undefined,
  };
  const gadgetSearch: GadgetSearchSession = _createGadgetSearchSession({
    getWorkspaceId,
    onChange: () => {
      _rerenderMentionMenu({ state, variant, gadgetSearch });
    },
  });

  return {
    onStart: (props: SuggestionProps<MentionCandidate>) => {
      state.latestProps = props;
      state.renderer = _mountMentionMenu({
        props,
        search: gadgetSearch.getState(),
        variant,
      });
      gadgetSearch.restart(props.query);
    },
    onUpdate: (props: SuggestionProps<MentionCandidate>) => {
      state.latestProps = props;
      _rerenderMentionMenu({ state, variant, gadgetSearch });
      gadgetSearch.restart(props.query);
    },
    // The suggestion plugin closes the list on Escape itself, by calling
    // `onExit`, so only list navigation is forwarded here.
    onKeyDown: ({ event }: { event: KeyboardEvent }) => {
      return state.renderer?.ref?.onKeyDown(event) ?? false;
    },
    onExit: () => {
      gadgetSearch.cancel();
      state.latestProps = undefined;
      state.renderer?.element.remove();
      state.renderer?.destroy();
      state.renderer = undefined;
    },
  };
}

/**
 * Suggestion options for the `@` menu. The default `comment` variant is the
 * comment composer's: workspace members and, when `getWorkspaceId` returns a
 * workspace, the gadgets the author can open there. The `chat` variant
 * offers no members and drops cases from the search, so it needs no
 * `getCandidates`. Both getters are read on every keystroke, so the menu
 * follows the latest members and workspace. Without a workspace the gadget
 * search never runs.
 */
export function createMentionMenuSuggestion(
  options: Readonly<{
    getCandidates?: () => readonly MentionCandidate[];
    getWorkspaceId: () => string | undefined;
    /** Defaults to `comment`. */
    variant?: MentionMenuVariant;
  }>,
): MentionOptions["suggestion"] {
  const variant = options.variant ?? "comment";
  return {
    char: "@",
    items: ({ query }) => {
      return variant === "chat"
        ? []
        : filterMentionCandidates(options.getCandidates?.() ?? [], query);
    },
    render: () => {
      return _createMentionMenuRenderer({
        getWorkspaceId: options.getWorkspaceId,
        variant,
      });
    },
  };
}
