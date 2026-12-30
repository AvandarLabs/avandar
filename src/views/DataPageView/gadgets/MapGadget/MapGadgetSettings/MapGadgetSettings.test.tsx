/**
 * The map settings preserve the block title control and update display
 * options.
 */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { GadgetSettingsContext } from "../../GadgetSettingsContext";
import { MapGadgetSettings } from "./MapGadgetSettings";

vi.mock("@avandar/ui", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/ui")>()),
    Link: ({
      children,
      target,
    }: {
      children: React.ReactNode;
      target: string;
    }) => {
      return (
        <a href="/map" target={target}>
          {children}
        </a>
      );
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { slug: "workspace" };
    },
  };
});
vi.mock("@/components/maps/MapSelect/MapSelect", () => {
  return {
    MapSelect: () => {
      return null;
    },
  };
});
vi.mock("@/components/maps/MapOpeningViewSelect/MapOpeningViewSelect", () => {
  return {
    MapOpeningViewSelect: () => {
      return null;
    },
  };
});
it("updates legend and interaction and shows the title control before the map link", () => {
  const onChange = vi.fn();
  const settings = {
    mapId: "123e4567-e89b-42d3-a456-426614174000",
    view: { type: "saved" as const },
    showLegend: true,
    isInteractive: true,
  };
  render(
    <GadgetSettingsContext.Provider
      value={{ showTitleControl: <span>Title control</span> }}
    >
      <MapGadgetSettings settings={settings} onChange={onChange} />
    </GadgetSettingsContext.Provider>,
  );
  fireEvent.click(screen.getByRole("switch", { name: "Legend" }));
  expect(onChange).toHaveBeenCalledWith({ ...settings, showLegend: false });
  fireEvent.click(screen.getByRole("switch", { name: "Readers can move it" }));
  expect(onChange).toHaveBeenCalledWith({ ...settings, isInteractive: false });
  const link = screen.getByRole("link", { name: "Open map" });
  expect(link).toHaveAttribute("target", "_blank");
  expect(
    screen.getByText("Title control").compareDocumentPosition(link) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
