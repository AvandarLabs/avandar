import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { INITIAL_NUX_STATE } from "@/components/Nux/NuxStateManager/initialNuxState";
import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import { NuxTooltip } from "@/components/Nux/NuxTour/NuxTooltip/NuxTooltip";
import { createNuxTestWrapper } from "@/components/Nux/test-helpers/createNuxTestWrapper";
import { ANIMATION_PRESET } from "@/config/Theme";
import { fireEvent, render, screen } from "@/test-utils";
import type { NuxJoyrideStepData } from "@/components/Nux/NuxTour/makeJoyrideStepsFromMilestone/makeJoyrideStepsFromMilestone";
import type { ReactNode } from "react";
import type { TooltipRenderProps } from "react-joyride";

/** A Joyride button's props, named by its label. */
function _buttonProps({
  label,
  onClick = vi.fn(),
}: {
  label: string;
  onClick?: TooltipRenderProps["primaryProps"]["onClick"];
}): TooltipRenderProps["primaryProps"] {
  return {
    "aria-label": label,
    "data-action": label.toLowerCase(),
    onClick,
    role: "button",
    title: label,
  };
}

function _tooltipProps({
  data,
  overrides = {},
}: {
  data: NuxJoyrideStepData | undefined;
  overrides?: Partial<TooltipRenderProps>;
}): TooltipRenderProps {
  return createPartialDoubleForTest<TooltipRenderProps>({
    index: 0,
    size: 3,
    isLastStep: false,
    continuous: true,
    step: { content: "Pick a file", data },
    primaryProps: { "aria-label": "Next", onClick: vi.fn() },
    backProps: {},
    closeProps: {},
    skipProps: {},
    tooltipProps: {},
    controls: {},
    ...overrides,
  });
}

function _renderTooltip({
  data,
  overrides = {},
  extra,
}: {
  data: NuxJoyrideStepData | undefined;
  overrides?: Partial<TooltipRenderProps>;
  extra?: ReactNode;
}): ReturnType<typeof render> {
  const wrapper = createNuxTestWrapper(
    {
      ...INITIAL_NUX_STATE,
      isHydrated: true,
      status: "in_progress",
      completedMilestones: [],
      activeMilestoneKey: "add_dataset",
      isPanelExpanded: true,
    },
    extra,
  );
  return render(<NuxTooltip {..._tooltipProps({ data, overrides })} />, {
    wrapper,
  });
}

describe("NuxTooltip", () => {
  it("shows an enabled Next when the step is not gated", () => {
    _renderTooltip({ data: undefined });
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Close" })).toHaveAttribute(
      "data-variant",
      "default",
    );
  });

  it("hides Next when the step waits for an anchor", () => {
    _renderTooltip({
      data: { disableNextUntilAnchor: "dataset-import-form" },
    });
    expect(
      screen.queryByRole("button", { name: "Next" }),
    ).not.toBeInTheDocument();
    const closeButton = screen.getByRole("button", { name: "Close" });
    expect(closeButton).toHaveAttribute("data-variant", "default");
  });

  it("hides Next when the step waits for an outcome", () => {
    _renderTooltip({ data: { disableNextUntilEvent: "dataset.saved" } });
    expect(
      screen.queryByRole("button", { name: "Next" }),
    ).not.toBeInTheDocument();
  });

  it("shows Next once the gated anchor is already in the document", () => {
    _renderTooltip({
      data: { disableNextUntilAnchor: "dataset-import-form" },
      extra: <form data-nux="dataset-import-form" />,
    });
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("shows Done on the last ungated step", () => {
    _renderTooltip({
      data: undefined,
      overrides: {
        index: 2,
        isLastStep: true,
        primaryProps: _buttonProps({ label: "Done" }),
      },
    });
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  it("shows Back after the first tooltip", () => {
    _renderTooltip({ data: undefined, overrides: { index: 1, size: 3 } });
    expect(screen.getByRole("button", { name: "Back" })).toBeEnabled();
  });

  it("hides Back on the first tooltip", () => {
    _renderTooltip({ data: undefined, overrides: { index: 0, size: 3 } });
    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
  });

  it("hides Back when the step sets hideBack", () => {
    _renderTooltip({
      data: { hideBack: true },
      overrides: { index: 2, size: 3 },
    });
    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
  });

  it("plays the overlay pop-in entrance when it mounts", () => {
    _renderTooltip({ data: undefined });
    expect(
      screen.getByText("Pick a file").closest(".mantine-Card-root"),
    ).toHaveClass(ANIMATION_PRESET.popIn.className);
  });

  it("collapses the tour on Close without invoking Joyride's close handler", () => {
    const joyrideClose = vi.fn();
    function MilestoneProbe(): ReactNode {
      const state = NuxStateManager.useState();
      return (
        <div data-testid="milestone">{state.activeMilestoneKey ?? "none"}</div>
      );
    }
    _renderTooltip({
      data: undefined,
      overrides: {
        closeProps: _buttonProps({ label: "Close", onClick: joyrideClose }),
      },
      extra: <MilestoneProbe />,
    });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(joyrideClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("milestone")).toHaveTextContent("none");
  });
});
