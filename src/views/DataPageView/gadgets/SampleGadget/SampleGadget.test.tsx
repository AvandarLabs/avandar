import { MantineProvider } from "@mantine/core";
import { cleanup, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { SampleGadget } from "@/views/DataPageView/gadgets/SampleGadget/SampleGadget";

it("shows a sample's configured label", () => {
  const view = render(
    <MantineProvider>
      <SampleGadget
        block={{
          type: "gadget",
          id: "sample-0",
          kind: "sample",
          settings: { label: "Cases" },
        }}
      />
    </MantineProvider>,
  );
  try {
    expect(view.getByText("Cases")).toBeDefined();
  } finally {
    cleanup();
  }
});
