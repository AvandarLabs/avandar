import { describe, expect, it, vi } from "vitest";
import { MissingLocationsPrompt } from "@/components/locations/MissingLocationsPrompt/MissingLocationsPrompt";
import { fireEvent, render, screen } from "@/test-utils";
import type { ComponentProps } from "react";

type PromptProps = ComponentProps<typeof MissingLocationsPrompt>;

function _renderPrompt(changes: Partial<PromptProps> = {}): PromptProps {
  const props: PromptProps = {
    missingAddressCount: 37,
    canEdit: true,
    isOnline: true,
    onFindLocations: vi.fn(),
    ...changes,
  };
  render(<MissingLocationsPrompt {...props} />);
  return props;
}

describe("MissingLocationsPrompt", () => {
  it("says how many addresses are not located yet and finds them on click", () => {
    const props = _renderPrompt();

    expect(
      screen.getByText("37 addresses are not located yet"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Find 37 new locations" }),
    );

    expect(props.onFindLocations).toHaveBeenCalledTimes(1);
  });

  it("uses the singular for one address", () => {
    _renderPrompt({ missingAddressCount: 1 });

    expect(
      screen.getByText("1 address is not located yet"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Find 1 new location" }),
    ).toBeInTheDocument();
  });

  it("shows nothing when every address is located", () => {
    _renderPrompt({ missingAddressCount: 0 });

    expect(screen.queryByText(/not located yet/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the count without the button to someone who cannot edit", () => {
    _renderPrompt({ canEdit: false });

    expect(
      screen.getByText("37 addresses are not located yet"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the button visible but blocked offline", () => {
    const props = _renderPrompt({ isOnline: false });
    const button = screen.getByRole("button", {
      name: "Find 37 new locations",
    });

    fireEvent.click(button);

    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(props.onFindLocations).not.toHaveBeenCalled();
  });
});
