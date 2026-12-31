import { modals, ModalsProvider } from "@mantine/modals";
import { vi } from "vitest";
import { ShareResourceModal } from "@/components/permissions/ShareResourceModal/ShareResourceModal";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { act, fireEvent, render, screen } from "@/test-utils";
import {
  StatefulPublishingShareModal,
  UNSAVED_CHOICE_LABEL,
} from "./StatefulPublishingShareModal";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ComponentProps } from "react";

type ShareResourceModalProps = ComponentProps<typeof ShareResourceModal>;

/**
 * Renders the modal with sensible defaults so a test only states what it
 * varies.
 */
export function renderShareResourceModal(
  overrides: Readonly<Partial<ShareResourceModalProps>> = {},
): void {
  render(
    <ShareResourceModal
      resourceName="Q3 Revenue"
      resourceType="dashboard"
      resourceId="dash-1"
      onClose={vi.fn()}
      {...overrides}
    />,
  );
}

/** A publishing prop whose two visibilities can be set independently. */
export function makeTestPublishing(
  overrides: Readonly<{
    onGeneralAccessChange?: () => void;
    targetVisibility?: Dashboard.Visibility;
    currentVisibility?: Dashboard.Visibility;
  }>,
): NonNullable<ShareResourceModalProps["publishing"]> {
  return {
    targetVisibility: overrides.targetVisibility ?? "workspace",
    currentVisibility: overrides.currentVisibility ?? "draft",
    publicOptionDisabledReason: undefined,
    section: <div data-testid="share-publishing-section" />,
    actions: <div data-testid="share-publishing-actions" />,
    onGeneralAccessChange: overrides.onGeneralAccessChange ?? vi.fn(),
  };
}

/** Opens the General access dropdown and picks an option by its label. */
export async function selectGeneralAccess(optionLabel: string): Promise<void> {
  const combobox = await screen.findByRole("combobox", {
    name: "General access",
  });
  fireEvent.click(combobox);
  fireEvent.click(
    await screen.findByRole("option", {
      hidden: true,
      name: optionLabel,
    }),
  );
}

/**
 * Opens a published dashboard's share modal through the modals manager, the
 * way the app does, and types an unsaved publish choice into it.
 */
export async function openShareModalWithUnsavedChoice(
  unsavedChoice: string,
): Promise<void> {
  render(
    <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>{null}</ModalsProvider>,
  );
  act(() => {
    modals.open({
      title: "Share “Q3 Revenue”",
      children: <StatefulPublishingShareModal />,
    });
  });
  fireEvent.change(await screen.findByLabelText(UNSAVED_CHOICE_LABEL), {
    target: { value: unsavedChoice },
  });
}
