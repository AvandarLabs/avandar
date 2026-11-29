import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
// Import `PrismAsyncLight` and `vscDarkPlus` directly from their ESM subpaths
// rather than the package barrel (or `@assistant-ui/react-syntax-highlighter`,
// which imports the barrel), so neither tests nor the bundle load all 250+
// refractor and highlight.js language grammars.
import PrismAsyncLight from "react-syntax-highlighter/dist/esm/prism-async-light";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus";
import { Theme } from "@/config/Theme";
import type { SyntaxHighlighterProps } from "@assistant-ui/react-markdown";
import type { CSSProperties, HTMLProps, ReactElement } from "react";

function _registerChatPrismLanguages(): void {
  PrismAsyncLight.registerLanguage("bash", bash);
  PrismAsyncLight.registerLanguage("sh", bash);
  PrismAsyncLight.registerLanguage("shell", bash);
  PrismAsyncLight.registerLanguage("json", json);
  PrismAsyncLight.registerLanguage("python", python);
  PrismAsyncLight.registerLanguage("py", python);
  PrismAsyncLight.registerLanguage("sql", sql);
  PrismAsyncLight.registerLanguage("duckdb", sql);

  (["javascript", "js", "jsx", "typescript", "ts", "tsx"] as const).forEach(
    (alias) => {
      return PrismAsyncLight.registerLanguage(alias, tsx);
    },
  );
}

_registerChatPrismLanguages();

const CUSTOM_STYLE: CSSProperties = {
  background: Theme.colors.neutral[8],
  borderBottomLeftRadius: "var(--mantine-radius-sm)",
  borderBottomRightRadius: "var(--mantine-radius-sm)",
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
  fontSize: "0.8125rem",
  lineHeight: 1.5,
  margin: 0,
  padding: "10px 12px",
};

const CODE_TAG_PROPS: HTMLProps<HTMLElement> = {
  style: {
    background: "transparent",
    display: "block",
    fontFamily: "inherit",
    lineHeight: "inherit",
    margin: 0,
    padding: 0,
    whiteSpace: "pre",
  },
};

type Props = SyntaxHighlighterProps;

/**
 * Renders fenced code blocks in assistant markdown with the VS Code dark+
 * palette. Rendered by `ChatSyntaxHighlighterRouter` for non-SQL code fences.
 */
export function ChatSyntaxHighlighter({
  components: { Pre, Code },
  language,
  code,
}: Props): ReactElement {
  return (
    <PrismAsyncLight
      PreTag={Pre}
      CodeTag={Code}
      style={vscDarkPlus}
      customStyle={CUSTOM_STYLE}
      codeTagProps={CODE_TAG_PROPS}
      wrapLongLines={false}
      language={language}
    >
      {code}
    </PrismAsyncLight>
  );
}
