// Адрес WebSocket выводим из адреса страницы: тот же хост, wss при https.
// Работает и в dev (через прокси Vite), и в prod (фронт отдаётся Spring-ом), и через туннель.
export function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws/websocket`;
}

// crypto.randomUUID доступен только в secure-контексте (https/localhost).
// На чистом http по внешнему IP его нет — даём запасной генератор id.
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// Копирование с запасным путём для не-secure-контекста.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* переходим к запасному пути */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}