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
  if (view?.drawing.type === "plain") return <PlainFrame {...props} view={view} Body={view.drawing.Body} />;
  return <DataFrame {...props} view={view} />;
}
function PlainFrame({ block, mode, onChange, view, Body }: Readonly<Props & { view: AnyGadgetView; Body: React.ComponentType<{ block: DataPageDocument.GadgetBlock }> }>): ReactNode {
  const { i18n } = useLingui();
  const automatic = i18n._(view.label);
  return <section className={css.gadgetFrame} aria-label={block.name || automatic}>
    <GadgetTitleLine title={automatic} name={block.name} hidden={block.hideName} mode={mode} isNumber={false} onName={name => onChange?.({ name: name || undefined }, "name")} />
    <div data-gadget-body="" className={css.gadgetFrameBody}><ResettableGadgetBoundary kind={block.kind} mode={mode} retry={() => {}}><Body block={block} /></ResettableGadgetBoundary></div>
  </section>;
}

function ResettableGadgetBoundary({ kind, mode, retry, children }: Readonly<{ kind: string; mode: Props["mode"]; retry: () => void; children: ReactNode }>): ReactNode {
  const [attempt, setAttempt] = useState(0);
  const tryAgain = () => { retry(); setAttempt(value => value + 1); };
  const fallback = <GadgetStateMessage state={{ kind: "unavailable", reason: "failed" }} mode={mode} isMap={kind === "map"} retry={tryAgain} choose={() => {}} />;
  return <PluginErrorBoundary key={attempt} pluginName={kind} fallback={fallback}>{children}</PluginErrorBoundary>;
}

type Change = { path: string[]; before: unknown; after: unknown };
function changedLeaves(before: unknown, after: unknown, path: string[] = []): Change[] {
  if (Object.is(before, after)) return [];
  const beforeObject = before !== null && typeof before === "object";
  const afterObject = after !== null && typeof after === "object";
  if ((beforeObject || afterObject) && (before === undefined || beforeObject) && (after === undefined || afterObject)) {
    if (beforeObject && afterObject && Array.isArray(before) !== Array.isArray(after)) return [{ path, before, after }];
    const previous = (before ?? {}) as Record<string, unknown>;
    const next = (after ?? {}) as Record<string, unknown>;
    return Object.keys({ ...previous, ...next }).flatMap(key => changedLeaves(previous[key], next[key], [...path, key]));
  }
  return [{ path, before, after }];
}
function settingsBurst(before: Json, after: Json): string | undefined {
  // Reconciliation can refresh registry metadata along with a presentation edit.
  const changes = changedLeaves(before, after).filter(change => !(change.path[0] === "columns" && change.path[1] === "registry"));
  if (changes.length !== 1) return undefined;
  const change = changes[0]!;
  const path = change.path;
  const textValue = (value: unknown) => value === undefined || typeof value === "string";
  if (path.length === 1 && path[0] === "unit" && textValue(change.before) && textValue(change.after)) return "settings:unit";
  const field = path.at(-1);
  if (path[0] !== "columns" || path[1] !== "vizConfig" || !field) return undefined;
  const textField = ["label", "color", "labelColor", "tickColor", "stackId"].includes(field) && textValue(change.before) && textValue(change.after);
  const numericValue = (value: unknown) => textValue(value) || typeof value === "number";
  const axisNumber = path.length === 5 && path[2] === "chartStyle" && ["xAxis", "yAxis"].includes(path[3]!) && ["min", "max", "tickInterval", "tickAngle"].includes(field);
  const seriesNumber = path.length === 5 && path[2] === "series" && ["strokeWidth", "fillOpacity"].includes(field);
  if (textField || ((axisNumber || seriesNumber) && numericValue(change.before) && numericValue(change.after))) return `settings:${JSON.stringify(path)}`;
  return undefined;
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
    onChange?.({ settings }, settingsBurst(block.settings, settings));
  };
  const added = (message: string) => { setAnnouncement(message); region.current?.focus(); };
  const showTitle = <Switch color="neutral.6" label={t`Show title`} checked={!block.hideName} onChange={(event) => onChange?.({ hideName: event.currentTarget.checked ? undefined : true })} />;
  if (state.kind === "locked" && mode !== "edit") return null;
  if (state.kind === "not_set_up" && mode !== "edit") return null;
  return <section ref={region} tabIndex={-1} aria-label={title} aria-busy={state.kind === "ready" && state.isRefreshing ? true : undefined} className={css.gadgetFrame}>
    {!privateUnavailable && <GadgetTitleLine title={automatic} name={block.name} hidden={block.hideName} mode={mode} isNumber={block.kind === "number"} onName={name => onChange?.({ name: name || undefined }, "name")}>
      {mode === "edit" && drawing && state.kind !== "not_set_up" && state.kind !== "locked" ? <GadgetToolbar kind={block.kind} opened={settingsOpen} setOpened={setSettingsOpen}><GadgetSettingsContext.Provider value={{ blockId: block.id, result: state.kind === "ready" && state.result.type === "rows" ? state.result.rows : undefined, showTitleControl: showTitle }}><Suspense fallback={null}>{drawing.renderSettings({ settings: block.settings, onChange: saveSettings })}</Suspense></GadgetSettingsContext.Provider></GadgetToolbar> : null}
    </GadgetTitleLine>}
    <GadgetFilterLine />
    <div data-gadget-body="" className={css.gadgetFrameBody}><ResettableGadgetBoundary kind={block.kind} mode={mode} retry={retry}>
      {state.kind === "locked" ? <Trans>This part can't be changed here. It's kept as it is.</Trans> : state.kind === "not_set_up" ? block.kind === "chart" ? <GadgetSetupCard kind="chart" settings={block.settings as ChartGadgetSettings} onChange={saveSettings} onAdded={added} /> : block.kind === "number" ? <NumberSetupCard settings={block.settings as NumberGadgetSettings} onChange={saveSettings} onAdded={added} /> : <MapSetupCard settings={block.settings as MapGadgetSettings} onChange={saveSettings} onAdded={added} /> : state.kind === "ready" && drawing ? <div className={state.isRefreshing ? css.refreshing : css.drawing}>{drawing.renderWidget({ block, data, filters: scope.applied, mode })}</div> : <GadgetStateMessage state={state} mode={mode} isMap={block.kind === "map"} retry={retry} choose={() => setSettingsOpen(true)} />}
    </ResettableGadgetBoundary></div>
    <span className={css.live} aria-live="polite">{announcement}</span>
  </section>;
}
