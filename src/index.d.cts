export type Display = 'fullscreen' | 'standalone' | 'minimal-ui' | 'browser';
export type Size = { width: number; height: number } | 'any';

export interface Issue {
  /** Where in the manifest, e.g. "icons[1].sizes"; null for the whole file. */
  path: string | null;
  /** Line number, for JSON syntax errors. */
  line: number | null;
  message: string;
}

export interface InstallCheck {
  id: 'name' | 'icon-192' | 'icon-512' | 'start_url' | 'display' | 'related' | 'https';
  ok: boolean;
  message: string;
}

export interface ManifestImage {
  src: string;
  sizes?: Size[];
  type?: string;
  purpose: ('any' | 'maskable' | 'monochrome')[];
  [key: string]: unknown;
}

/** A manifest as browsers read it: URLs resolved, defaults applied, invalid values dropped. */
export interface ParsedManifest {
  name?: string;
  short_name?: string;
  description?: string;
  start_url: string;
  scope: string;
  id: string;
  display: Display;
  display_override?: string[];
  orientation?: string;
  dir?: 'ltr' | 'rtl' | 'auto';
  lang?: string;
  theme_color?: string;
  background_color?: string;
  icons: ManifestImage[];
  screenshots?: ManifestImage[];
  shortcuts?: { name: string; url: string; icons?: ManifestImage[]; [key: string]: unknown }[];
  categories?: string[];
  prefer_related_applications: boolean;
  [key: string]: unknown;
}

export interface ValidationResult {
  valid: boolean;
  installable: boolean;
  errors: Issue[];
  warnings: Issue[];
  /** Chrome's install checklist. */
  install: InstallCheck[];
  data: ParsedManifest | null;
}

export interface UrlOptions {
  /** The manifest's URL, used to resolve relative URLs and check origins. */
  manifestUrl?: string;
  /** The page that links to the manifest. */
  documentUrl?: string;
}

export interface GenerateOptions {
  name: string;
  short_name?: string;
  description?: string;
  start_url?: string;
  id?: string;
  scope?: string;
  display?: Display;
  theme_color?: string;
  background_color?: string;
  lang?: string;
  icons?: object[];
  /** Where the default icons are served from (default "/icons"). */
  iconsDir?: string;
  [key: string]: unknown;
}

export interface CheckResult extends ValidationResult {
  site: string;
  page: string | null;
  manifestUrl: string | null;
  /** True when the page links to the manifest with <link rel="manifest">. */
  linked: boolean;
  found: boolean;
  status: number | null;
  contentType: string | null;
  icons: {
    index: number;
    src: string;
    status: number | null;
    ok: boolean;
    purpose: string[];
    declared: Size[] | null;
    actual: { type: string; width: number | 'any'; height: number | 'any' } | null;
  }[];
}

export const DISPLAY: Display[];
export const DISPLAY_OVERRIDE: string[];
export const ORIENTATION: string[];

export function isColor(value: unknown): boolean;
export function parseSizes(sizes: string): Size[] | null;
export function parse(input: string | object, options?: UrlOptions): ParsedManifest;
export function validate(input: string | object, options?: UrlOptions): ValidationResult;
export function generate(options: GenerateOptions): string;
export function htmlTags(manifest: string | object, options?: { href?: string; appleTouchIcon?: string }): string;

export function pageUrl(input: string): string;
export function findManifestLink(html: string, baseUrl: string): string | null;
export function imageSize(bytes: Uint8Array | ArrayBuffer): { type: string; width: number | 'any'; height: number | 'any' } | null;
export function check(site: string, options?: { timeout?: number; fetch?: typeof fetch; icons?: boolean }): Promise<CheckResult>;
