import { useId, useMemo, type ReactNode, type Ref } from "react";
import { Icon } from "../Icon";
import { LiveMotionCardGraphic } from "./LiveMotionCardGraphic";
import css from "./MotionCardPreview.module.css";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { ContentDraft } from "../ContentControls/ContentDraftModule/ContentDraftModule";
import type { Preset } from "../Preset.types";

const CARD_GRAPHIC_CLASS_NAMES = {
  still: css.motionCardPreviewCardStill,
  stale: css.motionCardPreviewCardStale,
  fitBlocked: css.motionCardPreviewCardFitBlocked,
} as const;

type Props = {
  element: Ref<HTMLButtonElement>;
  preset: Preset;
  visible: boolean;
  contentState?: ContentDraft;
  frame: number;
  hasCatalogError?: boolean;
  onOpen: (preset: Preset) => void;
};
/** Renders the visible MotionCard thumbnail and its preview-opening button. */
export function MotionCardPreview({
  element,
  preset,
  visible,
  contentState,
  frame,
  hasCatalogError = false,
  onOpen,
}: Readonly<Props>): ReactNode {
  const errorId = useId();
  const request = useMemo(() => {
    return {
      preset: preset.id,
      schemaVersion: 1,
      input: contentState?.resolvedInput,
    } as StockRequest;
  }, [preset.id, contentState?.resolvedInput]);
  return (
    <button
      ref={element}
      className={css.motionCardPreviewCardPreview}
      onClick={() => {
        return onOpen(preset);
      }}
      aria-label={`Explore ${preset.name}`}
      aria-describedby={hasCatalogError ? errorId : undefined}
    >
      {visible ? (
        <LiveMotionCardGraphic
          presetId={preset.id}
          request={request}
          frame={frame}
          classNames={CARD_GRAPHIC_CLASS_NAMES}
        />
      ) : (
        <span className={css.motionCardPreviewCardStill} aria-hidden="true">
          <Icon name="pause" size={24} />
        </span>
      )}
      {hasCatalogError ? (
        <span
          className={css.motionCardPreviewCatalogError}
          id={errorId}
          title="A built-in example has a text fit error"
        >
          <Icon name="close" size={16} />
          <span className="sr-only">
            A built-in example has a text fit error
          </span>
        </span>
      ) : null}
      <span className={css.motionCardPreviewPreviewOpen}>
        <Icon name="arrow" size={21} />
      </span>
    </button>
  );
}
