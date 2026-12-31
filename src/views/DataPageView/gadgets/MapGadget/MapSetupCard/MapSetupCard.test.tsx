/**
 * The setup card offers saved maps in last-edited order, or says how to make
 * the first one.
 */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@/test-utils";
import { MapSetupCard } from "./MapSetupCard";

const mock = vi.hoisted(() => {
  return { maps: undefined as readonly object[] | undefined };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace", slug: "my-workspace" };
    },
  };
});
vi.mock("@avandar/ui", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/ui")>()),
    Link: ({
      children,
      to,
      params,
    }: {
      children: React.ReactNode;
      to: string;
      params: { workspaceSlug: string };
    }) => {
      return (
        <a href={to.replace("$workspaceSlug", params.workspaceSlug)}>
          {children}
        </a>
      );
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      useGetAll: () => {
        return [mock.maps];
      },
    },
  };
});
it("lists newest first and chooses a map", () => {
  mock.maps = [
    { id: "old", name: "Older map", updatedAt: "2025-01-01" },
    { id: "new", name: "Newer map", updatedAt: "2026-01-01" },
  ];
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

it("says there is no map yet and links to where one is made", () => {
  mock.maps = [];
  render(<MapSetupCard onChange={vi.fn()} />);

  expect(screen.getByText("You don't have any maps yet.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Make a map" })).toHaveAttribute(
    "href",
    "/my-workspace/map",
  );
});

it("says nothing about missing maps while they load", () => {
  mock.maps = undefined;
  render(<MapSetupCard onChange={vi.fn()} />);

  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByText("You don't have any maps yet.")).toBeNull();
});
