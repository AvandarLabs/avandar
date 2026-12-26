import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Divider, Group } from "@mantine/core";
import {
  IconBold,
  IconItalic,
  IconLink,
  IconList,
  IconListNumbers,
  IconUnderline,
} from "@tabler/icons-react";
import { useEditorState } from "@tiptap/react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { FormatButton } from "@/views/DataPageView/page/TextToolbar/FormatButton";
import { TextKindMenu } from "@/views/DataPageView/page/TextToolbar/TextKindMenu";
import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";
import type { ChainedCommands } from "@tiptap/core";
import type { ReactNode } from "react";

type Format = {
  /** The editor's own name for it. */
  name: string;
  label: MessageDescriptor;
  shortcut?: readonly string[];
  icon: Icon;
  toggle: (chain: ChainedCommands) => ChainedCommands;
};

const MARKS: readonly Format[] = [
  {
    name: "bold",
    label: msg`Bold`,
    shortcut: ["mod", "B"],
    icon: IconBold,
    toggle: (chain) => {
      return chain.toggleBold();
    },
  },
  {
    name: "italic",
    label: msg`Italic`,
    shortcut: ["mod", "I"],
    icon: IconItalic,
    toggle: (chain) => {
      return chain.toggleItalic();
    },
  },
  {
    name: "underline",
    label: msg`Underline`,
    shortcut: ["mod", "U"],
    icon: IconUnderline,
    toggle: (chain) => {
      return chain.toggleUnderline();
    },
  },
];

const LISTS: readonly Format[] = [
  {
    name: "bulletList",
    label: msg`Bulleted list`,
    icon: IconList,
    toggle: (chain) => {
      return chain.toggleBulletList();
    },
  },
  {
    name: "orderedList",
    label: msg`Numbered list`,
    icon: IconListNumbers,
    toggle: (chain) => {
      return chain.toggleOrderedList();
    },
  },
];

const FORMAT_NAMES = [...MARKS, ...LISTS].map(({ name }) => {
  return name;
});

type Props = { onLink: () => void };

/** The usual formatting for selected words, and what kind of text they are. */
export function FormatButtons({ onLink }: Props): ReactNode {
  const { i18n, t } = useLingui();
  const { editor } = useDataPageEditorSession();
  const activeNames = useEditorState({
    editor,
    selector: () => {
      return [...FORMAT_NAMES, "link"].filter((name) => {
        return editor.isActive(name);
      });
    },
  });
  const renderFormat = ({ name, label, shortcut, icon, toggle }: Format) => {
    return (
      <FormatButton
        key={name}
        label={i18n._(label)}
        shortcut={shortcut}
        icon={icon}
        isActive={activeNames.includes(name)}
        onClick={() => {
          focusDataPage(editor);
          toggle(editor.chain()).run();
        }}
      />
    );
  };
  return (
    <Group gap={2} wrap="nowrap">
      {MARKS.map(renderFormat)}
      <FormatButton
        label={t`Link`}
        shortcut={["mod", "K"]}
        icon={IconLink}
        isActive={activeNames.includes("link")}
        onClick={onLink}
      />
      <Divider orientation="vertical" my={4} />
      <TextKindMenu />
      <Divider orientation="vertical" my={4} />
      {LISTS.map(renderFormat)}
    </Group>
  );
}
