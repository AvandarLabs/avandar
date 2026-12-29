import { useLingui } from "@lingui/react/macro";
import css from "@/views/GisApp/panels/LayerPanel/AnnotationLayerRow/AnnotationLayerRow.module.css";
import { AnnotationLayerSelectButton } from "@/views/GisApp/panels/LayerPanel/AnnotationLayerRow/AnnotationLayerSelectButton";
import { LayerVisibilityButton } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerVisibilityButton";
import type { ReactNode } from "react";

type Props = {
  isVisible: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onToggleVisible: () => void;
  onMoveByOffset: (offset: -1 | 1) => void;
};

/** Pinned overlay row for persisted annotations; not a data layer. */
export function AnnotationLayerRow(props: Readonly<Props>): ReactNode {
  const { isVisible, isSelected, onSelect, onToggleVisible, onMoveByOffset } =
    props;
  const { t } = useLingui();
  const name = t`Annotations`;
  const keyboardMoveId = "annotations-keyboard-move-instructions";
  return (
    <li>
      <div
        className={css.annotationLayerRow}
        data-selected={isSelected}
        data-hidden={!isVisible}
      >
        <span aria-hidden />
        <LayerVisibilityButton
          layerName={name}
          isVisible={isVisible}
          onClick={onToggleVisible}
        />
        <AnnotationLayerSelectButton
          name={name}
          isSelected={isSelected}
          keyboardMoveId={keyboardMoveId}
          onSelect={onSelect}
          onMoveByOffset={onMoveByOffset}
        />
        <span aria-hidden />
        <span
          id={keyboardMoveId}
          className={css.annotationLayerRowInstructions}
        >
          {t`Hold Alt and press the up or down arrow to move this layer.`}
        </span>
      </div>
    </li>
  );
}
