import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@/test-utils";
import { notifyError } from "@/utils/notifications/notify";
import {
  wrapper,
  getEditor,
  typeInBox,
  spyOnInsert,
  postAndSettle,
  COMPOSER,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/__tests__/CaseActivityComposer.fixtures";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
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

describe("CaseActivityComposer when an update is posted again", () => {
  it("gives changed text a new intention", async () => {
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    const firstAttempt = await postAndSettle(insert);
    typeInBox("Twice: ");

    const secondAttempt = await postAndSettle(insert);
    expect(secondAttempt.data.bodyText).toBe("Twice: Called the clinic");
    expect(secondAttempt.intention!.recordId).not.toBe(
      firstAttempt.intention!.recordId,
    );
    expect(secondAttempt.intention!.operationId).not.toBe(
      firstAttempt.intention!.operationId,
    );
  });

  it("gives the same words a new intention after a success", async () => {
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("No answer");
    const firstAttempt = await postAndSettle(insert);
    typeInBox("No answer");

    const secondAttempt = await postAndSettle(insert);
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
        { wrapper: wrapper },
      );
    };
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    const { unmount } = renderWithMemberName("Priya Natarajan");
    act(() => {
      getEditor().commands.insertContentAt(1, [
        { type: "text", text: "Ask " },
        { type: "userMention", attrs: { id: userId } },
      ]);
    });
    const firstAttempt = await postAndSettle(insert);
    expect(firstAttempt.data.bodyText).toBe("Ask @Priya Natarajan");
    unmount();

    renderWithMemberName("Priya Shah");
    expect(await postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("posts when this device refuses to store the draft", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");

    const attempt = await postAndSettle(insert);
    expect(attempt.data.bodyText).toBe("Called the clinic");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
  });
});
