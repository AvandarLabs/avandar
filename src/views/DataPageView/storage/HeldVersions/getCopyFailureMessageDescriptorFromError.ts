import { msg } from "@lingui/core/macro";
import { CopyNeedsWebError } from "@/clients/dataPages/drafts/DataPageDraftClient/CopyNeedsWebError";
import { isDataPageEditRefusal } from "@/clients/dataPages/drafts/isDataPageEditRefusal";
import type { MessageDescriptor } from "@lingui/core";

/** Gives conflict notices and the leave dialog an actionable copy failure. */
export function getCopyFailureMessageDescriptorFromError(
  error: unknown,
): MessageDescriptor {
  if (error instanceof CopyNeedsWebError) {
    return msg`The desktop app can't save a copy. Your changes are still here. Keep this page open to avoid losing them.`;
  }
  if (isDataPageEditRefusal(error)) {
    return msg`The original dashboard can no longer be edited. Copy your text by hand to keep it.`;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "42501"
  ) {
    return msg`We couldn't make a copy. Your changes are still here. Ask your workspace admin for access to create dashboards, then choose "Keep mine as a copy" again.`;
  }
  return msg`We couldn't confirm the copy. Keep this tab open and check your dashboard list in another tab before trying again.`;
}
