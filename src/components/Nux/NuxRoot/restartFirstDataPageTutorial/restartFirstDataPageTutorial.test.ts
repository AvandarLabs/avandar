import { describe, expect, it, vi } from "vitest";
import { restartFirstDataPageTutorial } from "@/components/Nux/NuxRoot/restartFirstDataPageTutorial/restartFirstDataPageTutorial";

describe("restartFirstDataPageTutorial", () => {
  it("wipes progress then opens add_dataset, not Home", () => {
    const restart = vi.fn();
    const openMilestone = vi.fn();
    restartFirstDataPageTutorial({ restart, openMilestone });
    expect(restart).toHaveBeenCalledTimes(1);
    expect(openMilestone).toHaveBeenCalledTimes(1);
    expect(openMilestone).toHaveBeenCalledWith("add_dataset");
    expect(restart.mock.invocationCallOrder[0]).toBeLessThan(
      openMilestone.mock.invocationCallOrder[0] ?? 0,
    );
  });
});
