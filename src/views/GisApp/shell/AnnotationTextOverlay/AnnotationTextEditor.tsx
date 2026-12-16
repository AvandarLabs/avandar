import { useLingui } from "@lingui/react/macro";
import { useLayoutEffect, useRef } from "react";
import css from "@/views/GisApp/shell/AnnotationTextOverlay/AnnotationTextOverlay.module.css";
import { useProjectedOverlayPoint } from "@/views/GisApp/shell/AnnotationTextOverlay/useProjectedOverlayPoint";
import type { TextFeature } from "@/views/GisApp/shell/AnnotationTextOverlay/useProjectedOverlayPoint";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

type Props = {
  map: MapLibreMap;
  feature: TextFeature;
  onTextChange: (text: string) => void;
  onCommit: () => void;
};

function _commitOnce({
  didCommit,
  onCommit,
}: Readonly<{
  didCommit: { current: boolean };
  onCommit: () => void;
}>): void {
  if (didCommit.current) {
    return;
  }
  didCommit.current = true;
  onCommit();
}

function useFocusOverlayEditor({
  editorRef,
  featureId,
}: Readonly<{
  editorRef: RefObject<HTMLTextAreaElement | null>;
  featureId: string;
}>): void {
  useLayoutEffect(
    function focusAndSelectOverlayText() {
      const editor = editorRef.current;
      if (!editor) {
        return;
      }
      editor.focus();
      editor.select();
    },
    [editorRef, featureId],
  );
}

/** In-place textarea editor positioned over a text annotation's map point. */
export function AnnotationTextEditor(props: Readonly<Props>): ReactNode {
  const { map, feature, onTextChange, onCommit } = props;
  const { t } = useLingui();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const didCommit = useRef(false);
  const point = useProjectedOverlayPoint(map, feature);
  useFocusOverlayEditor({ editorRef, featureId: feature.id });
  const onEditorKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }
    event.preventDefault();
    _commitOnce({ didCommit, onCommit });
  };
  return (
    <div
      className={css.annotationTextOverlay}
      style={{
        left: point.x,
        top: point.y,
        color: feature.color,
        fontSize: feature.sizePx,
      }}
    >
      <textarea
        ref={editorRef}
        data-testid="annotation-text-overlay"
        className={css.annotationTextOverlayEditor}
        aria-label={t`Annotation text`}
        value={feature.text}
        rows={1}
        onChange={(event) => {
          onTextChange(event.currentTarget.value);
        }}
        onKeyDown={onEditorKeyDown}
        onBlur={() => {
          _commitOnce({ didCommit, onCommit });
        }}
      />
    </div>
  );
}
