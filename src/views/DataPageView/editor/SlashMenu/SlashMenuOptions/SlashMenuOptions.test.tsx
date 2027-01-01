// @vitest-environment happy-dom
import { Combobox } from "@mantine/core";
import { expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { SlashMenuOptions } from "@/views/DataPageView/editor/SlashMenu/SlashMenuOptions/SlashMenuOptions";

function _Harness() {
  return (
    <Combobox>
      <SlashMenuOptions
        listId="list"
        items={InsertItems.all}
        query=""
        highlightedId={undefined}
      />
    </Combobox>
  );
}

it("says under the canvas area's name what it is for", () => {
  render(<_Harness />);

  expect(screen.getByRole("option", { name: /Canvas area/ }).textContent).toBe(
    "Canvas areaPut text on top of maps and charts",
  );
});
