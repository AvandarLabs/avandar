import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";

/** Names a copied page and gives it a matching title. */
export function makeCopyNameAndTitleFromTitle(
  options: Readonly<{
    translate: (message: MessageDescriptor) => string;
    title: string;
  }>,
): { name: string; title: string } {
  const { translate, title } = options;
  if (title.trim() === "") {
    const untitled = translate(msg`Untitled page (copy)`);
    return { name: untitled, title: untitled };
  }
  const name = translate(msg`${title} (copy)`);
  return { name, title: name };
}
