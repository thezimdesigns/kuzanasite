/** Public URL for a stored object, served through the app at /files/... */
export function fileUrl(key: string | null | undefined, downloadName?: string | null) {
  if (!key) return null;
  // Private files are only for signed-in staff (visitors with a private link get them through /s/<token>/file).
  const url = key.startsWith("private/") ? `/admin/files/${key}` : `/files/${key}`;
  return downloadName ? `${url}?name=${encodeURIComponent(downloadName)}` : url;
}

export function formatBytes(bytes: number | null | undefined) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
