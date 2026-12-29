import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useEffect } from "react";
import { AnnotationFeatureFields } from "@/views/GisApp/panels/LayerInspector/AnnotationFeatureInspector/AnnotationFeatureFields";
import css from "@/views/GisApp/panels/LayerInspector/AnnotationFeatureInspector/AnnotationFeatureInspector.module.css";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ReactNode } from "react";

type Props = {
  feature: AvaMapConfig.AnnotationFeature;
  onFeatureChange: (feature: AvaMapConfig.AnnotationFeature) => void;
  onDelete: () => void;
};

function _isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

function useAnnotationDeleteHotkey(onDelete: () => void): void {
  useEffect(
    function registerAnnotationDeleteHotkey() {
      const onKeyDown = (event: KeyboardEvent): void => {
        if (_isTypingTarget(event.target)) {
          return;
        }
        if (event.key !== "Delete" && event.key !== "Backspace") {
          return;
        }
        event.preventDefault();
        onDelete();
      };
      window.addEventListener("keydown", onKeyDown);
      return () => {
        window.removeEventListener("keydown", onKeyDown);
      };
    },
    [onDelete],
  );
}

/** Compact editor for one selected annotation feature. */
export function AnnotationFeatureInspector({
  feature,
  onFeatureChange,
  onDelete,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  useAnnotationDeleteHotkey(onDelete);
  return (
    <Stack className={css.annotationFeatureInspector} gap="sm">
      <AnnotationFeatureFields
        feature={feature}
        onFeatureChange={onFeatureChange}
      />
      <Button color="red" variant="light" onClick={onDelete}>
        {t`Delete annotation`}
      </Button>
    </Stack>
  );
}
