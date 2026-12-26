import {
  act,
} from "@testing-library/react";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  controlState,
  publish,
  unpublish,
  validateSlug,
  renderControl,
} from "./useDashboardPublishingControlMocks";

describe("useDashboardPublishingControl", () => {
  it("re-validates the slug against the new namespace when the target changes", () => {
    vi.useFakeTimers();
    const { result } = renderControl({ visibility: "draft" });

    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "q3-revenue", visibility: "workspace" }),
    );

    act(() => {
      result.current.onGeneralAccessChange("public");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "q3-revenue", visibility: "public" }),
    );
    vi.useRealTimers();
  });

  it("skips validation entirely for a draft target, which has no URL", () => {
    vi.useFakeTimers();
    validateSlug.mockClear();
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).not.toHaveBeenCalled();
    // The check never runs, so nothing may report it as outstanding: a
    // permanently pending flag is a spinner that can never resolve and would
    // disable the very Unpublish button the user is reaching for.
    expect(result.current.hasPendingSlugCheck).toBe(false);
    expect(result.current.isSlugAccepted).toBe(false);
    expect(result.current.isSlugRejected).toBe(false);
    expect(result.current.slugErrorMessage).toBeUndefined();
    vi.useRealTimers();
  });

  it("refuses to publish over a slug the server has rejected", () => {
    vi.useFakeTimers();
    controlState.nextSlugVerdict = { isValid: false, reason: "taken" };
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.isSlugRejected).toBe(true);
    // The rejection has to reach the user as words, not just as a disabled
    // button: without the reason, the field simply refuses to work.
    expect(result.current.slugErrorMessage).toMatch(/taken/i);

    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("still unpublishes when the slug in the field is rejected", () => {
    vi.useFakeTimers();
    controlState.nextSlugVerdict = { isValid: false, reason: "taken" };
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    // A slug the user is discarding must not block the unpublish.
    expect(unpublish).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("stops reporting a verdict as current once the namespace changes", () => {
    vi.useFakeTimers();
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.isSlugAccepted).toBe(true);

    act(() => {
      result.current.onGeneralAccessChange("public");
    });
    // The workspace answer says nothing about the public namespace, where the
    // slug may well be taken, so the honest state here is pending.
    expect(result.current.isSlugAccepted).toBe(false);
    expect(result.current.hasPendingSlugCheck).toBe(true);
    vi.useRealTimers();
  });

  // Two checks in flight and the network answers the OLDER one last. Writing
  // that superseded answer would point `lastValidatedSlug` at a slug the field
  // no longer holds, and nothing is left in flight to correct it: the field
  // spins forever and `onPrimaryAction` silently refuses to publish.
  it("ignores a slug answer that a later keystroke has superseded", () => {
    vi.useFakeTimers();
    controlState.isDeferringSlugResponses = true;
    const { result } = renderControl({ visibility: "draft" });

    act(() => {
      result.current.onGeneralAccessChange("workspace");
      result.current.onSlugInputChange("q3-rev");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenCalledTimes(2);

    // Newest answer first, then the one it superseded.
    act(() => {
      controlState.deferredSlugResponses[1]?.();
    });
    expect(result.current.isSlugAccepted).toBe(true);
    act(() => {
      controlState.deferredSlugResponses[0]?.();
    });

    expect(result.current.isSlugAccepted).toBe(true);
    expect(result.current.hasPendingSlugCheck).toBe(false);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

await vi.hoisted(async () => {
  await import("./useDashboardPublishingControlMocks");
});
