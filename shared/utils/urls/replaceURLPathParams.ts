type _URLParamNameExtractor<
  RoutePath extends `/${string}`,
  ParamNames extends readonly string[] = [],
> = RoutePath extends "/"
  ? ParamNames
  : RoutePath extends `/${infer Head}/${infer Rest}`
    ? Head extends `$${infer ParamName}`
      ? [...ParamNames, ParamName, ..._URLParamNameExtractor<`/${Rest}`>]
      : [...ParamNames, ..._URLParamNameExtractor<`/${Rest}`>]
    : RoutePath extends `/$${infer ParamName}`
      ? [...ParamNames, ParamName]
      : ParamNames;

type ValidPathParamValue = string | number;

/** Inputs accepted by path. */
export type PathParams<RoutePath extends `/${string}`> = {
  [K in _URLParamNameExtractor<RoutePath, []>[number]]: ValidPathParamValue;
};

/** Replaces URL path params. */
export function replaceURLPathParams<RoutePath extends `/${string}`>(options: {
  path: RoutePath;
  pathParams?: PathParams<RoutePath>;
}): string {
  const { path, pathParams } = options;
  if (pathParams === undefined) {
    return path;
  }

  return path.replace(/\$([a-zA-Z0-9_]+)/g, (_, paramName: string) => {
    const paramValue = (pathParams as Record<string, string | number>)[
      paramName
    ];
    if (paramValue) {
      return String(paramValue);
    }
    const errMsg = `Could not build a URL for ${path}. No parameter was passed in for '${paramName}'`;
    throw new Error(errMsg);
  });
}
