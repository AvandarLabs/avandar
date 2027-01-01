import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentClient } from "@/clients/comments/CommentClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { notifyError } from "@/utils/notifications/notify";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import {
  wrapper,
  storeDraft,
  readDraftText,
  typeInBox,
  COMPOSER,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposerHarness";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";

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
