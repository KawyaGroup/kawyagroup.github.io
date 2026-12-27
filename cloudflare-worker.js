// Cloudflare only (GitHub Pages ignores this file).
// iPhones ask for a video in pieces ("Range" requests). Cloudflare's plain file hosting answers with the whole file,
// and Safari then refuses to play it. This hands out the asked-for piece. Every other file is served directly, without this code.
export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    const range = request.headers.get('Range');
    const clean = new Headers(request.headers); clean.delete('Range');
    if (range) { clean.delete('If-None-Match'); clean.delete('If-Modified-Since'); }
    const res = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: clean }));
    const headers = new Headers(res.headers);
    if (res.status !== 200) return new Response(res.body, { status: res.status, headers });
    headers.set('Accept-Ranges', 'bytes');
    const same = !request.headers.get('If-Range') || request.headers.get('If-Range') === res.headers.get('ETag');   // the video changed in the meantime: send all of it
    const m = range && same && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (request.method !== 'GET' || !m || (!m[1] && !m[2])) return new Response(res.body, { status: 200, headers });
    const data = await res.arrayBuffer(), size = data.byteLength;
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (m[1] && m[2] && Number(m[2]) < Number(m[1])) return new Response(data, { status: 200, headers });
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' } });
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(data.slice(start, end + 1), { status: 206, headers });
  },
};
