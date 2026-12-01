export const VERSION = "0.1.0";

export interface LocaleFile {
  locale: string;
  path: string;
  values: Record<string, string>;
}

export interface KeyUsage {
  key: string;
  file: string;
  line: number;
  language: string;
}

export interface ScanResult {
  usages: KeyUsage[];
}
