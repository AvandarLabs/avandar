import { modals, ModalsProvider } from "@mantine/modals";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { PublishDashboardStatus } from "@/views/DashboardApp/DashboardShareModal/PublishDashboardStatus/PublishDashboardStatus";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactElement } from "react";

// The light Alert keeps its text neutral and puts the accent color, as the
// `-text` variable of the chosen color, on the icon and the border.
const ALERT_RED_ACCENT = "var(--mantine-color-red-text)";
const ALERT_YELLOW_ACCENT = "var(--mantine-color-yellow-text)";
const PATH_PREFIX = "https://app.example.com/d/";

type VanitySlug = {
  slugInput: string;
  normalisedSlug: string;
  errorMessage?: string;
  hasPendingCheck: boolean;
  isAccepted: boolean;
  onChange: (slugInput: string) => void;
};

function _makeVanitySlug(overrides: Partial<VanitySlug> = {}): VanitySlug {
  return {
    slugInput: "first-dash",
    normalisedSlug: "first-dash",
    hasPendingCheck: false,
    isAccepted: true,
    onChange: vi.fn(),
    ...overrides,
  };
}

type HarnessProps = {
  visibility: Dashboard.Visibility;
  targetVisibility: Dashboard.Visibility;
  isUsingVanity?: boolean;
  vanitySlug?: VanitySlug;

  /** Keeps the typed slug in state, so the URL follows what is saved. */
  isSlugLive?: boolean;
};

function Harness({
  visibility,
  targetVisibility,
  isUsingVanity = false,
  vanitySlug,
  isSlugLive = false,
}: HarnessProps): ReactElement {
  const [slugInput, setSlugInput] = useState(vanitySlug?.slugInput ?? "");
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const liveVanitySlug =
    isSlugLive && vanitySlug
      ? {
          ...vanitySlug,
          slugInput,
          normalisedSlug: slugInput,
          onChange: (nextSlug: string) => {
            vanitySlug.onChange(nextSlug);
            setSlugInput(nextSlug);
          },
        }
      : undefined;
  return (
    <PublishDashboardStatus
      visibility={visibility}
      targetVisibility={targetVisibility}
      isUsingVanity={liveVanitySlug ? slugInput !== "" : isUsingVanity}
      targetUrl={`${PATH_PREFIX}${(liveVanitySlug && slugInput) || "dash-1"}`}
      pathPrefix={PATH_PREFIX}
      vanitySlug={liveVanitySlug ?? vanitySlug}
      isEditingUrl={isEditingUrl}
      onEditingUrlChange={setIsEditingUrl}
    />
  );
}

function renderStatus(props: Omit<HarnessProps, "isSlugLive">): void {
  render(<Harness {...props} />);
}

async function renderPublishedWithLiveSlug(
  vanitySlug: VanitySlug,
): Promise<void> {
  // Opened through the modals manager, as the share modal is, so losing the
  // edit to a second managed modal would fail these tests.
  render(
    <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>{null}</ModalsProvider>,
  );
  act(() => {
    modals.open({
      title: "Share",
      children: (
        <Harness
          visibility="workspace"
          targetVisibility="workspace"
          vanitySlug={vanitySlug}
          isSlugLive
        />
      ),
    });
  });
  await screen.findByRole("button", { name: "Change URL" });
}

function _startReplacingSlug(nextSlug: string): void {
  fireEvent.click(screen.getByRole("button", { name: "Change URL" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Custom URL path" }), {
    target: { value: nextSlug },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save URL" }));
}

describe("PublishDashboardStatus", () => {
  it("shows no divergence alert while a draft still targets draft", () => {
    renderStatus({ visibility: "draft", targetVisibility: "draft" });

    expect(screen.getByText(/Not published yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Use the button below/)).toBeNull();
  });

  it("shows no divergence alert while a published dashboard keeps its audience", () => {
    renderStatus({ visibility: "workspace", targetVisibility: "workspace" });

    expect(screen.getByText(/published to your workspace/)).toBeInTheDocument();
    expect(screen.queryByText(/Use the button below/)).toBeNull();
  });

  it("never claims a draft has a stale published copy", () => {
    // The blue "Not published yet" alert renders directly above this one, so
    // wording about a published copy would contradict it in adjacent lines.
    renderStatus({ visibility: "draft", targetVisibility: "workspace" });

    expect(
      screen.getByText(/not published yet. Use the button below to publish it/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/published copy/)).toBeNull();
  });

  it("warns in red that a dashboard being narrowed is still live on the web", () => {
    // The dropdown already reads "Restricted" at this point while `is_public`
    // is still true. Without this alert the user can close the modal believing
    // they locked the dashboard down.
    renderStatus({ visibility: "public", targetVisibility: "workspace" });

    const alert = screen
      .getByText(/still public on the web/)
      .closest("div[class*='Alert-root']");
    expect(alert).not.toBeNull();
    // Mantine puts the accent of `color="red"` in the icon color property.
    // The neutral yellow used for every other divergence must not appear here:
    // this case is a live exposure, not a tidy pending change.
    expect(alert?.getAttribute("style")).toContain(
      `--alert-icon-color: ${ALERT_RED_ACCENT}`,
    );
    expect(screen.queryByText(/published copy still serves/)).toBeNull();
  });

  it("warns in yellow that a widened dashboard still serves its old audience", () => {
    // The published snapshot only moves when the footer button is pressed, so
    // a workspace dashboard whose owner picked "Anyone with the link" is still
    // workspace-only. Telling this owner it is "not published yet" would be
    // wrong: a published copy exists, it just serves the previous audience.
    renderStatus({ visibility: "workspace", targetVisibility: "public" });

    const alert = screen
      .getByText(/The published copy still serves the previous audience/)
      .closest("div[class*='Alert-root']");
    expect(alert).not.toBeNull();
    // Yellow, not the red reserved for a live public exposure being narrowed:
    // widening a workspace dashboard leaks nothing until the button is pressed.
    expect(alert?.getAttribute("style")).toContain(
      `--alert-icon-color: ${ALERT_YELLOW_ACCENT}`,
    );
    expect(alert?.getAttribute("style")).not.toContain(ALERT_RED_ACCENT);
    expect(screen.queryByText(/not published yet/i)).toBeNull();
  });

  it("does not show copy or QR actions before the dashboard is published", () => {
    renderStatus({ visibility: "draft", targetVisibility: "workspace" });

    expect(
      screen.queryByRole("button", { name: "Copy share link" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Show QR code" })).toBeNull();
  });

  it("shows copy and QR actions on the published URL", () => {
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      vanitySlug: _makeVanitySlug(),
    });

    expect(
      screen.getByRole("button", { name: "Copy share link" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show QR code" }),
    ).toBeInTheDocument();
  });

  it("does not point at a UUID link below the published URL", () => {
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      isUsingVanity: true,
    });

    expect(screen.getByText(/Using your custom URL/)).toBeInTheDocument();
    expect(screen.queryByText(/direct UUID link below/)).toBeNull();
  });

  it("does not offer Change URL before the dashboard is published", () => {
    renderStatus({ visibility: "draft", targetVisibility: "workspace" });

    expect(screen.queryByRole("button", { name: "Change URL" })).toBeNull();
  });

  it("places Change URL to the left of copy on a published URL", () => {
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      vanitySlug: _makeVanitySlug(),
    });

    const changeUrl = screen.getByRole("button", { name: "Change URL" });
    const copy = screen.getByRole("button", { name: "Copy share link" });
    expect(
      changeUrl.compareDocumentPosition(copy) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens the custom URL field with the site prefix when Change URL is clicked", () => {
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      vanitySlug: _makeVanitySlug(),
    });

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));

    expect(
      screen.getByRole("textbox", { name: "Custom URL path" }),
    ).toHaveValue("first-dash");
    expect(screen.getByText(PATH_PREFIX)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save URL" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel URL change" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change URL" })).toBeNull();
  });

  it("restores the previous slug when the URL change is cancelled", () => {
    const onChange = vi.fn();
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      vanitySlug: _makeVanitySlug({ onChange }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Custom URL path" }), {
      target: { value: "new-slug" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel URL change" }));

    expect(onChange).toHaveBeenCalledWith("first-dash");
    expect(
      screen.queryByRole("textbox", { name: "Custom URL path" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Change URL" }),
    ).toBeInTheDocument();
  });

  it("keeps the typed slug when the URL change is saved", async () => {
    const onChange = vi.fn();
    await renderPublishedWithLiveSlug(_makeVanitySlug({ onChange }));

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Custom URL path" }), {
      target: { value: "new-slug" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save URL" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /^Replace URL$/ }),
    );

    expect(onChange).toHaveBeenCalledWith("new-slug");
    expect(onChange).not.toHaveBeenCalledWith("first-dash");
    expect(
      screen.queryByRole("textbox", { name: "Custom URL path" }),
    ).toBeNull();
  });

  it("does not save while the custom URL is still being checked", () => {
    renderStatus({
      visibility: "workspace",
      targetVisibility: "workspace",
      vanitySlug: _makeVanitySlug({
        hasPendingCheck: true,
        isAccepted: false,
      }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));

    expect(screen.getByRole("button", { name: "Save URL" })).toBeDisabled();
  });

  it("does not warn when saving a custom URL for the first time", async () => {
    await renderPublishedWithLiveSlug(
      _makeVanitySlug({ slugInput: "", normalisedSlug: "" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Custom URL path" }), {
      target: { value: "first-dash" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save URL" }));

    expect(screen.queryByRole("button", { name: "Replace URL" })).toBeNull();
    expect(
      screen.queryByRole("textbox", { name: "Custom URL path" }),
    ).toBeNull();
  });

  it("warns before replacing an existing custom URL and waits for confirm", async () => {
    await renderPublishedWithLiveSlug(_makeVanitySlug());

    fireEvent.click(screen.getByRole("button", { name: "Change URL" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Custom URL path" }), {
      target: { value: "second-dash" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save URL" }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: "Change custom URL?",
    });
    expect(confirmDialog).toHaveTextContent(
      /previous URL will become invalid and unreachable/i,
    );
    expect(
      screen.getByRole("textbox", { name: "Custom URL path" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Replace URL$/ }));

    expect(
      screen.queryByRole("textbox", { name: "Custom URL path" }),
    ).toBeNull();
  });

  it("keeps the typed slug in the field when replacing the URL is cancelled", async () => {
    await renderPublishedWithLiveSlug(_makeVanitySlug());

    _startReplacingSlug("second-dash");
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByText(/previous URL will become invalid/)).toBeNull();
    });
    expect(
      screen.getByRole("textbox", { name: "Custom URL path" }),
    ).toHaveValue("second-dash");
  });

  it("shows the typed slug as the URL once replacing it is confirmed", async () => {
    await renderPublishedWithLiveSlug(_makeVanitySlug());

    _startReplacingSlug("second-dash");
    fireEvent.click(await screen.findByRole("button", { name: "Replace URL" }));

    expect(
      await screen.findByText(`${PATH_PREFIX}second-dash`),
    ).toBeInTheDocument();
  });
});
