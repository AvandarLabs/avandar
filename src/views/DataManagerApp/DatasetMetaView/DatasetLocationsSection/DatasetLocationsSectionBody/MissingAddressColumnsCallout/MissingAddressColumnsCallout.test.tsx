import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { MissingAddressColumnsCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/MissingAddressColumnsCallout/MissingAddressColumnsCallout";
import type { ComponentProps } from "react";

type CalloutProps = ComponentProps<typeof MissingAddressColumnsCallout>;

const MESSAGE =
  "2 address columns used to find locations are no longer in this dataset.";

function _renderCallout(changes: Partial<CalloutProps> = {}): CalloutProps {
  const props: CalloutProps = {
    missingColumnCount: 2,
    canEdit: true,
    isOnline: true,
    onChangeSettings: vi.fn(),
    ...changes,
  };
  render(<MissingAddressColumnsCallout {...props} />);
  return props;
}

describe("MissingAddressColumnsCallout", () => {
  it("warns on its own, without any found locations to show", () => {
    const props = _renderCallout();

    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change settings" }));

    expect(props.onChangeSettings).toHaveBeenCalledTimes(1);
  });

  it("warns someone who cannot edit, without a button", () => {
    _renderCallout({ canEdit: false });

    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the button visible but blocked for an editor offline", () => {
    const props = _renderCallout({ isOnline: false });
    const button = screen.getByRole("button", { name: "Change settings" });

    fireEvent.click(button);

    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(props.onChangeSettings).not.toHaveBeenCalled();
  });
});
