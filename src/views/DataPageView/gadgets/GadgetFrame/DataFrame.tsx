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
import { makeGadgetFrameStateFromLoad } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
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
  return {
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
 * never drawn under the names of what is still loading.
 */
function useShownInputs({
  block,
  scope,
  isLoaded,
  isPlaceholderData,
}: Inputs & { isLoaded: boolean; isPlaceholderData: boolean }): Inputs {
  const [loaded, setLoaded] = useState<Inputs>({ block, scope });
  const isNewer =
    isLoaded &&
    !isPlaceholderData &&
    (loaded.block !== block || loaded.scope !== scope);
  if (isNewer) {
    setLoaded({ block, scope });
  }
  return isPlaceholderData ? loaded : { block, scope };
}

function useDataFrame({
  block,
  data,
  mode,
  scope,
  isScopeLoading = false,
  scopeFailure,
  onChange,
  view,
}: DataFrameProps) {
  const { t, i18n } = useLingui();
  const opened = GadgetDescriptors.openBlock(block);
  const { load, isLoading, isPlaceholderData, retry } = useGadgetResult({
    block,
    data,
    filters: scope.applied,
    isReady: (opened?.isReady ?? false) && !isScopeLoading && !scopeFailure,
  });
  const state = makeGadgetFrameStateFromLoad({
    opened,
    load:
      scopeFailure && opened?.isReady
        ? { status: "unavailable", reason: "failed" }
        : load,
    isLoading: isLoading || isScopeLoading,
    isPlaceholderData,
  });
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const shown = useShownInputs({
    block,
    scope,
    isLoaded: load !== undefined,
    isPlaceholderData,
  });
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
    retry: scopeFailure?.retry ?? retry,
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
      className={css.gadgetFrame}
    >
      {privateUnavailable ? null : (
        <DataFrameTitle mode={mode} {...gadgetProps} {...frame} />
      )}
      <GadgetFilterLine {...frame.shown} />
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
