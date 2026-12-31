import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";

/** Names a copied page for the list while keeping an untitled page empty. */
export function makeCopyNameAndTitleFromTitle(
  options: Readonly<{
    translate: (message: MessageDescriptor) => string;
    title: string;
  }>,
): { name: string; title: string } {
  const { translate, title } = options;
  if (title.trim() === "") {
    return { name: translate(msg`Untitled page (copy)`), title: "" };
  }
  const name = translate(msg`${title} (copy)`);
  return { name, title: name };
}
