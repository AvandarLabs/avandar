import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { PageSetupPanel } from "./PageSetupPanel";

describe("Page setup", () => {
  it("exposes widths, parts, themes and headings", () => {
    const onStyle = vi.fn();
    const onPart = vi.fn();
    const view = render(<I18nProvider i18n={i18n}><MantineProvider><PageSetupPanel header={{ title: "Title", cover: { picture: null, alt: "" } }} style={{ width: "standard", theme: "default", typography: "system" }} showTitle={false} coverSwitch={{ current: null }} onPart={onPart} onTitle={vi.fn()} onStyle={onStyle} /></MantineProvider></I18nProvider>);
    expect(view.getByRole("radiogroup", { name: "Page width" })).toBeTruthy();
    expect(view.getByRole("radiogroup", { name: "Colors" })).toBeTruthy();
    expect(view.getByRole("radio", { name: /Standard/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(view.getByRole("radio", { name: /Narrow/ }));
    expect(onStyle).toHaveBeenCalledWith("width", "narrow");
    fireEvent.click(view.getByRole("switch", { name: "Cover picture" }));
    expect(onPart).toHaveBeenCalledWith("cover", false);
    fireEvent.click(view.getByRole("radio", { name: "Ocean" }));
    expect(onStyle).toHaveBeenCalledWith("theme", "ocean");
    expect(view.queryByRole("switch", { name: "Title" })).toBeNull();
  });
});
