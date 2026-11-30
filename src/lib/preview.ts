import type { GenerationResult } from '../types'

function injectIntoHead(html: string, content: string): string {
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (tag) => `${tag}\n${content}`)
  return `${content}\n${html}`
}

function bridgeScript(appId: string): string {
  return `<script>
(() => {
  const appId = ${JSON.stringify(appId)};
  const pending = new Map();
  const send = (type, payload = {}) => window.parent.postMessage({ source: 'dayflow-app', type, appId, ...payload }, '*');
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.source !== 'dayflow-host' || data.appId !== appId) return;
    const request = pending.get(data.requestId);
    if (!request) return;
    pending.delete(data.requestId);
    clearTimeout(request.timeout);
    if (data.success) request.resolve(data.value);
    else request.reject(new Error(data.error || 'Storage request failed'));
  });
  const request = (type, key, value) => new Promise((resolve, reject) => {
    const requestId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const timeout = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error('Storage request timed out'));
    }, 5000);
    pending.set(requestId, { resolve, reject, timeout });
    send(type, { key, value, requestId });
  });
  window.appStorage = {
    load: async (key, fallback) => {
      try {
        const value = await request('storage-load', key);
        return value === undefined || value === null ? fallback : value;
      } catch {
        return fallback;
      }
    },
    save: (key, value) => request('storage-save', key, value),
  };
  window.addEventListener('error', (event) => send('app-error', { message: event.message || 'Unknown runtime error' }));
  window.addEventListener('unhandledrejection', (event) => send('app-error', { message: String(event.reason || 'Unhandled promise rejection') }));
})();
</script>`
}

export function preparePreviewHtml(html: string, appId: string): string {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https:; img-src data: https:; font-src data: https:; connect-src 'none';">`
  return injectIntoHead(html, `${csp}\n${bridgeScript(appId)}`)
}

export function prepareExportHtml(html: string, appId: string): string {
  const storage = `<script>
(() => {
  const prefix = 'dayflow-export:${appId}:';
  const memory = new Map();
  window.appStorage = {
    load: async (key, fallback) => {
      try {
        const value = window.localStorage.getItem(prefix + key);
        if (value !== null) return JSON.parse(value);
      } catch {}
      return memory.has(key) ? memory.get(key) : fallback;
    },
    save: async (key, value) => {
      memory.set(key, value);
      try {
        window.localStorage.setItem(prefix + key, JSON.stringify(value));
      } catch {}
      return value;
    },
  };
})();
</script>`
  return injectIntoHead(html, storage)
}

export function validateGeneratedHtml(result: GenerationResult): GenerationResult {
  if (!result.html.includes('<html') || !result.html.includes('</html>') || !result.html.includes('<script')) {
    throw new Error('生成结果缺少完整的 HTML 或交互脚本')
  }
  return result
}

export function downloadHtml(html: string, filename: string) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
