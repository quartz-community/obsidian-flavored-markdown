interface Window {
  /** Pele's classic build (pele/global), loaded in offline builds. */
  pele?: { mount: typeof import("pele/core").mount };
  /** Mermaid's classic build, loaded in offline builds. */
  mermaid?: unknown;
}
