/**
 * Browser-only export helpers for the dashboard. Everything here is safe to
 * import during SSR: the download helpers no-op when there is no document.
 */

const DEFAULT_BLOB_TYPE = "text/plain;charset=utf-8";

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value) ?? "";
  return String(value);
}

function escapeCell(raw: string): string {
  const needsQuotes = /[",\r\n]/.test(raw) || raw !== raw.trim();
  if (!needsQuotes) return raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

function collectColumns(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      seen.add(key);
    }
  }
  return [...seen];
}

/** Serialise rows to RFC-4180-ish CSV (quoted cells, CRLF row endings). */
export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const keys = columns ?? collectColumns(rows);
  if (keys.length === 0) return "";

  const lines = [keys.map((key) => escapeCell(key)).join(",")];
  for (const row of rows) {
    lines.push(keys.map((key) => escapeCell(stringifyCell(row[key]))).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

function triggerDownload(href: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/** Trigger a browser download for a string or Blob. No-op without a document. */
export function downloadBlob(
  content: string | Blob,
  filename: string,
  type: string = DEFAULT_BLOB_TYPE,
): void {
  if (typeof document === "undefined") return;

  const blob =
    typeof Blob !== "undefined" && content instanceof Blob
      ? content
      : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  try {
    triggerDownload(url, filename);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function downloadCsv(
  rows: Record<string, unknown>[],
  filename: string,
  columns?: string[],
): void {
  downloadBlob(toCsv(rows, columns), filename, "text/csv;charset=utf-8");
}

export function downloadJson(data: unknown, filename: string): void {
  downloadBlob(
    JSON.stringify(data, null, 2) ?? "",
    filename,
    "application/json;charset=utf-8",
  );
}

/** Copy the current page URL to the clipboard and return it. */
export async function copyShareLink(): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("Share links are only available in the browser.");
  }
  const href = window.location.href;
  const clipboard =
    typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (!clipboard?.writeText) {
    throw new Error("Clipboard access is not available in this browser.");
  }
  await clipboard.writeText(href);
  return href;
}

/** Download a canvas as a PNG via its data URL. No-op without a document. */
export function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename: string,
): void {
  if (typeof document === "undefined") return;
  triggerDownload(canvas.toDataURL("image/png"), filename);
}

/** Every chart canvas currently mounted in the document. */
export function findChartCanvases(): HTMLCanvasElement[] {
  if (typeof document === "undefined") return [];
  return Array.from(document.querySelectorAll("canvas"));
}
