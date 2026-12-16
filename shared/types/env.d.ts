/* oxlint-disable typescript/no-explicit-any --
   Mirrors Vite's `ImportMetaEnv` index signature */
declare global {
  interface ImportMetaEnv {
    BASE_URL: string;
    MODE: string;
    DEV: boolean;
    PROD: boolean;
    SSR: boolean;
    [key: string]: any;
  }

  interface ImportMeta {
    readonly env?: ImportMetaEnv;
  }
}

export {};
