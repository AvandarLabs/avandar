import { msg } from "@lingui/core/macro";
import { CopyNeedsWebError } from "@/clients/dataPages/drafts/DataPageDraftClient/CopyNeedsWebError";
import type { MessageDescriptor } from "@lingui/core";

/** Gives conflict notices and the leave dialog an actionable copy failure. */
export function copyFailureMessage(error: unknown): MessageDescriptor {
  if (error instanceof CopyNeedsWebError) {
    return msg`We couldn't make a copy. Your changes are still here. Open this page in your browser, then choose "Keep mine as a copy" again.`;
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "42501") {
    return msg`We couldn't make a copy. Your changes are still here. Ask your workspace admin for access to create dashboards, then choose "Keep mine as a copy" again.`;
  }
  return msg`We couldn't make a copy. Your changes are still here. Check your connection, then choose "Keep mine as a copy" again.`;
}
