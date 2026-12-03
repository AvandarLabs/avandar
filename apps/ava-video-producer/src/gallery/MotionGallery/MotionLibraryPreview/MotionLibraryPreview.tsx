import { useState } from "react";
import { stockContracts } from "../../../stock/registry/stockContracts";
import { ContentDraftModule } from "../ContentControls/ContentDraftModule/ContentDraftModule";
import { findMotionPreset } from "../findMotionPreset";
import { PreviewDialog } from "../PreviewDialog/PreviewDialog";
import { getMotionLibraryPreviewProps } from "./getMotionLibraryPreviewProps";
import type { StockJsonValue } from "../../../stock/contracts/StockContract.types";
import type { ContentDraft } from "../ContentControls/ContentDraftModule/ContentDraftModule";
import type { MotionLibraryPreviewOptions } from "./getMotionLibraryPreviewProps";
import type { ReactNode } from "react";

type Props = MotionLibraryPreviewOptions;

/** The selected preset's preview retains the gallery's state and navigation. */
export function MotionLibraryPreview({
  state,
  accent,
  background,
  selectedColors,
}: Readonly<Props>): ReactNode {
  const [example, setExample] = useState<{
    presetId: string;
    content: ContentDraft;
  }>();
  const props = getMotionLibraryPreviewProps({
    state,
    accent,
    background,
    selectedColors,
  });
  if (!props) {
    return null;
  }
  const selectedExample =
    example?.presetId === props.preset.id ? example : undefined;
  return (
    <PreviewDialog
      {...props}
      contentState={selectedExample?.content ?? props.contentState}
      onContentChange={(content) => {
        setExample(undefined);
        props.onContentChange(content);
      }}
      onOpenExample={(presetId, fixtureId) => {
        const preset = findMotionPreset(presetId);
        if (!preset) {
          return;
        }
        const contract = stockContracts[preset.id];
        const input =
          fixtureId === "default"
            ? contract.defaultInput
            : contract.fixtures.find((fixture) => {
                return fixture.id === fixtureId;
              })?.input;
        if (!input) {
          return;
        }
        const initial = ContentDraftModule.fromPreset(preset.id);
        const content = ContentDraftModule.edit({
          preset: preset.id,
          state: initial,
          path: [],
          value: structuredClone(input) as StockJsonValue,
        });
        setExample({ presetId, content });
        state.onOpen(preset);
      }}
      onPrevious={
        props.onPrevious
          ? () => {
              setExample(undefined);
              props.onPrevious?.();
            }
          : undefined
      }
      onNext={
        props.onNext
          ? () => {
              setExample(undefined);
              props.onNext?.();
            }
          : undefined
      }
      onClose={() => {
        setExample(undefined);
        props.onClose();
      }}
    />
  );
}
