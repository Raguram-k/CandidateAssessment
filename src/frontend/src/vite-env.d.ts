/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "false" to call the real API instead of the in-browser sample data. */
  readonly VITE_USE_MOCKS?: string;
}
