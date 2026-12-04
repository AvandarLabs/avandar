import { propEq } from "@avandar/utils";
import { useCallback, useState } from "react";
import { stockContracts } from "../../stock/registry/stockContracts";
import { ContentDraftModule } from "./ContentControls/ContentDraftModule/ContentDraftModule";
import { findMotionPreset } from "./findMotionPreset";
import { useMotionLocationSync } from "./useMotionLocationSync";
import type { ContentDraft } from "./ContentControls/ContentDraftModule/ContentDraftModule";
import type { Preset } from "./Preset.types";
import type { Dispatch, SetStateAction } from "react";

type Options = {
  setNotice: Dispatch<SetStateAction<string>>;
  setPlaying: Dispatch<SetStateAction<boolean>>;
};
type Selection = {
  preset?: Preset;
  exampleContent?: ContentDraft;
};

type MotionSelection = {
  selected: Preset | undefined;
  exampleContent: ContentDraft | undefined;
  onOpen: (preset: Preset) => void;
  onOpenExample: (presetId: string, fixtureId: string) => void;
  onClose: () => void;
  clearExampleContent: () => void;
};

type ExampleContentOptions = {
  preset: Preset;
  fixtureId: string;
};

type OpenExampleOptions = {
  presetId: string;
  fixtureId: string;
  setNotice: Options["setNotice"];
  setSelection: Dispatch<SetStateAction<Selection>>;
};

function _getExampleContent({
  preset,
  fixtureId,
}: Readonly<ExampleContentOptions>): ContentDraft | undefined {
  const initial = ContentDraftModule.fromPreset(preset.id);
  if (fixtureId === "default") {
    return initial;
  }
  const fixture = stockContracts[preset.id].fixtures.find(
    propEq<{ id: string }, "id", string>("id", fixtureId),
  );
  return fixture
    ? ContentDraftModule.edit({
        preset: preset.id,
        state: initial,
        path: [],
        value: structuredClone(fixture.input),
      })
    : undefined;
}

function _restoreSelection(preset: Preset | undefined): Selection {
  const historyState: unknown = window.history.state;
  const fixtureId =
    historyState &&
    typeof historyState === "object" &&
    "presetId" in historyState &&
    historyState.presetId === preset?.id &&
    "fixtureId" in historyState &&
    typeof historyState.fixtureId === "string"
      ? historyState.fixtureId
      : undefined;
  return {
    preset,
    exampleContent:
      preset && fixtureId
        ? _getExampleContent({ preset, fixtureId })
        : undefined,
  };
}

/** Opens a preset with one of its declared examples loaded as content. */
function _openExample({
  presetId,
  fixtureId,
  setNotice,
  setSelection,
}: Readonly<OpenExampleOptions>): void {
  const preset = findMotionPreset(presetId);
  const exampleContent = preset && _getExampleContent({ preset, fixtureId });
  if (preset && exampleContent) {
    setNotice("");
    setSelection({ preset, exampleContent });
    window.history.pushState({ presetId, fixtureId }, "", `#${preset.id}`);
  }
}

/** Drops the loaded example while keeping the preset open. */
function _clearExampleContent(
  setSelection: Dispatch<SetStateAction<Selection>>,
): void {
  window.history.replaceState(null, "");
  setSelection((currentSelection) => {
    return { preset: currentSelection.preset };
  });
}

/**
 * Owns the open motion and its URL while preserving gallery notice behavior.
 */
export function useMotionSelection({
  setNotice,
  setPlaying,
}: Readonly<Options>): MotionSelection {
  const [selection, setSelection] = useState<Selection>(() => {
    return _restoreSelection(findMotionPreset(window.location.hash.slice(1)));
  });
  const setSelected = useCallback((preset: Preset | undefined) => {
    setSelection(_restoreSelection(preset));
  }, []);
  useMotionLocationSync({ setSelected, setPlaying });
  const onOpen = useCallback(
    (preset: Preset) => {
      setNotice("");
      setSelection({ preset });
      window.history.pushState(null, "", `#${preset.id}`);
    },
    [setNotice],
  );
  const onOpenExample = (presetId: string, fixtureId: string) => {
    _openExample({ presetId, fixtureId, setNotice, setSelection });
  };
  const onClose = useCallback(() => {
    setSelection({});
    setNotice("");
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  }, [setNotice]);
  return {
    selected: selection.preset,
    exampleContent: selection.exampleContent,
    onOpen,
    onOpenExample,
    onClose,
    clearExampleContent: (): void => {
      _clearExampleContent(setSelection);
    },
  };
}
