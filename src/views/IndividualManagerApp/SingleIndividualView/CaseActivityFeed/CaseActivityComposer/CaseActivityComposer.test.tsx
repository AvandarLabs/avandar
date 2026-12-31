import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { richTextToPlainText } from "$/models/RichTextDocument/RichTextDocument";
import { CommentClient } from "@/clients/comments/CommentClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Editor } from "@tiptap/core";
import type { ReactElement, ReactNode } from "react";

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
  return text === null ? undefined : richTextToPlainText(JSON.parse(text));
}

/** Types at the start of the box. */
function _type(text: string): void {
  // oxlint-disable-next-line avandar/no-double-assertion -- editor on DOM
  const box = screen.getByRole("textbox") as unknown as { editor: Editor };
  act(() => {
    box.editor.commands.insertContentAt(1, text);
  });
}

afterEach(() => {
  isOnline.value = true;
  signedInUser.id = "u1";
  vi.restoreAllMocks();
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
