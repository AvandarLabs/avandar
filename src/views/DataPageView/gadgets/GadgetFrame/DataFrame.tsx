import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { describeDataQuestion } from "@/views/DataPageView/gadgets/GadgetSetup/describeDataQuestion";
import { DataFrameContent } from "./DataFrameContent";
import { DataFrameTitle } from "./DataFrameTitle";
import { GadgetFilterLine } from "./GadgetFilterLine";
import css from "./GadgetFrame.module.css";
import { getGadgetFrameState } from "./getGadgetFrameState/getGadgetFrameState";
import { getSettingsBurst } from "./getSettingsBurst";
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
    ? describeDataQuestion(form)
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

function useDataFrame({
  block,
  data,
  mode,
  scope,
  onChange,
  view,
}: DataFrameProps) {
  const { t, i18n } = useLingui();
  const opened = GadgetDescriptors.openBlock(block);
  const { load, isLoading, isPlaceholderData, retry } = useGadgetResult({
    block,
    data,
    filters: scope.applied,
    isReady: opened?.isReady ?? false,
  });
  const state = getGadgetFrameState({
    opened,
    load,
    isLoading,
    isPlaceholderData,
  });
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const automatic = _getAutomaticTitle({
    block,
    hasDescriptor: !!opened,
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
    state,
    retry,
    drawing,
    automatic,
    privateUnavailable,
    title,
  };
}

/** Draws an interactive gadget and its data state. */
export function DataFrame(props: DataFrameProps): ReactNode {
  const frame = useDataFrame(props);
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
    props.mode !== "edit"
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
      {privateUnavailable ? null : <DataFrameTitle {...props} {...frame} />}
      <GadgetFilterLine />
      <DataFrameContent
        {...props}
        {...frame}
        chooseSettings={() => {
          setSettingsOpen(true);
        }}
      />
      <span className={css.live} aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}
