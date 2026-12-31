// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { loadCaseActivityDraft } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage/caseActivityDraftStorage";

const PAGE_ID = "a1b2c3d4-e5f6-4711-8abc-def012345678";

function _draftWith(gadgetType: string) {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "See the dashboard " },
          {
            type: "gadgetLink",
            attrs: { gadgetType, gadgetId: PAGE_ID, subId: null },
          },
        ],
      },
    ],
  };
}

afterEach(() => {
  window.localStorage.clear();
});

describe("caseActivityDraftStorage, a draft from an older version", () => {
  it("keeps its mentions", () => {
    window.localStorage.setItem(
      "ava:case-activity-draft:u1:w1:i1",
      JSON.stringify(_draftWith("dashboard")),
    );

    expect(
      loadCaseActivityDraft({
        userId: "u1",
        workspaceId: "w1",
        individualId: "i1",
      }),
    ).toEqual(_draftWith("data_page"));
  });
});
