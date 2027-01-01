import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { richTextToPlainText } from "$/models/RichTextDocument/RichTextDocument";
import { CommentClient } from "@/clients/comments/CommentClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Editor } from "@tiptap/core";
import type { ReactElement, ReactNode } from "react";
import type { MockInstance } from "vitest";

const { isOnline, signedInUser } = vi.hoisted(() => {
  return {
    isOnline: { value: true },
    signedInUser: { id: "u1" as string | undefined },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return isOnline.value;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return signedInUser.id === undefined
        ? undefined
        : { id: signedInUser.id };
    },
  };
});

// A Mantine toast leaves a timer that can outlive this file.
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});

function _wrapper({ children }: { children: ReactNode }): ReactElement {
  return (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
}

const COMPOSER = (
  <CaseActivityComposer
    workspaceId={"w1" as Workspace.Id}
    individualId={"i1" as Individual.Id}
    mentionCandidates={[]}
  />
);

function _storeDraft(
  options: Readonly<{ userId: string; text: string }>,
): void {
  const { userId, text } = options;
  window.localStorage.setItem(
    `ava:case-activity-draft:${userId}:w1:i1`,
    JSON.stringify({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    }),
  );
}

function _readDraftText(userId: string): string | undefined {
  const text = window.localStorage.getItem(
    `ava:case-activity-draft:${userId}:w1:i1`,
  );
  return text === null
    ? undefined
    : richTextToPlainText(JSON.parse(text).document);
}

function _getEditor(): Editor {
  // oxlint-disable-next-line avandar/no-double-assertion -- editor on DOM
  const box = screen.getByRole("textbox") as unknown as { editor: Editor };
  return box.editor;
}

/** Types at the start of the box. */
function _type(text: string): void {
  act(() => {
    _getEditor().commands.insertContentAt(1, text);
  });
}

/** Removes the first character of the box. */
function _deleteFirstCharacter(): void {
  act(() => {
    _getEditor().commands.deleteRange({ from: 1, to: 2 });
  });
}

/** Lets the delay pass after which typing is stored. */
async function _waitUntilDraftIs(text: string): Promise<void> {
  await waitFor(() => {
    expect(_readDraftText("u1")).toBe(text);
  });
}

function _spyOnInsert(): MockInstance<typeof CommentClient.insert> {
  return vi.spyOn(CommentClient, "insert");
}

/** Presses **Post** and waits until the insert got its answer. */
async function _postAndSettle(
  insert: MockInstance<typeof CommentClient.insert>,
): Promise<Parameters<typeof CommentClient.insert>[0]> {
  const callCount = insert.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Post" }));
  await waitFor(() => {
    expect(insert).toHaveBeenCalledTimes(callCount + 1);
  });
  await act(async () => {
    await Promise.allSettled([insert.mock.results[callCount]?.value]);
  });
  await waitFor(() => {
    expect(screen.getByRole("textbox")).toHaveAttribute(
      "contenteditable",
      "true",
    );
  });
  return insert.mock.calls[callCount]![0];
}

afterEach(() => {
  isOnline.value = true;
  signedInUser.id = "u1";
  vi.restoreAllMocks();
  vi.mocked(notifyError).mockClear();
  window.localStorage.clear();
});

describe("CaseActivityComposer", () => {
  it("announces going offline in a status region that stays mounted", () => {
    const { rerender } = render(
      <CaseActivityComposer
        workspaceId={"w1" as Workspace.Id}
        individualId={"i1" as Individual.Id}
        mentionCandidates={[]}
      />,
      { wrapper: _wrapper },
    );
    const statusRegion = screen.getByRole("status");
    expect(statusRegion).toBeEmptyDOMElement();
    isOnline.value = false;
    rerender(
      <CaseActivityComposer
        workspaceId={"w1" as Workspace.Id}
        individualId={"i1" as Individual.Id}
        mentionCandidates={[]}
      />,
    );
    expect(statusRegion).toHaveTextContent(/You're offline/);
  });

  it("restores the draft saved for this case", () => {
    window.localStorage.setItem(
      "ava:case-activity-draft:u1:w1:i1",
      JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Unsent contact list" }],
          },
        ],
      }),
    );
    render(
      <CaseActivityComposer
        workspaceId={"w1" as Workspace.Id}
        individualId={"i1" as Individual.Id}
        mentionCandidates={[]}
      />,
      { wrapper: _wrapper },
    );
    expect(screen.getByText("Unsent contact list")).toBeInTheDocument();
  });

  it("shows the other case's draft after a switch", () => {
    _storeDraft({ userId: "u1", text: "First case" });
    const { rerender } = render(COMPOSER, { wrapper: _wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^First case$/);
    rerender(
      <CaseActivityComposer
        workspaceId={"w1" as Workspace.Id}
        individualId={"i2" as Individual.Id}
        mentionCandidates={[]}
      />,
    );
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
  });

  it("explains that the draft is kept and blocks posting while offline", () => {
    isOnline.value = false;
    window.localStorage.setItem(
      "ava:case-activity-draft:u1:w1:i1",
      JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Offline note" }],
          },
        ],
      }),
    );
    render(
      <CaseActivityComposer
        workspaceId={"w1" as Workspace.Id}
        individualId={"i1" as Individual.Id}
        mentionCandidates={[]}
      />,
      { wrapper: _wrapper },
    );
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
  });
});

describe("CaseActivityComposer when another person signs in", () => {
  let signInAs: (userId: string | undefined) => void;

  beforeEach(() => {
    _storeDraft({ userId: "ben", text: "ben draft" });
    signedInUser.id = "ana";
    const { rerender } = render(COMPOSER, { wrapper: _wrapper });
    signInAs = (userId) => {
      signedInUser.id = userId;
      rerender(COMPOSER);
    };
  });

  it("shows and changes only the new person's draft", async () => {
    _type("unsent");
    signInAs("ben");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^ben draft$/);
    _type("new ");
    await waitFor(() => {
      expect(_readDraftText("ben")).toBe("new ben draft");
    });
    expect(_readDraftText("ana")).toBe("unsent");
  });

  it("is empty while nobody is signed in", async () => {
    _type("unsent");
    signInAs(undefined);
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    _type("nobody's text");
    signInAs("ben");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^ben draft$/);
    _type("new ");
    await waitFor(() => {
      expect(_readDraftText("ben")).toBe("new ben draft");
    });
    expect(_readDraftText("ana")).toBe("unsent");
  });

  it("shows the author their unsent text when they come back", () => {
    _type("unsent");
    signInAs("ben");
    signInAs("ana");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^unsent$/);
  });

  it.each([
    ["is posted", undefined],
    ["is refused", "unsent"],
  ])(
    "leaves the new person's box and draft alone when an earlier update %s",
    async (outcome, anasDraft) => {
      const post = Promise.withResolvers<Comment.T>();
      const insert = vi
        .spyOn(CommentClient, "insert")
        .mockReturnValue(post.promise);
      _type("unsent");
      fireEvent.click(screen.getByRole("button", { name: "Post" }));
      await waitFor(() => {
        expect(insert).toHaveBeenCalledTimes(1);
      });
      signInAs("ben");
      await act(async () => {
        if (outcome === "is posted") {
          post.resolve({} as Comment.T);
        } else {
          post.reject(new Error("offline"));
        }
      });
      _type("new ");
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
        expect(_readDraftText("ben")).toBe("new ben draft");
      });
      expect(screen.getByRole("textbox")).toHaveTextContent(/^new ben draft$/);
      expect(_readDraftText("ana")).toBe(anasDraft);
    },
  );
});

describe("CaseActivityComposer when an update is posted again", () => {
  it("sends the same IDs and values after a lost answer and a reload", async () => {
    const insert = _spyOnInsert().mockRejectedValue(new Error("lost answer"));
    const { unmount } = render(COMPOSER, { wrapper: _wrapper });
    _type("Called the clinic");
    const firstAttempt = await _postAndSettle(insert);
    unmount();

    render(COMPOSER, { wrapper: _wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");

    expect(await _postAndSettle(insert)).toEqual(firstAttempt);
    expect(firstAttempt.intention).toEqual({
      operationId: expect.any(String),
      recordId: expect.any(String),
    });
  });

  it("keeps the intention when a typed letter is removed again", async () => {
    const insert = _spyOnInsert().mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: _wrapper });
    _type("Called the clinic");
    const firstAttempt = await _postAndSettle(insert);
    _type("x");
    await _waitUntilDraftIs("xCalled the clinic");
    _deleteFirstCharacter();
    await _waitUntilDraftIs("Called the clinic");

    expect(await _postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("posts once when the box is emptied and the deletion is undone", async () => {
    const insert = _spyOnInsert().mockRejectedValueOnce(
      new Error("lost answer"),
    );
    _storeDraft({ userId: "u1", text: "Called the clinic" });
    render(COMPOSER, { wrapper: _wrapper });
    const firstAttempt = await _postAndSettle(insert);
    act(() => {
      _getEditor().chain().selectAll().deleteSelection().run();
    });
    await waitFor(() => {
      expect(_readDraftText("u1") ?? "").toBe("");
    });
    act(() => {
      _getEditor().commands.undo();
    });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");

    insert.mockResolvedValue({} as Comment.T);
    expect(await _postAndSettle(insert)).toEqual(firstAttempt);
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(_readDraftText("u1")).toBeUndefined();
  });

  it("opens an empty box again when the unsent text was deleted", async () => {
    const insert = _spyOnInsert().mockRejectedValue(new Error("lost answer"));
    _storeDraft({ userId: "u1", text: "Called the clinic" });
    const { unmount } = render(COMPOSER, { wrapper: _wrapper });
    const firstAttempt = await _postAndSettle(insert);
    act(() => {
      _getEditor().chain().selectAll().deleteSelection().run();
    });
    unmount();

    render(COMPOSER, { wrapper: _wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    _type("Called the clinic");
    expect(await _postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("gives changed text a new intention", async () => {
    const insert = _spyOnInsert().mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: _wrapper });
    _type("Called the clinic");
    const firstAttempt = await _postAndSettle(insert);
    _type("Twice: ");

    const secondAttempt = await _postAndSettle(insert);
    expect(secondAttempt.data.bodyText).toBe("Twice: Called the clinic");
    expect(secondAttempt.intention!.recordId).not.toBe(
      firstAttempt.intention!.recordId,
    );
    expect(secondAttempt.intention!.operationId).not.toBe(
      firstAttempt.intention!.operationId,
    );
  });

  it("gives the same words a new intention after a success", async () => {
    const insert = _spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: _wrapper });
    _type("No answer");
    const firstAttempt = await _postAndSettle(insert);
    _type("No answer");

    const secondAttempt = await _postAndSettle(insert);
    expect(secondAttempt.data).toEqual(firstAttempt.data);
    expect(secondAttempt.intention).not.toEqual(firstAttempt.intention);
  });

  it("sends the first plain text again when a mentioned person was renamed", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const renderWithMemberName = (displayName: string) => {
      return render(
        <CaseActivityComposer
          workspaceId={"w1" as Workspace.Id}
          individualId={"i1" as Individual.Id}
          mentionCandidates={[
            { userId, displayName, email: "priya@example.org" },
          ]}
        />,
        { wrapper: _wrapper },
      );
    };
    const insert = _spyOnInsert().mockRejectedValue(new Error("lost answer"));
    const { unmount } = renderWithMemberName("Priya Natarajan");
    act(() => {
      _getEditor().commands.insertContentAt(1, [
        { type: "text", text: "Ask " },
        { type: "userMention", attrs: { id: userId } },
      ]);
    });
    const firstAttempt = await _postAndSettle(insert);
    expect(firstAttempt.data.bodyText).toBe("Ask @Priya Natarajan");
    unmount();

    renderWithMemberName("Priya Shah");
    expect(await _postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("posts when this device refuses to store the draft", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    const insert = _spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: _wrapper });
    _type("Called the clinic");

    const attempt = await _postAndSettle(insert);
    expect(attempt.data.bodyText).toBe("Called the clinic");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
  });
});

describe("CaseActivityComposer when its box is opened again during a post", () => {
  let insert: MockInstance<typeof CommentClient.insert>;
  let post: PromiseWithResolvers<Comment.T>;

  /** Posts an update, leaves before the answer, and comes back. */
  async function _postLeaveAndReturn(): Promise<void> {
    post = Promise.withResolvers<Comment.T>();
    insert = _spyOnInsert().mockReturnValue(post.promise);
    const { unmount } = render(COMPOSER, { wrapper: _wrapper });
    _type("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    unmount();
    render(COMPOSER, { wrapper: _wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
  }

  async function _succeed(): Promise<void> {
    await act(async () => {
      post.resolve({} as Comment.T);
    });
  }

  it("inserts once and empties the box that came back", async () => {
    await _postLeaveAndReturn();
    await _succeed();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(_readDraftText("u1")).toBeUndefined();
  });

  it("sends the same IDs when the box that came back is posted first", async () => {
    await _postLeaveAndReturn();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    await _succeed();

    expect(insert.mock.calls[0]?.[0].intention).toBeDefined();
    expect(insert.mock.calls[1]).toEqual(insert.mock.calls[0]);
    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
  });

  it("keeps newly typed text and gives it a new intention", async () => {
    await _postLeaveAndReturn();
    _type("New: ");
    await _waitUntilDraftIs("New: Called the clinic");
    await _succeed();

    expect(screen.getByRole("textbox")).toHaveTextContent(
      "New: Called the clinic",
    );
    expect(_readDraftText("u1")).toBe("New: Called the clinic");
    // Typing back to the text that was posted starts another comment.
    act(() => {
      _getEditor().commands.deleteRange({ from: 1, to: 6 });
    });
    insert.mockResolvedValue({} as Comment.T);
    const nextAttempt = await _postAndSettle(insert);
    expect(nextAttempt.data).toEqual(insert.mock.calls[0]![0].data);
    expect(nextAttempt.intention).not.toEqual(
      insert.mock.calls[0]![0].intention,
    );
  });

  it("keeps the text when the post fails", async () => {
    await _postLeaveAndReturn();
    await act(async () => {
      post.reject(new Error("offline"));
    });

    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
    expect(_readDraftText("u1")).toBe("Called the clinic");
    expect(notifyError).toHaveBeenCalledTimes(1);
  });

  it("keeps the same words written again when the first send is answered late", async () => {
    await _postLeaveAndReturn();
    insert.mockResolvedValue({} as Comment.T);
    await _postAndSettle(insert);
    _type("Called the clinic");
    await _waitUntilDraftIs("Called the clinic");
    await _succeed();

    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
    expect(_readDraftText("u1")).toBe("Called the clinic");
  });

  it("logs a failed send without a message when the box that came back posted the update", async () => {
    const logError = vi.spyOn(Logger, "error").mockImplementation(() => {});
    await _postLeaveAndReturn();
    insert.mockResolvedValue({} as Comment.T);
    await _postAndSettle(insert);
    const lostAnswer = new Error("lost answer");
    await act(async () => {
      post.reject(lostAnswer);
    });

    await waitFor(() => {
      expect(logError).toHaveBeenCalledWith(lostAnswer, expect.anything());
    });
    expect(notifyError).not.toHaveBeenCalled();
  });

  it.each([
    {
      whose: "another person",
      userId: "ben",
      workspaceId: "w1",
      individualId: "i1",
    },
    {
      whose: "another case",
      userId: "u1",
      workspaceId: "w1",
      individualId: "i2",
    },
    {
      whose: "another workspace",
      userId: "u1",
      workspaceId: "w2",
      individualId: "i1",
    },
  ])(
    "leaves the same words in the box of $whose alone",
    async ({ userId, workspaceId, individualId }) => {
      post = Promise.withResolvers<Comment.T>();
      insert = _spyOnInsert().mockReturnValue(post.promise);
      const { unmount } = render(COMPOSER, { wrapper: _wrapper });
      _type("No answer");
      fireEvent.click(screen.getByRole("button", { name: "Post" }));
      await waitFor(() => {
        expect(insert).toHaveBeenCalledTimes(1);
      });
      unmount();
      signedInUser.id = userId;
      render(
        <CaseActivityComposer
          workspaceId={workspaceId as Workspace.Id}
          individualId={individualId as Individual.Id}
          mentionCandidates={[]}
        />,
        { wrapper: _wrapper },
      );
      _type("No answer");
      await _succeed();

      expect(screen.getByRole("textbox")).toHaveTextContent(/^No answer$/);
    },
  );
});
