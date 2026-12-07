import { template } from "@avandar/utils";

/** Inputs accepted by template. */
export type TemplateParams = Readonly<Record<string, string>>;

type ParseTemplateOptions = Readonly<{
  template: string;
  params: TemplateParams;
}>;

/** Parses template. */
export function parseTemplate(options: ParseTemplateOptions): string {
  return template(options.template).parse(
    _normalizeTemplateParams(options.params),
  );
}

/**
 * Maps param keys to `template()` keys (`$KEY$` in the string uses `KEY`).
 * Accepts either `NAME` or `$NAME$` style keys (legacy).
 */
function _normalizeTemplateParams(
  params: TemplateParams,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      const normalizedKey =
        key.startsWith("$") && key.endsWith("$") ? key.slice(1, -1) : key;
      return [normalizedKey, value];
    }),
  );
}
