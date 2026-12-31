import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useImperativeHandle, useRef, useState } from "react";
import css from "@/views/DataPageView/page/filters/FilterBar/FilterBar.module.css";
import { FieldPicker } from "./FieldPicker";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode, Ref } from "react";

type Props = {
  ref?: Ref<HTMLButtonElement>;
  data: GadgetDataSource;
  getSources: () => GadgetSources;
  onAdd: (filter: DataPageDocument.Filter) => void;
};

/** "Add page filter", which asks for the field to filter by. */
export function AddFilterButton({
  ref,
  data,
  getSources,
  onAdd,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => {
    return button.current!;
  }, []);

  return (
    <Popover
      opened={isOpen}
      onChange={setIsOpen}
      position="bottom-start"
      middlewares={{ flip: true, shift: { padding: 16 } }}
      trapFocus
      closeOnEscape={false}
      returnFocus={false}
    >
      <Popover.Target>
        <Button
          ref={button}
          variant="subtle"
          size="sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          {t`Add page filter`}
        </Button>
      </Popover.Target>
      <Popover.Dropdown
        className={css.dropdown}
        aria-label={t`Filter this page by`}
        onKeyDownCapture={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setIsOpen(false);
            button.current?.focus();
          }
        }}
      >
        <FieldPicker
          data={data}
          sources={getSources()}
          onPick={(filter) => {
            setIsOpen(false);
            onAdd(filter);
          }}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
