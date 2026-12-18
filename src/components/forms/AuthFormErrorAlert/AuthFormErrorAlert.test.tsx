import { describe, expect, it } from "vitest";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import { render, screen } from "@/test-utils";

describe("AuthFormErrorAlert", () => {
  it("announces the message in an alert", () => {
    render(<AuthFormErrorAlert message="We could not verify your browser." />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not verify your browser.",
    );
  });

  it("renders no alert when there is no message", () => {
    render(<AuthFormErrorAlert message={undefined} />);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
