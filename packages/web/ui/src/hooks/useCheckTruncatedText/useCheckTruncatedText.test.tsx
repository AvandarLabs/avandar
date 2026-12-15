import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { useCheckTruncatedText } from "./useCheckTruncatedText";

function _mockElementWidths(
  element: HTMLElement,
  options: { clientWidth: number; scrollWidth: number },
): void {
  Object.defineProperty(element, "clientWidth", {
    configurable: true,
    value: options.clientWidth,
  });
  Object.defineProperty(element, "scrollWidth", {
    configurable: true,
    value: options.scrollWidth,
  });
}

type Props = {
  measureKey?: number;
  text?: string;
  singleDep?: boolean;
  withControls?: boolean;
};

type UseTruncationHarnessStateOptions = {
  measureKey: number;
  text: string;
  singleDep: boolean;
  withControls: boolean;
};

type UseTruncationHarnessStateResult = {
  isTruncated: boolean;
  setRef: (element: HTMLDivElement | null) => void;
  showTarget: boolean;
  onRemeasure: () => void;
  onHide: () => void;
};

function useTruncationHarnessState(
  options: UseTruncationHarnessStateOptions,
): UseTruncationHarnessStateResult {
  const [internalKey, setInternalKey] = useState(0);
  const [showTarget, setShowTarget] = useState(true);
  const activeKey = options.withControls ? internalKey : options.measureKey;
  const hookDeps = options.singleDep ? activeKey : [activeKey, options.text];
  const [setRef, isTruncated] = useCheckTruncatedText<HTMLDivElement>(hookDeps);
  const onRemeasure = (): void => {
    setInternalKey((previous) => {
      return previous + 1;
    });
  };
  const onHide = (): void => {
    setShowTarget(false);
  };
  return { isTruncated, setRef, showTarget, onRemeasure, onHide };
}

function TruncationHarness({
  measureKey = 0,
  text = "label",
  singleDep = false,
  withControls = false,
}: Readonly<Props>): JSX.Element {
  const { isTruncated, setRef, showTarget, onRemeasure, onHide } =
    useTruncationHarnessState({ measureKey, text, singleDep, withControls });

  return (
    <>
      <span
        data-testid="truncation-flag"
        data-truncated={String(isTruncated)}
      />
      {showTarget ? (
        <div
          data-testid="truncation-target"
          data-truncated={String(isTruncated)}
          ref={setRef}
        >
          {text}
        </div>
      ) : null}
      {withControls ? (
        <>
          <button type="button" onClick={onRemeasure}>
            remeasure
          </button>
          <button type="button" onClick={onHide}>
            hide
          </button>
        </>
      ) : null}
    </>
  );
}

describe("useCheckTruncatedText", () => {
  it("sets isTruncated true when scrollWidth exceeds clientWidth", async () => {
    const { rerender } = render(<TruncationHarness measureKey={0} />);
    const target = screen.getByTestId("truncation-target");

    _mockElementWidths(target, { clientWidth: 40, scrollWidth: 200 });
    rerender(<TruncationHarness measureKey={1} />);

    await waitFor(() => {
      expect(target).toHaveAttribute("data-truncated", "true");
    });
  });

  it("sets isTruncated false when scrollWidth does not exceed clientWidth", async () => {
    const { rerender } = render(<TruncationHarness measureKey={0} />);
    const target = screen.getByTestId("truncation-target");

    _mockElementWidths(target, { clientWidth: 200, scrollWidth: 80 });
    rerender(<TruncationHarness measureKey={1} />);

    await waitFor(() => {
      expect(target).toHaveAttribute("data-truncated", "false");
    });
  });

  it("accepts a non-array dependency and still re-measures", async () => {
    const { rerender } = render(
      <TruncationHarness measureKey={0} text="fixed" singleDep />,
    );
    const target = screen.getByTestId("truncation-target");

    _mockElementWidths(target, { clientWidth: 10, scrollWidth: 50 });
    rerender(<TruncationHarness measureKey={1} text="fixed" singleDep />);

    await waitFor(() => {
      expect(target).toHaveAttribute("data-truncated", "true");
    });
  });

  it("clears isTruncated when the ref target unmounts", async () => {
    render(<TruncationHarness text="inner" withControls />);
    const inner = screen.getByTestId("truncation-target");
    const flag = screen.getByTestId("truncation-flag");

    _mockElementWidths(inner, { clientWidth: 5, scrollWidth: 100 });
    await act(async () => {
      screen.getByRole("button", { name: "remeasure" }).click();
    });

    await waitFor(() => {
      expect(flag).toHaveAttribute("data-truncated", "true");
    });

    await act(async () => {
      screen.getByRole("button", { name: "hide" }).click();
    });

    await waitFor(() => {
      expect(flag).toHaveAttribute("data-truncated", "false");
    });
  });
});
