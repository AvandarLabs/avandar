import { beginIntention } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import type { CaseActivityAttempt } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

const SCOPE = { userId: "u1", workspaceId: "w1", individualId: "i1" };

function _makeAttempt(): CaseActivityAttempt {
  return {
    intention: beginIntention(),
    body: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "No answer" }] },
      ],
    },
    bodyText: "No answer",
    bodySchemaVersion: 1,
  };
}

describe("PostedCaseActivity", () => {
  it("knows only the attempts that were added", () => {
    const [posted, other] = [_makeAttempt(), _makeAttempt()];
    PostedCaseActivity.add(SCOPE, posted);
    expect(PostedCaseActivity.has(posted)).toBe(true);
    expect(PostedCaseActivity.has(other)).toBe(false);
  });

  it("counts the attempt that a posted one replaced as posted", () => {
    const deleted = _makeAttempt();
    PostedCaseActivity.add(SCOPE, {
      ..._makeAttempt(),
      replacedOperationId: deleted.intention.operationId,
    });
    expect(PostedCaseActivity.has(deleted)).toBe(true);
  });

  it("tells listeners only about the first answer to an attempt", () => {
    const attempt = _makeAttempt();
    const onPosted = vi.fn();
    const unsubscribe = PostedCaseActivity.subscribe(SCOPE, onPosted);
    expect(PostedCaseActivity.add(SCOPE, attempt)).toBe(true);
    expect(PostedCaseActivity.add(SCOPE, attempt)).toBe(false);
    expect(onPosted.mock.calls).toEqual([[attempt.body]]);
    unsubscribe();
  });

  it.each([
    { whose: "another person", scope: { ...SCOPE, userId: "u2" } },
    { whose: "another workspace", scope: { ...SCOPE, workspaceId: "w2" } },
    { whose: "another case", scope: { ...SCOPE, individualId: "i2" } },
  ])("tells no listener of $whose", ({ scope }) => {
    const onPosted = vi.fn();
    const unsubscribe = PostedCaseActivity.subscribe(scope, onPosted);
    PostedCaseActivity.add(SCOPE, _makeAttempt());
    expect(onPosted).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("tells a listener nothing after it unsubscribed", () => {
    const onPosted = vi.fn();
    PostedCaseActivity.subscribe(SCOPE, onPosted)();
    PostedCaseActivity.add(SCOPE, _makeAttempt());
    expect(onPosted).not.toHaveBeenCalled();
  });
});
