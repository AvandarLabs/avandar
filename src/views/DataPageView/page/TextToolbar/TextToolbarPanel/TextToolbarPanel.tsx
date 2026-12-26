import { useLingui } from "@lingui/react/macro";
import { Popover } from "@mantine/core";
import { moveToolbarFocus } from "@/views/DataPageView/page/TextToolbar/moveToolbarFocus";
import { TextToolbarContent } from "@/views/DataPageView/page/TextToolbar/TextToolbarContent";
import css from "@/views/DataPageView/page/TextToolbar/TextToolbarPanel/TextToolbarPanel.module.css";
import type { OpenTextToolbar } from "@/views/DataPageView/page/TextToolbar/useTextToolbar";
import type { ReactNode, Ref } from "react";

type Props = {
  toolbar: OpenTextToolbar;
  ref: Ref<HTMLDivElement>;
  onFocusChange: (hasFocus: boolean) => void;

  /** Gives the focus back to the page. */
  onLeave: () => void;
};

/** The surface of the text toolbar, and the keys that move inside it. */
export function TextToolbarPanel({
  toolbar,
  ref,
  onFocusChange,
  onLeave,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Popover.Dropdown
      ref={ref}
      p={4}
      className={css.textToolbarPanel}
      role="toolbar"
      aria-label={t`Text formatting`}
      data-text-toolbar=""
      onFocus={() => {
        onFocusChange(true);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        onFocusChange(currentTarget.contains(relatedTarget));
      }}
      onKeyDown={(event) => {
        moveToolbarFocus(event);
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          toolbar.onReset();
          onLeave();
        }
      }}
    >
      <TextToolbarContent toolbar={toolbar} />
    </Popover.Dropdown>
  );
}
