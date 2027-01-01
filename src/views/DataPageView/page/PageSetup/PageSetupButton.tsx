import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { getDataPageAttribute, setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { useDataPageAttribute, useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageSetupPanel } from "@/views/DataPageView/page/PageSetup/PageSetupPanel";
import { setHeaderPart } from "@/views/DataPageView/page/PageSetup/setHeaderPart";
import { HEADER_UPLOAD_KEYS } from "@/views/DataPageView/pictures/HeaderPicture/useHeaderPicture";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPart } from "@/views/DataPageView/page/PageSetup/setHeaderPart";
import type { ReactNode } from "react";

/** Opens the controls for a page's appearance and header. */
export function PageSetupButton(): ReactNode {
  const { t } = useLingui();
  const { editor, isReadOnly, saving } = useDataPageEditorSession();
  const header = useDataPageAttribute("header");
  const style = useDataPageAttribute("style");
  const [opened, setOpened] = useState(false);
  const coverSwitch = useRef<HTMLInputElement>(null);
  const restored = useRef<Partial<Record<HeaderPart, DataPageDocument.Header>>>({});
  if (isReadOnly) return null;
  const canChange = () => {
    if (editor.isDestroyed || !editor.isEditable || isReadOnly || editor.view.dom.closest("[inert]")) return false;
    const { status } = saving.getSnapshot();
    return status !== "stale" && status !== "refused";
  };
  const scrollToHeader = () => {
    editor.view.dom.closest("[data-page-width]")?.querySelector("[data-page-header]")?.scrollIntoView({ block: "nearest" });
  };
  const changePart = (part: HeaderPart, isOn: boolean) => {
    if (!canChange()) return;
    const current = getDataPageAttribute(editor.state, "header");
    if (!isOn) {
      restored.current[part] = current;
      if (part === "cover" || part === "logo") editor.storage.pictureFiles?.uploads.discard(HEADER_UPLOAD_KEYS[part]);
    }
    setDataPageAttribute(editor, { name: "header", value: setHeaderPart(current, { part, isOn, restored: restored.current[part] }) });
    if (isOn) scrollToHeader();
  };
  return <Popover opened={opened} onChange={setOpened} position="bottom-start" width={280} shadow="md" trapFocus returnFocus>
    <Popover.Target><Button variant="subtle" color="neutral" size="compact-sm" leftSection={<IconSettings size={16} />} data-page-setup-trigger="" onClick={() => {
      if (opened || canChange()) setOpened(!opened);
    }}>{t`Page setup`}</Button></Popover.Target>
    <Popover.Dropdown><PageSetupPanel header={header} style={style} showTitle={Boolean(header.hideTitle)} coverSwitch={coverSwitch} onPart={changePart} onTitle={(isOn, wasFocused) => {
      if (!canChange()) return;
      if (isOn && wasFocused) coverSwitch.current?.focus();
      const current = getDataPageAttribute(editor.state, "header");
      const { hideTitle: _hidden, ...visible } = current;
      setDataPageAttribute(editor, { name: "header", value: isOn ? visible : { ...visible, hideTitle: true } });
      if (isOn) scrollToHeader();
    }} onStyle={(key, value) => {
      if (!canChange()) return;
      setDataPageAttribute(editor, { name: "style", value: { ...getDataPageAttribute(editor.state, "style"), [key]: value } });
    }} /></Popover.Dropdown>
  </Popover>;
}
