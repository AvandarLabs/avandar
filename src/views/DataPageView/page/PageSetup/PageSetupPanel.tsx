import { useLingui } from "@lingui/react/macro";
import { Divider, Radio, SegmentedControl, Switch, Text, Tooltip } from "@mantine/core";
import { IconCheck, IconColumns, IconLayoutAlignCenter, IconLayoutNavbar, IconPhoto, IconSignature, IconTextCaption } from "@tabler/icons-react";
import { isHeaderPartOn } from "@/views/DataPageView/page/PageSetup/setHeaderPart";
import css from "@/views/DataPageView/page/PageSetup/PageSetup.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPart } from "@/views/DataPageView/page/PageSetup/setHeaderPart";
import type { ReactNode, RefObject } from "react";

type Props = { header: DataPageDocument.Header; style: DataPageDocument.Style; showTitle: boolean; coverSwitch: RefObject<HTMLInputElement | null>; onPart: (part: HeaderPart, isOn: boolean) => void; onTitle: (isOn: boolean, wasFocused: boolean) => void; onStyle: (key: keyof DataPageDocument.Style, value: string) => void };

/** Controls page width, header parts and appearance. */
export function PageSetupPanel({ header, style, showTitle, coverSwitch, onPart, onTitle, onStyle }: Props): ReactNode {
  const { t } = useLingui();
  const widths = [{ value: "narrow", label: t`Narrow`, note: t`For reading`, Icon: IconLayoutAlignCenter }, { value: "standard", label: t`Standard`, note: t`Words and data`, Icon: IconColumns }, { value: "full", label: t`Full window`, note: t`Fills the window`, Icon: IconLayoutNavbar }];
  const parts = [{ value: "cover" as const, label: t`Cover picture`, Icon: IconPhoto }, { value: "logo" as const, label: t`Logo`, Icon: IconPhoto }, { value: "subtitle" as const, label: t`Subtitle`, Icon: IconTextCaption }, { value: "byline" as const, label: t`Author and date`, Icon: IconSignature }];
  const themes = [{ value: "default", label: t`Default` }, { value: "ocean", label: t`Ocean` }, { value: "forest", label: t`Forest` }, { value: "rose", label: t`Rose` }, { value: "amber", label: t`Amber` }, { value: "graphite", label: t`Graphite` }];
  return <div className={css.panel}>
    <Radio.Group label={t`Page width`} classNames={{ label: css.section }} value={style.width} onChange={(value) => onStyle("width", value)}>{widths.map(({ value, label, note, Icon }) => <Radio.Card key={value} value={value} className={css.widthRow}><Icon size={16} aria-hidden /><span className={style.width === value ? css.selected : undefined}>{label}</span><span className={css.note}>{note}</span>{style.width === value ? <IconCheck size={16} aria-hidden /> : null}</Radio.Card>)}</Radio.Group>
    <Text className={css.phoneNote}>{t`On a phone every page fills the screen.`}</Text>
    <Divider my="sm" />
    <Text className={css.section}>{t`Above the text`}</Text>
    {showTitle ? <Switch className={css.switch} color="neutral.6" label={t`Title`} checked={!header.hideTitle} onChange={(event) => onTitle(event.currentTarget.checked, document.activeElement === event.currentTarget)} /> : null}
    {parts.map(({ value, label, Icon }) => <Switch key={value} ref={value === "cover" ? coverSwitch : undefined} className={css.switch} color="neutral.6" label={<><Icon size={16} aria-hidden /> {label}</>} checked={isHeaderPartOn(header, value)} onChange={(event) => onPart(value, event.currentTarget.checked)} />)}
    <Text className={css.hint}>{t`Readers only see the parts you fill in.`}</Text>
    <Divider my="sm" />
    <Text className={css.section}>{t`Look`}</Text>
    <div className={css.look}><Radio.Group label={t`Colors`} className={css.colors} value={style.theme} onChange={(value) => onStyle("theme", value)}>{themes.map(({ value, label }) => <Tooltip key={value} label={label}><Radio.Card value={value} aria-label={label} data-theme={value} className={css.color}><span /></Radio.Card></Tooltip>)}</Radio.Group></div>
    <div className={css.look}><Text size="sm">{t`Headings`}</Text><SegmentedControl size="xs" aria-label={t`Headings`} value={style.typography} onChange={(value) => onStyle("typography", value)} data={[{ value: "system", label: t`Sans` }, { value: "serif", label: <span className={css.serif}>{t`Serif`}</span> }, { value: "mono", label: <span className={css.mono}>{t`Mono`}</span> }]} /></div>
  </div>;
}
