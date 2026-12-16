// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { SuggestedTag } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/ReviewColumnsStep/SuggestedTag";

describe("SuggestedTag", () => {
  it("gives its explanation to screen readers, not only to hover", () => {
    render(<SuggestedTag reason="meaning" explanationId="why" />);
    const badge = screen.getByText("Suggested").closest("[aria-describedby]");
    expect(badge).toHaveAccessibleDescription(
      "Matched by meaning, not just by name. Keep apart if these record different things.",
    );
    expect(badge).not.toHaveAttribute("tabindex");
  });
});
