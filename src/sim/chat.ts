export const CHAT_MAX_LEN = 160;
export const CHAT_NAME_MAX = 16;
export const CHAT_RATE_WINDOW_MS = 4000;
export const CHAT_RATE_MAX = 5;

const CONTROL = /[\u0000-\u001F\u007F]/g;

export function sanitizeName(raw: string): string {
  const cleaned = raw.replace(CONTROL, '').replace(/[<>&"'`]/g, '').trim().slice(0, CHAT_NAME_MAX);
  return cleaned || 'Rider';
}

export function sanitizeChat(raw: string): string {
  return raw.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_LEN);
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export class RateLimiter {
  private hits = new Map<string, number[]>();

  allow(id: string, now = Date.now()): boolean {
    const windowStart = now - CHAT_RATE_WINDOW_MS;
    const prev = (this.hits.get(id) ?? []).filter((t) => t >= windowStart);
    if (prev.length >= CHAT_RATE_MAX) {
      this.hits.set(id, prev);
      return false;
    }
    prev.push(now);
    this.hits.set(id, prev);
    return true;
  }

  clear(id: string): void {
    this.hits.delete(id);
  }
}
