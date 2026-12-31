import { describe, expect, it } from "vitest";
import { addDatasetPrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/addDatasetPrerequisite";
import { FIRST_DATA_PAGE_PREREQUISITES } from "@/components/Nux/NuxPrerequisites/firstDataPage/firstDataPagePrerequisites/firstDataPagePrerequisites";
import { runQueryPrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/runQueryPrerequisite/runQueryPrerequisite";
import { shareDataPagePrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/shareDataPagePrerequisite/shareDataPagePrerequisite";
import { NuxPrerequisiteJudge } from "@/components/Nux/NuxPrerequisites/NuxPrerequisiteJudge/NuxPrerequisiteJudge";
import type { NuxEvent } from "@/components/Nux/NuxEvents/NuxEvents";
import type { NuxPrerequisiteFacts } from "@/components/Nux/NuxPrerequisites/NuxPrerequisite.types";

const EMPTY_FACTS: NuxPrerequisiteFacts = {
  hasDataset: false,
  hasDataPage: false,
  hasPublishedDataPage: false,
};

describe("NuxPrerequisiteJudge.getCatchUpKeys", () => {
  it("returns nothing for empty facts", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: EMPTY_FACTS,
        completedMilestones: [],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual([]);
  });

  it("completes only add_dataset when a dataset exists", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: { ...EMPTY_FACTS, hasDataset: true },
        completedMilestones: [],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual(["add_dataset"]);
  });

  it("does not complete run_query when a dashboard exists", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: { ...EMPTY_FACTS, hasDataPage: true },
        completedMilestones: [],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual(["build_data_page"]);
  });

  it("does not complete share_data_page from a draft dashboard alone", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: { ...EMPTY_FACTS, hasDataPage: true },
        completedMilestones: ["add_dataset", "run_query", "build_data_page"],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual([]);
  });

  it("completes each artifact independently", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: {
          hasDataset: true,
          hasDataPage: true,
          hasPublishedDataPage: true,
        },
        completedMilestones: [],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual(["add_dataset", "build_data_page", "share_data_page"]);
  });

  it("does not re-add an already completed milestone", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: { ...EMPTY_FACTS, hasDataset: true },
        completedMilestones: ["add_dataset"],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual([]);
  });

  it("returns nothing when catch-up is suppressed", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: {
          hasDataset: true,
          hasDataPage: true,
          hasPublishedDataPage: true,
        },
        completedMilestones: [],
        userUnmarkedMilestones: [],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: true,
      }),
    ).toEqual([]);
  });

  it("does not catch up a key the user unmarked this session", () => {
    expect(
      NuxPrerequisiteJudge.getCatchUpKeys({
        facts: { ...EMPTY_FACTS, hasDataset: true },
        completedMilestones: [],
        userUnmarkedMilestones: ["add_dataset"],
        prerequisites: FIRST_DATA_PAGE_PREREQUISITES,
        isCatchUpSuppressed: false,
      }),
    ).toEqual([]);
  });
});

describe("NuxPrerequisiteJudge.matchesLiveEvent", () => {
  it("matches query.succeeded with sql_submit and rows for run_query", () => {
    const event: NuxEvent = {
      name: "query.succeeded",
      payload: { trigger: "sql_submit", rowCount: 3 },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, runQueryPrerequisite),
    ).toBe(true);
  });

  it("does not match query.succeeded with url_hydration for run_query", () => {
    const event: NuxEvent = {
      name: "query.succeeded",
      payload: { trigger: "url_hydration", rowCount: 10 },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, runQueryPrerequisite),
    ).toBe(false);
  });

  it("matches dataset.saved for add_dataset", () => {
    const event: NuxEvent = {
      name: "dataset.saved",
      payload: { datasetId: "dataset-1" },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, addDatasetPrerequisite),
    ).toBe(true);
  });

  it("does not match a different event name for add_dataset", () => {
    const event: NuxEvent = {
      name: "query.succeeded",
      payload: { trigger: "sql_submit", rowCount: 3 },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, addDatasetPrerequisite),
    ).toBe(false);
  });

  it("matches dashboard.published for share_data_page", () => {
    const event: NuxEvent = {
      name: "data_page.published",
      payload: { dataPageId: "dash-1" },
    };

    expect(
      NuxPrerequisiteJudge.matchesLiveEvent(event, shareDataPagePrerequisite),
    ).toBe(true);
  });
});
