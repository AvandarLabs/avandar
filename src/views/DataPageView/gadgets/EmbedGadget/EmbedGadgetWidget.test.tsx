/** Embeds only web addresses in a sandbox. */
import { expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { EmbedGadgetWidget } from "./EmbedGadgetWidget";
import type { GadgetDataSource } from "../GadgetDataSource.types";

const props = {
  block: {
    id: "b",
    type: "gadget" as const,
    kind: "embed",
    name: "Vaccines by age",
    settings: {},
  },
  data: {} as GadgetDataSource,
  filters: [],
  mode: "read" as const,
};
it("sandboxes external content", () => {
  render(
    <EmbedGadgetWidget
      {...props}
      settings={{ url: "https://example.org/a" }}
    />,
  );
  expect(screen.getByTitle("Vaccines by age")).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-presentation",
  );
  expect(screen.getByTitle("Vaccines by age")).toHaveAttribute(
    "loading",
    "lazy",
  );
});
it("refuses a non-web address", () => {
  render(
    <EmbedGadgetWidget {...props} settings={{ url: "javascript:alert(1)" }} />,
  );
  expect(screen.queryByTitle("Vaccines by age")).toBeNull();
});

it.each([undefined, "", "  "])(
  "uses the default accessible title when the embed name is %j",
  (name) => {
    const { name: _name, ...block } = props.block;
    render(
      <EmbedGadgetWidget
        {...props}
        block={{
          ...block,
          ...(name === undefined ? {} : { name }),
          hideName: true,
        }}
        settings={{ url: "https://example.org/a" }}
      />,
    );

    expect(screen.getByTitle("Embed")).toHaveAttribute(
      "src",
      "https://example.org/a",
    );
  },
);
