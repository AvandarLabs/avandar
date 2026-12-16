import { afterEach, describe, expect, it, vi } from "vitest";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { useNuxJoyrideTargetEpoch } from "@/components/Nux/NuxTour/useNuxJoyrideTargetEpoch";
import { act, render, screen, waitFor } from "@/test-utils";
import type { ReactNode } from "react";

const _LAID_OUT_RECT = {
  x: 800,
  y: 40,
  top: 40,
  left: 800,
  bottom: 72,
  right: 880,
  width: 80,
  height: 32,
  toJSON: () => {
    return {};
  },
};

function _appendShareButton({
  rect,
  id,
}: {
  rect: DOMRect;
  id: string;
}): HTMLElement {
  const element = document.createElement("button");
  element.id = id;
  element.setAttribute("data-nux", NuxAnchors.ids.dashboardShareButton);
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
  document.body.append(element);
  return element;
}

function JoyrideTargetEpoch(): ReactNode {
  const epoch = useNuxJoyrideTargetEpoch(NuxAnchors.ids.dashboardShareButton);
  return <span data-testid="target-epoch">{String(epoch)}</span>;
}

describe("useNuxJoyrideTargetEpoch", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("bumps the Joyride remount epoch once after Share is replaced", async () => {
    const firstShare = _appendShareButton({
      rect: _LAID_OUT_RECT,
      id: "share-first",
    });
    render(<JoyrideTargetEpoch />);
    expect(screen.getByTestId("target-epoch")).toHaveTextContent("0");

    act(() => {
      _appendShareButton({ rect: _LAID_OUT_RECT, id: "share-second" });
      firstShare.remove();
      _appendShareButton({ rect: _LAID_OUT_RECT, id: "share-third" });
      document.getElementById("share-second")?.remove();
    });

    expect(screen.getByTestId("target-epoch")).toHaveTextContent("0");
    await waitFor(() => {
      expect(screen.getByTestId("target-epoch")).toHaveTextContent("1");
    });
    expect(screen.getByTestId("target-epoch")).toHaveTextContent("1");
  });
});
