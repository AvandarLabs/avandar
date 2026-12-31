/** The setup card offers saved maps in last-edited order. */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@/test-utils";
import { MapSetupCard } from "./MapSetupCard";

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      useGetAll: () => {
        return [
          [
            { id: "old", name: "Older map", updatedAt: "2025-01-01" },
            { id: "new", name: "Newer map", updatedAt: "2026-01-01" },
          ],
        ];
      },
    },
  };
});
it("lists newest first and chooses a map", () => {
  const onChange = vi.fn();
  const onAdded = vi.fn();
  render(<MapSetupCard onChange={onChange} onAdded={onAdded} />);
  const group = screen.getByRole("group", { name: "Which map?" });
  expect(
    within(group)
      .getAllByRole("button")
      .map((button) => {
        return button.textContent;
      }),
  ).toEqual(["Newer map", "Older map"]);
  fireEvent.click(screen.getByRole("button", { name: "Newer map" }));
  expect(onChange).toHaveBeenCalledWith({
    mapId: "new",
    view: { type: "saved" },
    showLegend: true,
    isInteractive: true,
  });
  expect(onAdded).toHaveBeenCalledWith("Newer map added");
});
