import { describe, expect, it } from "vitest";
import { CategoryAxisTick } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisTick/CategoryAxisTick";
import { fireEvent, render, screen } from "@/test-utils";
import type { CategoryAxisLabel } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

function _renderTick(options: {
  label: CategoryAxisLabel;
  angle: number;
  isRtl?: boolean;
}): void {
  render(
    <svg>
      <CategoryAxisTick x={100} y={20} color="red" {...options} />
    </svg>,
  );
}

const SHORTENED_LABEL: CategoryAxisLabel = {
  fullText: "Sumarse como aliado",
  lines: ["Sumarse…"],
  isShortened: true,
};

describe("CategoryAxisTick", () => {
  it("draws each wrapped line under the one before", () => {
    _renderTick({
      label: {
        fullText: "Sumarse como aliado",
        lines: ["Sumarse como", "aliado"],
        isShortened: false,
      },
      angle: 0,
    });
    expect(screen.getByText("Sumarse como")).toHaveAttribute("x", "100");
    expect(screen.getByText("aliado")).toHaveAttribute("dy", "15");
  });

  it("ends a label that slants up at its tick", () => {
    _renderTick({ label: SHORTENED_LABEL, angle: -45 });
    const text = screen.getByText("Sumarse…");
    expect(text).toHaveAttribute("text-anchor", "end");
    expect(text).toHaveAttribute("transform", "rotate(-45 100 26)");
  });

  it("starts a label that slants down at its tick", () => {
    _renderTick({ label: SHORTENED_LABEL, angle: 45 });
    expect(screen.getByText("Sumarse…")).toHaveAttribute(
      "text-anchor",
      "start",
    );
  });

  it("shows the full text when someone hovers a shortened label", async () => {
    _renderTick({ label: SHORTENED_LABEL, angle: -45 });
    expect(screen.queryByText("Sumarse como aliado")).toBeNull();
    fireEvent.mouseEnter(screen.getByText("Sumarse…"));
    expect(await screen.findByText("Sumarse como aliado")).toBeInTheDocument();
  });

  it("shows no tooltip for a label that is not shortened", () => {
    _renderTick({
      label: { fullText: "Otro", lines: ["Otro"], isShortened: false },
      angle: 0,
    });
    fireEvent.mouseEnter(screen.getByText("Otro"));
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("swaps slanted text anchors when rendered in an RTL direction", () => {
    _renderTick({ label: SHORTENED_LABEL, angle: -45, isRtl: true });
    expect(screen.getByText("Sumarse…")).toHaveAttribute(
      "text-anchor",
      "start",
    );

    _renderTick({
      label: { fullText: "Positivo", lines: ["Positivo"], isShortened: false },
      angle: 45,
      isRtl: true,
    });
    expect(screen.getByText("Positivo")).toHaveAttribute("text-anchor", "end");

    _renderTick({
      label: { fullText: "Plano", lines: ["Plano"], isShortened: false },
      angle: 0,
      isRtl: true,
    });
    expect(screen.getByText("Plano").closest("text")).toHaveAttribute(
      "text-anchor",
      "middle",
    );
  });
});
