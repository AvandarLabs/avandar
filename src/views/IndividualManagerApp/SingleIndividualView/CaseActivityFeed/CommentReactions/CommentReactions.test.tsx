import { SyncBindError } from "@avandar/sync";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentReactionClient } from "@/clients/comments/CommentReactionClient";
import { fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { notifyError } from "@/utils/notifications/notify";
import { CommentReactions } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CommentReactions/CommentReactions";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { ActivityFeedEntry } from "@/clients/activity/ActivityEventClient";
import type { CaseActivityFeedData } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { ReactNode } from "react";

// A Mantine toast leaves a timer that can outlive this file.
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});

const COMMENT = {
  id: "c1",
  individualId: "i1",
  workspaceId: "w1",
} as Comment.T;

const MY_LIKE = {
  commentId: "c1",
  id: "r1",
  kind: "like",
  userId: "u1",
} as CommentReaction.T;

/** What an insert gets when another page saved the reaction first. */
const CONFLICT = new SyncBindError({
  code: "row_already_exists",
  message: "An item with the same details already exists.",
});

const FEED_QUERY_KEY = [
  ...buildCaseActivityFeedQueryKey("i1" as Individual.Id),
  ["comment_created"],
];

function _createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function _createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function _renderReactions({
  reactions,
  queryClient = _createQueryClient(),
}: {
  reactions: readonly CommentReaction.T[];
  queryClient?: ReturnType<typeof _createQueryClient>;
}) {
  return render(
    <CommentReactions
      comment={COMMENT}
      reactions={reactions}
      currentUserId={"u1" as CommentReaction.T["userId"]}
      getMemberName={() => {
        return "Dana";
      }}
    />,
    { wrapper: _createWrapper(queryClient) },
  );
}

function _getCachedReactions(
  queryClient: QueryClient,
): readonly CommentReaction.T[] | undefined {
  return queryClient.getQueryData<CaseActivityFeedData>(FEED_QUERY_KEY)
    ?.pages[0]?.entries[0]?.reactions;
}

/**
 * The open reaction picker. Mantine hides a popover whose target has no
 * layout, which is every element in jsdom, so its contents are queried with
 * `hidden: true` the way `pickMantineSelectOption` does.
 */
function _findPicker(): Promise<HTMLElement> {
  return screen.findByRole("group", { name: "Reactions", hidden: true });
}

beforeEach(() => {
  // The person has no saved reaction unless a test says so.
  vi.spyOn(CommentReactionClient, "getAll").mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(notifyError).mockClear();
});

/** Opens the picker of the button and picks another reaction in it. */
async function _pickReaction(options: {
  buttonName: string;
  pickedName: string;
}): Promise<void> {
  fireEvent.keyDown(screen.getByRole("button", { name: options.buttonName }), {
    key: "ArrowDown",
  });
  const picker = await _findPicker();
  fireEvent.click(
    within(picker).getByRole("button", {
      name: options.pickedName,
      hidden: true,
    }),
  );
}

describe("CommentReactions", () => {
  it("posts a Like with one click", async () => {
    const insertSpy = vi
      .spyOn(CommentReactionClient, "insert")
      .mockResolvedValue({} as CommentReaction.T);
    _renderReactions({ reactions: [] });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(insertSpy).toHaveBeenCalledWith({
        data: {
          commentId: "c1",
          kind: "like",
          userId: "u1",
          workspaceId: "w1",
        },
      });
    });
  });

  it("changes the reaction that another page saved in the meantime", async () => {
    vi.mocked(CommentReactionClient.getAll)
      .mockResolvedValueOnce([])
      .mockResolvedValue([MY_LIKE]);
    const insertSpy = vi
      .spyOn(CommentReactionClient, "insert")
      .mockRejectedValue(CONFLICT);
    const updateSpy = vi
      .spyOn(CommentReactionClient, "update")
      .mockResolvedValue({ ...MY_LIKE, kind: "celebrate" });
    _renderReactions({ reactions: [] });
    await _pickReaction({ buttonName: "Like", pickedName: "Celebrate" });
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledExactlyOnceWith({
        from: MY_LIKE,
        data: { kind: "celebrate" },
      });
    });
    expect(insertSpy).toHaveBeenCalledTimes(1);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("says that the reaction was not saved after a second conflict", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const insertSpy = vi
      .spyOn(CommentReactionClient, "insert")
      .mockRejectedValue(CONFLICT);
    _renderReactions({ reactions: [] });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(notifyError).toHaveBeenCalledExactlyOnceWith(
        "Your reaction could not be saved. Try again.",
      );
    });
    expect(insertSpy).toHaveBeenCalledTimes(2);
  });

  it("shows the total and your current reaction", () => {
    _renderReactions({ reactions: [{ ...MY_LIKE, kind: "celebrate" }] });
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("1 reaction")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Celebrate" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("removes your reaction when you click it again", async () => {
    vi.mocked(CommentReactionClient.getAll).mockResolvedValue([MY_LIKE]);
    const bulkDeleteSpy = vi
      .spyOn(CommentReactionClient, "bulkDelete")
      .mockResolvedValue(undefined);
    _renderReactions({ reactions: [MY_LIKE] });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(bulkDeleteSpy).toHaveBeenCalledWith({ from: [MY_LIKE] });
    });
  });

  it("leaves no reaction when you un-react right after reacting", async () => {
    let serverReactions: CommentReaction.T[] = [];
    vi.spyOn(CommentReactionClient, "insert").mockImplementation(
      async ({ data }) => {
        const savedReaction = { ...data, id: "server-id" } as CommentReaction.T;
        serverReactions = [savedReaction];
        return savedReaction;
      },
    );
    vi.mocked(CommentReactionClient.getAll).mockImplementation(async () => {
      return serverReactions;
    });
    vi.spyOn(CommentReactionClient, "bulkDelete").mockImplementation(
      async ({ from }) => {
        serverReactions = serverReactions.filter((reaction) => {
          return !from.some((deleted) => {
            return deleted.id === reaction.id;
          });
        });
      },
    );
    const deleteSpy = vi.spyOn(CommentReactionClient, "delete");
    const { rerender } = _renderReactions({ reactions: [] });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(serverReactions).toHaveLength(1);
    });
    // The feed still shows the optimistic reaction, which has no server id.
    rerender(
      <CommentReactions
        comment={COMMENT}
        reactions={[{ ...MY_LIKE, id: "optimistic-id" as CommentReaction.Id }]}
        currentUserId={"u1" as CommentReaction.T["userId"]}
        getMemberName={() => {
          return "Dana";
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Like" })).not.toHaveAttribute(
        "aria-busy",
        "true",
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(serverReactions).toEqual([]);
    });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("returns focus to the reaction button after picking from the keyboard", async () => {
    vi.spyOn(CommentReactionClient, "insert").mockImplementation(() => {
      return new Promise(() => {});
    });
    _renderReactions({ reactions: [] });
    const reactionButton = screen.getByRole("button", { name: "Like" });
    reactionButton.focus();
    fireEvent.keyDown(reactionButton, { key: "ArrowDown" });
    const picker = await _findPicker();
    fireEvent.click(
      within(picker).getByRole("button", { name: "Celebrate", hidden: true }),
    );
    await waitFor(() => {
      expect(reactionButton).toHaveFocus();
    });
    expect(reactionButton).toHaveAttribute("aria-busy", "true");
  });

  it("focuses your current reaction when the picker opens from the keyboard", async () => {
    _renderReactions({ reactions: [{ ...MY_LIKE, kind: "support" }] });
    fireEvent.keyDown(screen.getByRole("button", { name: "Support" }), {
      key: "ArrowDown",
    });
    const picker = await _findPicker();
    await waitFor(() => {
      expect(
        within(picker).getByRole("button", { name: "Support", hidden: true }),
      ).toHaveFocus();
    });
  });

  it("swaps your reaction from the picker", async () => {
    vi.mocked(CommentReactionClient.getAll).mockResolvedValue([MY_LIKE]);
    const insertSpy = vi.spyOn(CommentReactionClient, "insert");
    const updateSpy = vi
      .spyOn(CommentReactionClient, "update")
      .mockResolvedValue({ ...MY_LIKE, kind: "celebrate" });
    _renderReactions({ reactions: [MY_LIKE] });
    await _pickReaction({ buttonName: "Like", pickedName: "Celebrate" });
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledExactlyOnceWith({
        from: MY_LIKE,
        data: { kind: "celebrate" },
      });
    });
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("shows your reaction at once and rolls it back when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const queryClient = _createQueryClient();
    queryClient.setQueryData<CaseActivityFeedData>(FEED_QUERY_KEY, {
      pageParams: [undefined],
      pages: [
        {
          hasMore: false,
          entries: [
            {
              comment: COMMENT as Comment.T | undefined,
              reactions: [] as CommentReaction.T[],
            } as ActivityFeedEntry,
          ],
        },
      ],
    });
    let rejectInsert: (error: Error) => void = () => {};
    vi.spyOn(CommentReactionClient, "insert").mockImplementation(() => {
      return new Promise((_resolve, reject) => {
        rejectInsert = reject;
      });
    });
    _renderReactions({ reactions: [], queryClient });
    fireEvent.click(screen.getByRole("button", { name: "Like" }));
    await waitFor(() => {
      expect(_getCachedReactions(queryClient)).toEqual([
        expect.objectContaining({ kind: "like", userId: "u1" }),
      ]);
    });
    await waitFor(() => {
      expect(CommentReactionClient.insert).toHaveBeenCalledTimes(1);
    });
    rejectInsert(new Error("offline"));
    await waitFor(() => {
      expect(_getCachedReactions(queryClient)).toEqual([]);
    });
  });
});
