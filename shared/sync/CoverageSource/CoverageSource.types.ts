import type ts from "typescript";

/** A discovered operation. Source positions are diagnostic, not identity. */
export type CallSite = {
  file: string;
  symbol: string;
  method: string;
  target: string;
  kind:
    | "query"
    | "mutation"
    | "procedure"
    | "live"
    | "local"
    | "import"
    | "route"
    | "registered";
  owner: string;
  transport?:
    | "supabase"
    | "api"
    | "fetch"
    | "stream"
    | "storage"
    | "dexie"
    | "local"
    | "tauri"
    | "sqlite"
    | "client"
    | "server"
    | "module";
  line?: number;
  column?: number;
  command?: string;
  nativeOnly?: boolean;
  accessHelper?: boolean;
  result?: string;
  requires?: "editor";
};

/** Source-only compiler state shared by the inventory visitors. */
export type CoverageContext = {
  root: string;
  source: ts.SourceFile;
  sources: Map<string, ts.SourceFile>;
  checker: ts.TypeChecker;
  routes: CallSite[];
  calls: CallSite[];
  fallbacks: Map<ts.CallExpression, CallSite[]>;
};

/** The invoked member and its binding for the transport visitors. */
export type CallAccess = {
  method: string;
  receiver?: ts.Expression;
  unresolved?: boolean;
};
