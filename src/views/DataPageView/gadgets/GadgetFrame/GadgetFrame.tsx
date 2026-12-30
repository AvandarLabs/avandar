import { Trans, useLingui } from "@lingui/react/macro";
import { Switch } from "@mantine/core";
import { Suspense, useRef, useState } from "react";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { PluginErrorBoundary } from "@/lib/plugins/PluginErrorBoundary/PluginErrorBoundary";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { GadgetSettingsContext } from "@/views/DataPageView/gadgets/GadgetSettingsContext";
import { GadgetSetupCard } from "@/views/DataPageView/gadgets/GadgetSetup/GadgetSetupCard";
import { describeDataQuestion } from "@/views/DataPageView/gadgets/GadgetSetup/describeDataQuestion";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { MapSetupCard } from "@/views/DataPageView/gadgets/MapGadget/MapSetupCard";
import { NumberSetupCard } from "@/views/DataPageView/gadgets/NumberGadget/NumberSetupCard";
import { GadgetFilterLine } from "./GadgetFilterLine";
import { GadgetStateMessage } from "./GadgetStateMessage";
import { GadgetTitleLine } from "./GadgetTitleLine";
import { GadgetToolbar } from "./GadgetToolbar";
import { getGadgetFrameState } from "./getGadgetFrameState/getGadgetFrameState";
import css from "./GadgetFrame.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Json } from "$/types/database.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.GadgetBlock; data: GadgetDataSource; mode: "edit" | "read" | "print"; scope: { applied: readonly AppliedFilter[]; skipped: readonly unknown[] }; onChange?: (changes: GadgetBlockChanges, burst?: string) => void };

/** Draws a named block, its controls, and its current data state. */
export function GadgetFrame(props: Readonly<Props>): ReactNode {
  const view = GadgetViews.get(props.block.kind);
  if (view?.drawing.type === "plain") return <PlainFrame {...props} Body={view.drawing.Body} />;
  return <DataFrame {...props} view={view} />;
}
function PlainFrame({ block, Body }: Readonly<Props & { Body: React.ComponentType<{ block: DataPageDocument.GadgetBlock }> }>): ReactNode {
  return <section className={css.gadgetFrame} aria-label={block.name}><div className={css.gadgetFrameTitle}>{!block.hideName && block.name}</div><div className={css.gadgetFrameBody}><Body block={block} /></div></section>;
}
function DataFrame({ block, data, mode, scope, onChange, view }: Readonly<Props & { view: AnyGadgetView | undefined }>): ReactNode {
  const { t, i18n } = useLingui();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const region = useRef<HTMLElement>(null);
  const opened = GadgetDescriptors.openBlock(block);
  const { load, isLoading, retry } = useGadgetResult({ block, data, filters: scope.applied, isReady: opened?.isReady ?? false });
  const state = getGadgetFrameState({ opened, load, isLoading });
  const drawing = view?.drawing.type === "data" ? view.drawing : undefined;
  const numberSettings = block.kind === "number" && opened ? block.settings as NumberGadgetSettings : undefined;
  const chartSettings = block.kind === "chart" && opened ? block.settings as ChartGadgetSettings : undefined;
  const form = numberSettings?.query.form ?? chartSettings?.query.form;
  const automatic = form ? describeDataQuestion(form) : view ? i18n._(view.label) : t`Block`;
  const privateUnavailable = mode !== "edit" && state.kind === "unavailable" && state.reason !== "failed";
  const title = privateUnavailable ? t`Not available` : block.name || automatic;
  const saveSettings = (settings: Json) => {
    const before = block.settings as Record<string, unknown>;
    const after = settings as Record<string, unknown>;
    const fields = Object.keys({ ...before, ...after }).filter(key => before[key] !== after[key]);
    const burst = fields.length === 1 && fields[0] === "unit" ? "settings:unit" : undefined;
    onChange?.({ settings }, burst);
  };
  const added = (message: string) => { setAnnouncement(message); region.current?.focus(); };
  const showTitle = <Switch label={t`Show title`} checked={!block.hideName} onChange={(event) => onChange?.({ hideName: event.currentTarget.checked ? undefined : true })} />;
  const fallback = <GadgetStateMessage state={{ kind: "unavailable", reason: "failed" }} mode={mode} isMap={block.kind === "map"} retry={retry} choose={() => setSettingsOpen(true)} />;
  if (state.kind === "locked" && mode !== "edit") return null;
  if (state.kind === "not_set_up" && mode !== "edit") return null;
  return <section ref={region} tabIndex={-1} aria-label={title} aria-busy={state.kind === "ready" && state.isRefreshing ? true : undefined} className={css.gadgetFrame}>
    {!privateUnavailable && <GadgetTitleLine title={automatic} name={block.name} hidden={block.hideName} mode={mode} isNumber={block.kind === "number"} onName={name => onChange?.({ name: name || undefined }, "name")}>
      {mode === "edit" && drawing && state.kind !== "not_set_up" && state.kind !== "locked" ? <GadgetToolbar kind={block.kind} opened={settingsOpen} setOpened={setSettingsOpen}><GadgetSettingsContext.Provider value={{ blockId: block.id, result: state.kind === "ready" && state.result.type === "rows" ? state.result.rows : undefined, showTitleControl: showTitle }}><Suspense fallback={null}>{drawing.renderSettings({ settings: block.settings, onChange: saveSettings })}</Suspense></GadgetSettingsContext.Provider></GadgetToolbar> : null}
    </GadgetTitleLine>}
    <GadgetFilterLine />
    <div className={css.gadgetFrameBody}><PluginErrorBoundary pluginName={block.kind} fallback={fallback}>
      {state.kind === "locked" ? <Trans>This part can't be changed here. It's kept as it is.</Trans> : state.kind === "not_set_up" ? block.kind === "chart" ? <GadgetSetupCard kind="chart" settings={block.settings as ChartGadgetSettings} onChange={saveSettings} onAdded={added} /> : block.kind === "number" ? <NumberSetupCard settings={block.settings as NumberGadgetSettings} onChange={saveSettings} onAdded={added} /> : <MapSetupCard settings={block.settings as MapGadgetSettings} onChange={saveSettings} onAdded={added} /> : state.kind === "ready" && drawing ? <div className={state.isRefreshing ? css.refreshing : css.drawing}>{drawing.renderWidget({ block, data, filters: scope.applied, mode })}</div> : <GadgetStateMessage state={state} mode={mode} isMap={block.kind === "map"} retry={retry} choose={() => setSettingsOpen(true)} />}
    </PluginErrorBoundary></div>
    <span className={css.live} aria-live="polite">{announcement}</span>
  </section>;
}
