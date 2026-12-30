import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { getSafeLinkHrefFromInput } from "@/components/RichText/SafeLink/SafeLink";
import { setTextLink } from "@/views/DataPageView/page/TextToolbar/setTextLink/setTextLink";
import type { Editor } from "@tiptap/react";

type LinkFieldState = {
  address: string;
  error: string | undefined;

  /** The selected words were a link when the field opened. */
  hasLink: boolean;
  onType: (address: string) => void;
  onApply: () => void;
  onRemove: () => void;
};

/**
 * The address someone is typing for the selected words, and what becomes of
 * it. An empty address takes the link away. `LinkField` draws it.
 */
export function useLinkField(
  options: Readonly<{ editor: Editor; onDone: () => void }>,
): LinkFieldState {
  const { editor, onDone } = options;
  const { t } = useLingui();
  const [oldHref] = useState<string | undefined>(() => {
    return editor.getAttributes("link").href;
  });
  const [address, setAddress] = useState(oldHref ?? "");
  const [error, setError] = useState<string>();
  const finish = (href: string | undefined) => {
    setTextLink(editor, href);
    onDone();
  };
  return {
    address,
    error,
    hasLink: oldHref !== undefined,
    onType: (value) => {
      setAddress(value);
      setError(undefined);
    },
    onApply: () => {
      const href = getSafeLinkHrefFromInput(address);
      if (href === undefined && address.trim() !== "") {
        setError(t`Use a web address or an email address`);
        return;
      }
      finish(href);
    },
    onRemove: () => {
      finish(undefined);
    },
  };
}
