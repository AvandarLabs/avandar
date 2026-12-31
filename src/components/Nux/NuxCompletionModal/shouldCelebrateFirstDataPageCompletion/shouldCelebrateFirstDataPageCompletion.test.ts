import { describe, expect, it } from "vitest";
import { shouldCelebrateFirstDataPageCompletion } from "@/components/Nux/NuxCompletionModal/shouldCelebrateFirstDataPageCompletion/shouldCelebrateFirstDataPageCompletion";

const FINALE_MILESTONES = [
  "add_dataset",
  "run_query",
  "build_data_page",
] as const;

describe("shouldCelebrateFirstDataPageCompletion", () => {
  it("celebrates the publish that finishes the tutorial", () => {
    expect(
      shouldCelebrateFirstDataPageCompletion({
        completedMilestones: FINALE_MILESTONES,
        eventName: "data_page.published",
        status: "in_progress",
      }),
    ).toBe(true);
  });

  it("does not celebrate a publish before earlier milestones are done", () => {
    expect(
      shouldCelebrateFirstDataPageCompletion({
        completedMilestones: ["add_dataset", "run_query"],
        eventName: "data_page.published",
        status: "in_progress",
      }),
    ).toBe(false);
  });

  it("does not celebrate a repeat publish after share_data_page is already done", () => {
    expect(
      shouldCelebrateFirstDataPageCompletion({
        completedMilestones: [...FINALE_MILESTONES, "share_data_page"],
        eventName: "data_page.published",
        status: "in_progress",
      }),
    ).toBe(false);
  });

  it("does not celebrate other outcomes", () => {
    expect(
      shouldCelebrateFirstDataPageCompletion({
        completedMilestones: FINALE_MILESTONES,
        eventName: "data_page.created",
        status: "in_progress",
      }),
    ).toBe(false);
  });

  it("does not celebrate when the tutorial is dismissed", () => {
    expect(
      shouldCelebrateFirstDataPageCompletion({
        completedMilestones: FINALE_MILESTONES,
        eventName: "data_page.published",
        status: "dismissed",
      }),
    ).toBe(false);
  });
});
