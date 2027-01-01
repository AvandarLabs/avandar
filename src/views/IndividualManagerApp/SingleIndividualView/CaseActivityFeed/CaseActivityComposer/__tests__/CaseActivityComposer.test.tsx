import { sleep } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentClient } from "@/clients/comments/CommentClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import {
  wrapper,
  storeDraft,
  readDraftText,
  typeInBox,
  spyOnInsert,
  spyOnFeedRefresh,
  postAndSettle,
  COMPOSER,
  DELETED_COMMENT,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/__tests__/CaseActivityComposer.fixtures";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import { CaseActivityDraftStorage } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";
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
      { wrapper: wrapper },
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
      { wrapper: wrapper },
    );
    expect(screen.getByText("Unsent contact list")).toBeInTheDocument();
  });

  it("shows the other case's draft after a switch", () => {
    storeDraft({ userId: "u1", text: "First case" });
    const { rerender } = render(COMPOSER, { wrapper: wrapper });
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
      { wrapper: wrapper },
    );
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
  });
});

describe("CaseActivityComposer when another person signs in", () => {
  let signInAs: (userId: string | undefined) => void;

  beforeEach(() => {
    storeDraft({ userId: "ben", text: "ben draft" });
    signedInUser.id = "ana";
    const { rerender } = render(COMPOSER, { wrapper: wrapper });
    signInAs = (userId) => {
      signedInUser.id = userId;
      rerender(COMPOSER);
    };
  });

  it("shows and changes only the new person's draft", async () => {
    typeInBox("unsent");
    signInAs("ben");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^ben draft$/);
    typeInBox("new ");
    await waitFor(() => {
      expect(readDraftText("ben")).toBe("new ben draft");
    });
    expect(readDraftText("ana")).toBe("unsent");
  });

  it("is empty while nobody is signed in", async () => {
    typeInBox("unsent");
    signInAs(undefined);
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    typeInBox("nobody's text");
    signInAs("ben");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^ben draft$/);
    typeInBox("new ");
    await waitFor(() => {
      expect(readDraftText("ben")).toBe("new ben draft");
    });
    expect(readDraftText("ana")).toBe("unsent");
  });

  it("shows the author their unsent text when they come back", () => {
    typeInBox("unsent");
    signInAs("ben");
    signInAs("ana");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^unsent$/);
  });

  it("names the person who pressed Post as the author when another signs in at once", async () => {
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    typeInBox("unsent");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    signInAs("ben");
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    expect(insert.mock.calls[0]![0].data.authorUserId).toBe("ana");
  });

  it("names no author while nobody is signed in", async () => {
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    signInAs(undefined);
    typeInBox("nobody's text");
    const { data } = await postAndSettle(insert);
    expect(data.bodyText).toBe("nobody's text");
    expect(data.authorUserId).toBeUndefined();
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
      typeInBox("unsent");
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
      typeInBox("new ");
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
        expect(readDraftText("ben")).toBe("new ben draft");
      });
      expect(screen.getByRole("textbox")).toHaveTextContent(/^new ben draft$/);
      expect(readDraftText("ana")).toBe(anasDraft);
    },
  );
});

describe("CaseActivityComposer when a comment that was deleted is posted again", () => {
  let insert: MockInstance<typeof CommentClient.insert>;
  let refreshFeed: MockInstance<QueryClient["invalidateQueries"]>;
  let refresh: PromiseWithResolvers<void>;
  let storedAuthors: string[];
  let signInAs: (userId: string | undefined) => void;

  /** Ends the refresh after the first send, and waits for the second one. */
  const _finishRefresh = async (): Promise<void> => {
    await act(async () => {
      refresh.resolve();
    });
    await waitFor(() => {
      expect(refreshFeed).toHaveBeenCalledTimes(2);
    });
  };

  beforeEach(async () => {
    vi.spyOn(Logger, "error").mockImplementation(() => {});
    refresh = Promise.withResolvers<void>();
    refreshFeed = spyOnFeedRefresh().mockReturnValueOnce(refresh.promise);
    storedAuthors = [];
    // Like the database, it stores only comments by whoever is signed in, and
    // takes that person as the author when none is named.
    insert = spyOnInsert().mockImplementation(async ({ data }) => {
      const author = data.authorUserId ?? signedInUser.id;
      if (author === undefined || author !== signedInUser.id) {
        throw Object.assign(new Error("not allowed"), { code: "42501" });
      }
      if (insert.mock.calls.length === 1) {
        return DELETED_COMMENT;
      }
      storedAuthors.push(author);
      return {} as Comment.T;
    });
    storeDraft({ userId: "ben", text: "ben draft" });
    signedInUser.id = "ana";
    const { rerender } = render(COMPOSER, { wrapper: wrapper });
    signInAs = (userId) => {
      signedInUser.id = userId;
      rerender(COMPOSER);
    };
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(refreshFeed).toHaveBeenCalledTimes(1);
    });
  });

  it("stores one comment by the author who stays signed in", async () => {
    await _finishRefresh();
    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
    expect(storedAuthors).toEqual(["ana"]);
    expect(readDraftText("ana")).toBeUndefined();
  });

  it("names the same author in both sends when another person signs in between", async () => {
    signInAs("ben");
    typeInBox("new ");
    await _finishRefresh();

    const authors = insert.mock.calls.map(([{ data }]) => {
      return data.authorUserId;
    });
    expect(authors).toEqual(["ana", "ana"]);
    expect(storedAuthors).toEqual([]);
    const anasDraft = CaseActivityDraftStorage.load({
      userId: "ana",
      workspaceId: "w1",
      individualId: "i1",
    });
    expect(readDraftText("ana")).toBe("Called the clinic");
    expect(anasDraft?.attempt?.intention).toEqual(
      insert.mock.calls[1]![0].intention,
    );
    await waitFor(() => {
      expect(readDraftText("ben")).toBe("new ben draft");
    });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^new ben draft$/);
  });

  it.each([
    ["another person", "ben"],
    ["nobody", undefined],
  ])(
    "keeps the text for its author, who posts it once, when %s was signed in",
    async (_who, userId) => {
      signInAs(userId);
      await _finishRefresh();
      expect(storedAuthors).toEqual([]);

      signInAs("ana");
      expect(screen.getByRole("textbox")).toHaveTextContent(
        /^Called the clinic$/,
      );
      const thirdSend = await postAndSettle(insert);
      expect(thirdSend).toEqual(insert.mock.calls[1]![0]);
      expect(storedAuthors).toEqual(["ana"]);
      expect(readDraftText("ana")).toBeUndefined();
    },
  );
});

describe("CaseActivityComposer when a closed box's post is answered", () => {
  it("keeps the next box's text when the answer comes as the first box closes", async () => {
    const post = Promise.withResolvers<Comment.T>();
    const insert = spyOnInsert()
      .mockReturnValueOnce(post.promise)
      .mockRejectedValue(new Error("lost answer"));
    const { unmount } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    unmount();
    await act(async () => {
      post.resolve({} as Comment.T);
    });
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("No answer");
    await postAndSettle(insert);
    // Longer than the delay after which a box stores what it holds.
    await sleep(450);

    expect(readDraftText("u1")).toBe("No answer");
  });
});
