import { describe, expect, it } from "vitest";
import { shareDataPagePrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/shareDataPagePrerequisite/shareDataPagePrerequisite";
import { NuxPrerequisiteJudge } from "@/components/Nux/NuxPrerequisites/NuxPrerequisiteJudge/NuxPrerequisiteJudge";
import type { NuxEvent } from "@/components/Nux/NuxEvents/NuxEvents";
import type { NuxPrerequisiteFacts } from "@/components/Nux/NuxPrerequisites/NuxPrerequisite.types";

const EMPTY_FACTS: NuxPrerequisiteFacts = {
  hasDataset: false,
  hasDataPage: false,
  hasPublishedDataPage: false,
};

describe("shareDataPagePrerequisite", () => {
  it("matches dashboard.published live events", () => {
    const event: NuxEvent = {
      name: "data_page.published",
      payload: { dataPageId: "dash-1" },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, shareDataPagePrerequisite),
    ).toBe(true);
  });

  it("is satisfied when the workspace already has a published dashboard", () => {
    expect(
      shareDataPagePrerequisite.isSatisfied({
        ...EMPTY_FACTS,
        hasPublishedDataPage: true,
      }),
    ).toBe(true);
  });

  it("is not satisfied by a draft dashboard alone", () => {
    expect(
      shareDataPagePrerequisite.isSatisfied({
        ...EMPTY_FACTS,
        hasDataPage: true,
      }),
    ).toBe(false);
  });
});
