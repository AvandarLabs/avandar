import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { dataQuestionLabel } from "@/views/DataPageView/gadgets/copy/dataQuestionLabel/dataQuestionLabel";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { DataFrameContent } from "./DataFrameContent";
import { DataFrameTitle } from "./DataFrameTitle";
import { GadgetFilterLine } from "./GadgetFilterLine";
import css from "./GadgetFrame.module.css";
import { getSettingsBurst } from "./getSettingsBurst";
import { isNothingForChoice } from "./isNothingForChoice";
import { makeGadgetFrameStateFromLoad } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

type DataFrameProps = Readonly<
  GadgetFrameProps & { view: AnyGadgetView | undefined }
>;

function _getAutomaticTitle({
  block,
  hasDescriptor,
  view,
  i18n,
}: Pick<DataFrameProps, "block" | "view"> &
  Pick<ReturnType<typeof useLingui>, "i18n"> & {
    hasDescriptor: boolean;
  }): string {
  const numberSettings =
    block.kind === "number" && hasDescriptor
      ? (block.settings as NumberGadgetSettings)
      : undefined;
  const chartSettings =
    block.kind === "chart" && hasDescriptor
      ? (block.settings as ChartGadgetSettings)
      : undefined;
  const form = numberSettings?.query.form ?? chartSettings?.query.form;
  return form
    ? dataQuestionLabel(form)
    : view
      ? i18n._(view.label)
      : i18n._(msg`Block`);
}

function useDataFrameEditing({
  block,
  onChange,
}: Pick<DataFrameProps, "block" | "onChange">) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [addedFilterId, setAddedFilterId] = useState<string>();
  const region = useRef<HTMLElement>(null);
  const saveSettings = (settings: Json) => {
    onChange?.(
      { settings },
      getSettingsBurst({ before: block.settings, after: settings }),
    );
  };
  const added = (message: string) => {
    setAnnouncement(message);
    region.current?.focus();
  };
  // Closes the settings, so that the new filter's chip can be chosen from.
  const openAddedFilter = (filterId: string) => {
    setSettingsOpen(false);
    setAddedFilterId(filterId);
  };
  return {
    addedFilterId,
    openAddedFilter,
    closeAddedFilter: () => {
      setAddedFilterId(undefined);
    },
    settingsOpen,
    setSettingsOpen,
    announcement,
    region,
    saveSettings,
    added,
  };
}

type Inputs = Pick<GadgetFrameProps, "block" | "scope">;

/**
 * The block and filters that what is on screen was loaded with, so that it is
 * never drawn under the names of what is still loading. Once nothing of it is
 * on screen, the earlier result is not shown again.
 */
function useShownLoad({
  block,
  scope,
  load,
  isPlaceholderData,
  isRemoved,
}: Inputs & {
  load: GadgetLoad | undefined;
  isPlaceholderData: boolean;

  /** True when the block is drawing no result, ready or not. */
  isRemoved: boolean;
}): { shown: Inputs; shownLoad: GadgetLoad | undefined } {
  const [onScreen, setOnScreen] = useState<Inputs>();
  const current = load ? { block, scope } : undefined;
  const nextFrame = isRemoved
    ? undefined
    : isPlaceholderData
      ? onScreen
      : current;
  if (
    nextFrame?.block !== onScreen?.block ||
    nextFrame?.scope !== onScreen?.scope
  ) {
    setOnScreen(nextFrame);
  }
  return {
    shown: (isPlaceholderData && onScreen) || { block, scope },
    shownLoad: isPlaceholderData && !onScreen ? undefined : load,
  };
}

function useDataFrame({
  block,
  data,
  mode,
  scope,
  isScopeLoading = false,
  hasScopeFailed = false,
  retryScope,
  onChange,
  view,
}: DataFrameProps) {
  const { t, i18n } = useLingui();
  const opened = GadgetDescriptors.openBlock(block);
  const { load, isLoading, isPlaceholderData, retry } = useGadgetResult({
    block,
    data,
    filters: scope.applied,
    isReady: (opened?.isReady ?? false) && !isScopeLoading && !hasScopeFailed,
  });
  const { shown, shownLoad } = useShownLoad({
    block,
    scope,
    load,
    isPlaceholderData,
    isRemoved: !opened?.isReady || hasScopeFailed,
  });
  const state = makeGadgetFrameStateFromLoad({
    opened,
    load:
      hasScopeFailed && opened?.isReady
        ? { status: "unavailable", reason: "failed" }
        : shownLoad,
    isLoading: isLoading || isScopeLoading,
    isPlaceholderData,
  });
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const automatic = _getAutomaticTitle({
    block: shown.block,
    hasDescriptor: !!GadgetDescriptors.openBlock(shown.block),
    view,
    i18n,
  });
  const privateUnavailable =
    mode !== "edit" &&
    state.kind === "unavailable" &&
    state.reason !== "failed";
  const title = privateUnavailable ? t`Not available` : block.name || automatic;
  const editor = useDataFrameEditing({ block, onChange });
  return {
    ...editor,
    shown,
    state,
    retry: () => {
      retryScope?.();
      // Without its filters known there is nothing to load yet.
      if (!hasScopeFailed) {
        retry();
      }
    },
    drawing,
    automatic,
    privateUnavailable,
    title,
  };
}

/** Draws an interactive gadget and its data state. */
export function DataFrame({ mode, ...gadgetProps }: DataFrameProps): ReactNode {
  const frame = useDataFrame({ mode, ...gadgetProps });
  const {
    state,
    privateUnavailable,
    title,
    region,
    announcement,
    setSettingsOpen,
  } = frame;
  if (
    (state.kind === "locked" || state.kind === "not_set_up") &&
    mode !== "edit"
  ) {
    return null;
  }
  return (
    <section
      ref={region}
      tabIndex={-1}
      aria-label={title}
      aria-busy={
        state.kind === "ready" && state.isRefreshing ? true : undefined
      }
      // A number's words can need more than its block's height, whether they
      // are a result, no rows or a reason there is none.
      data-grows={
        gadgetProps.block.kind === "number" &&
        ["ready", "empty", "unavailable"].includes(state.kind)
          ? true
          : undefined
      }
      className={css.gadgetFrame}
    >
      {privateUnavailable ? null : (
        <DataFrameTitle mode={mode} {...gadgetProps} {...frame} />
      )}
      {privateUnavailable ? null : (
        <GadgetFilterLine
          {...gadgetProps}
          {...frame.shown}
          currentBlock={gadgetProps.block}
          addedFilterId={frame.addedFilterId}
          onAddedClose={frame.closeAddedFilter}
          mode={mode}
          isShowingResult={
            state.kind === "ready" &&
            !isNothingForChoice({ state, ...frame.shown })
          }
        />
      )}
      <DataFrameContent
        mode={mode}
        {...gadgetProps}
        {...frame}
        saveSettings={gadgetProps.onChange && frame.saveSettings}
        chooseSettings={
          gadgetProps.onChange &&
          (() => {
            setSettingsOpen(true);
          })
        }
      />
      <span className={css.live} aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}
