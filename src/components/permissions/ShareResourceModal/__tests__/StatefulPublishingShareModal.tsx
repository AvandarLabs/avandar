import { useState } from "react";
import { vi } from "vitest";
import { ShareResourceModal } from "@/components/permissions/ShareResourceModal/ShareResourceModal";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactNode } from "react";

/** Label of the field that stands in for an unsaved publish choice. */
export const UNSAVED_CHOICE_LABEL = "Unsaved publish choice";

/**
 * A share modal whose publish target and unsaved choice live in component
 * state, as they do for a real dashboard, so unmounting it loses both.
 *
 * `openShareModalWithUnsavedChoice` renders it so a test can tell whether a
 * confirmation remounted the share modal.
 */
export function StatefulPublishingShareModal(): ReactNode {
  const [targetVisibility, setTargetVisibility] =
    useState<Dashboard.Visibility>("workspace");
  const [unsavedChoice, setUnsavedChoice] = useState("");
  return (
    <ShareResourceModal
      resourceName="Q3 Revenue"
      resourceType="dashboard"
      resourceId="dash-1"
      onClose={vi.fn()}
      publishing={{
        targetVisibility,
        currentVisibility: "workspace",
        publicOptionDisabledReason: undefined,
        section: (
          <input
            aria-label={UNSAVED_CHOICE_LABEL}
            value={unsavedChoice}
            onChange={(event) => {
              setUnsavedChoice(event.currentTarget.value);
            }}
          />
        ),
        actions: (
          <button type="button">
            {targetVisibility === "draft" ? "Unpublish" : "Update"}
          </button>
        ),
        onGeneralAccessChange: (value) => {
          setTargetVisibility(value === "private" ? "draft" : "workspace");
        },
      }}
    />
  );
}
