/**
 * Sanitasi HTML/XSS untuk input & output teks laporan harian.
 * Menghapus blok <script>/<style>, seluruh tag HTML, event handler inline,
 * serta skema URI berbahaya (javascript:/vbscript:/data:text/html).
 */
export function sanitizePlainText(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(javascript|vbscript)\s*:/gi, '')
    .replace(/data\s*:\s*text\/html/gi, '')
    .replace(/[<>]/g, '')
    .trim();
}

export function sanitizeOptionalPlainText(
  value?: string | null,
): string | null {
  if (value === undefined || value === null) return null;
  const sanitized = sanitizePlainText(value);
  return sanitized.length > 0 ? sanitized : null;
}

export const sanitizeTextTransform = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? sanitizePlainText(value) : value;
