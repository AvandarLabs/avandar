import { IconChevronDown } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import css from "@/views/GisApp/panels/LayerInspector/InspectorSection/InspectorSection.module.css";
import type { ReactNode, RefObject } from "react";

type Props = {
  title: string;

  /** A one-line summary shown on the right of the header while collapsed. */
  note?: string;

  defaultOpen?: boolean;

  /** Opens and focuses the section when this request id changes. */
  focusRequest?: number;
  children: ReactNode;
};

function useInspectorSectionState({
  defaultOpen,
  focusRequest,
}: Readonly<{
  defaultOpen: boolean;
  focusRequest: number | undefined;
}>): {
  isOpen: boolean;
  onToggle: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
} {
  const [isOpen, setIsOpen] = useState(
    defaultOpen || focusRequest !== undefined,
  );
  const [seenFocusRequest, setSeenFocusRequest] = useState(focusRequest);
  const toggleRef = useRef<HTMLButtonElement>(null);

  if (focusRequest !== undefined && focusRequest !== seenFocusRequest) {
    setSeenFocusRequest(focusRequest);
    setIsOpen(true);
  }

  useEffect(
    function focusExternallyRequestedSection() {
      if (focusRequest === undefined) {
        return;
      }
      toggleRef.current?.focus();
    },
    [focusRequest],
  );

  const onToggle = (): void => {
    setIsOpen((current) => {
      return !current;
    });
  };
  return { isOpen, onToggle, toggleRef };
}

/**
 * One collapsible inspector section.
 *
 * Content is hidden with CSS rather than unmounted: the Popup section
 * normalizes the layer's projection when it mounts, and collapsing it must
 * not leave the layer's query selecting nothing.
 */
export function InspectorSection({
  title,
  note,
  defaultOpen = false,
  focusRequest,
  children,
}: Readonly<Props>): ReactNode {
  const { isOpen, onToggle, toggleRef } = useInspectorSectionState({
    defaultOpen,
    focusRequest,
  });

  return (
    <div className={css.inspectorSection} data-open={isOpen}>
      <button
        ref={toggleRef}
        type="button"
        className={css.inspectorSectionToggle}
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <IconChevronDown
          className={css.inspectorSectionChevron}
          size={14}
          stroke={2}
        />
        {title}
        {note ? <span className={css.inspectorSectionNote}>{note}</span> : null}
      </button>
      <div className={css.inspectorSectionContent}>{children}</div>
    </div>
  );
}
