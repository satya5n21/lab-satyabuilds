export interface Greeting { from: string; message: string }

/** A hello link carries its message after the #, a part of the address that browsers never send to the server. */
export function readGreeting(): Greeting | null {
  const p = new URLSearchParams(location.hash.slice(1));
  const from = (p.get('from') ?? '').trim().slice(0, 30), message = (p.get('msg') ?? '').trim().slice(0, 140);
  return from && message ? { from, message } : null;
}

export function greetingLink({ from, message }: Greeting) {
  return `${location.origin}${location.pathname}#${new URLSearchParams({ from, msg: message })}`;
}

/** Opens the phone's share menu, or copies. Returns what happened. */
export async function share(data: ShareData): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share && (!data.files || navigator.canShare?.(data))) {
    try { await navigator.share(data); return 'shared'; } catch (e) { if ((e as DOMException).name === 'AbortError') return 'cancelled'; }
  }
  if (!data.url) return 'failed';
  try { await navigator.clipboard.writeText(data.url); return 'copied'; } catch { return 'failed'; }
}
