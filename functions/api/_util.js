// Shared helpers for USCCG Bank Cloudflare Pages Functions

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch (_) {
    return null;
  }
}

export function cleanId(val, maxLen = 80) {
  const s = String(val || '').trim();
  if (!s || s.length > maxLen) return null;
  if (!/^[A-Za-z0-9_\-:]+$/.test(s)) return null;
  return s;
}

export function cleanHash(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(s)) return null;
  return s;
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text || '')));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function requireDb(env) {
  if (!env || !env.DB) return null;
  return env.DB;
}
