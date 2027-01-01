import { z } from "zod";
import {
  DATA_PAGE_STYLE_THEMES,
  DATA_PAGE_STYLE_TYPOGRAPHIES,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.constants";
import { readNonBlankBlockText } from "../convertBlocks/convertTextBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "../ConversionChange.types";

const WidthSchema = z.object({ unit: z.enum(["%", "px"]), value: z.number() });
const ThemeSchema = z.enum(DATA_PAGE_STYLE_THEMES).catch("default");
const TypographySchema = z.enum(DATA_PAGE_STYLE_TYPOGRAPHIES).catch("system");
const PaddingSchema = z.enum(["none", "xs", "sm", "md", "lg", "xl"]);

function _convertWidth(options: {
  rawWidth: unknown;
  changes: ConversionChange[];
}): DataPageDocument.Style["width"] {
  const { rawWidth, changes } = options;
  const { unit, value: rawValue } = WidthSchema.safeParse(rawWidth).data ?? {
    unit: "%",
    value: 100,
  };
  const value = Math.round(rawValue);
  // The cutoffs are halfway between 680, 880, and 1320 pixels.
  const width =
    unit === "%" || value > 1100 ? "full" : value > 780 ? "standard" : "narrow";
  const isExact = unit === "%" ? value === 100 : value === 680 || value === 880;
  if (!isExact) {
    changes.push({
      kind: "width_changed",
      detail: `The page width changed from ${value}${unit} to ${width}.`,
    });
  }
  return width;
}

function _readVisibleHeaderText(options: {
  value: unknown;
  isHidden: unknown;
  label: "subtitle" | "author" | "date";
  changes: ConversionChange[];
}): string | undefined {
  const { value, isHidden, label, changes } = options;
  const text = readNonBlankBlockText(value);
  if (text !== undefined && isHidden === true) {
    changes.push({
      kind: "header_text_hidden",
      detail: `The hidden ${label} was left out of the page header.`,
    });
    return undefined;
  }
  return text;
}

function _convertStyle({
  rootProps,
  changes,
}: Readonly<{
  rootProps: Readonly<Record<string, unknown>>;
  changes: ConversionChange[];
}>): DataPageDocument.Style {
  const width = _convertWidth({
    rawWidth: rootProps.containerMaxWidth,
    changes,
  });
  const horizontal =
    PaddingSchema.safeParse(rootProps.horizontalPadding).data ?? "md";
  const vertical =
    PaddingSchema.safeParse(rootProps.verticalPadding).data ?? "lg";
  if (horizontal !== "md" || vertical !== "lg") {
    changes.push({
      kind: "spacing_changed",
      detail: `The page used ${horizontal} horizontal and ${vertical} vertical padding. It will use the standard page spacing.`,
    });
  }

  return {
    width,
    theme: ThemeSchema.parse(rootProps.theme),
    typography: TypographySchema.parse(rootProps.typography),
  };
}

/**
 * Converts saved root props to a page header and style for
 * `makeConversionResultFromAvaPageConfig`.
 * Returns any header text or layout changes for the dry run.
 */
export function convertHeaderAndStyle(
  options: Readonly<{
    rootProps: Readonly<Record<string, unknown>>;
    name: string;
  }>,
): {
  header: DataPageDocument.Header;
  style: DataPageDocument.Style;
  changes: ConversionChange[];
} {
  const { rootProps, name } = options;
  const changes: ConversionChange[] = [];
  const subtitle = _readVisibleHeaderText({
    value: rootProps.subtitle,
    isHidden: rootProps.isSubtitleHidden,
    label: "subtitle",
    changes,
  });
  const author = _readVisibleHeaderText({
    value: rootProps.author,
    isHidden: rootProps.isAuthorHidden,
    label: "author",
    changes,
  });
  const date = _readVisibleHeaderText({
    value: rootProps.publishedAt,
    isHidden: rootProps.isPublishedAtHidden,
    label: "date",
    changes,
  });

  const style = _convertStyle({ rootProps, changes });

  return {
    header: {
      title: readNonBlankBlockText(rootProps.title) ?? name,
      ...(rootProps.isTitleHidden === true ? { hideTitle: true } : {}),
      ...(subtitle === undefined ? {} : { subtitle }),
      ...(author === undefined ? {} : { author }),
      ...(date === undefined ? {} : { date }),
    },
    style,
    changes,
  };
}
