interface Window {
  addCleanup(callback: () => void): void;
  /** Absolute URL of the site's static/ directory (Quartz 5.1+; undefined on older versions). */
  quartzStaticUrl?: string;
  /** Set by Quartz's offline builds (`quartz build --offline`, 5.6+): the site is opened from disk. */
  quartzOffline?: boolean;
  /** Pele's classic build (pele/global), loaded in offline builds. */
  pele?: { mount: typeof import("pele/core").mount };
  /** Mermaid's classic build, loaded in offline builds. */
  mermaid?: unknown;
}
