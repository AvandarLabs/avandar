import { msg } from "@lingui/core/macro";
import { TableBlockView } from "./TableBlockView";
import type {
  AvaPageConfig,
  TableBlockProps,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { I18n } from "@lingui/core";

function _createTableBlockFields(
  i18n: I18n,
): AvaPageConfig["components"]["TableBlock"]["fields"] {
  return {
    delimiter: {
      label: i18n._(msg`Delimiter`),
      type: "select",
      options: [
        { label: i18n._(msg`Comma (,)`), value: "comma" },
        { label: i18n._(msg`Tab`), value: "tab" },
        { label: i18n._(msg`Pipe (|)`), value: "pipe" },
      ],
    },
    hasHeader: {
      label: i18n._(msg`Header row`),
      type: "radio",
      options: [
        { label: i18n._(msg`Yes`), value: true },
        { label: i18n._(msg`No`), value: false },
      ],
    },
    data: { label: i18n._(msg`Data`), type: "textarea" },
  };
}

/** Creates the TableBlock Puck configuration for the dashboard editor. */
export function createTableBlockConfig({
  i18n,
}: Readonly<{ i18n: I18n }>): AvaPageConfig["components"]["TableBlock"] {
  return {
    label: i18n._(msg`Table`),
    fields: _createTableBlockFields(i18n),
    defaultProps: {
      data: "label,value\nA,10\nB,20\nC,30",
      delimiter: "comma",
      hasHeader: true,
    },
    render: (props: TableBlockProps) => {
      return (
        <TableBlockView
          blockProps={props}
          emptyLabel={i18n._(msg`Add tabular data to render a simple table.`)}
        />
      );
    },
  };
}
