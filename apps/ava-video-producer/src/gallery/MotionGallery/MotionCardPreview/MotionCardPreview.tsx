import { useId, useMemo, type ReactNode, type Ref } from "react";
import { Icon } from "../Icon";
import { CatalogErrorBadge } from "./CatalogErrorBadge";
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

/** The stock request a card renders: its motion with the resolved content. */
function _makeCardRequest(
  options: Readonly<{
    presetId: Preset["id"];
    resolvedInput: ContentDraft["resolvedInput"] | undefined;
  }>,
): StockRequest {
  const { presetId, resolvedInput } = options;
  return {
    preset: presetId,
    schemaVersion: 1,
    input: resolvedInput,
  } as StockRequest;
}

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
    return _makeCardRequest({
      presetId: preset.id,
      resolvedInput: contentState?.resolvedInput,
    });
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
      {hasCatalogError ? <CatalogErrorBadge id={errorId} /> : null}
      <span className={css.motionCardPreviewPreviewOpen}>
        <Icon name="arrow" size={21} />
      </span>
    </button>
  );
}
