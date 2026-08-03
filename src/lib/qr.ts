export function extractChallengeId(raw: string): string | null {
  const text = (raw || '').trim();
  if (!text) return null;

  const directMatch = text.match(/^([a-f0-9]{8,})$/i);
  if (directMatch?.[1]) return directMatch[1];

  const queryMatch = text.match(/[?&]qr=([a-f0-9]{8,})/i);
  if (queryMatch?.[1]) return queryMatch[1];

  const pathMatch = text.match(/\/auth\/qr\/([a-f0-9]{8,})/i) || text.match(/\/login\?qr=([a-f0-9]{8,})/i);
  if (pathMatch?.[1]) return pathMatch[1];

  return null;
}
