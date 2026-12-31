interface ImportMetaEnv {
  /** Areas answered by the mock API in development: comma-separated `guest`, `customer`, `admin`. */
  readonly VITE_MOCK_AREAS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
