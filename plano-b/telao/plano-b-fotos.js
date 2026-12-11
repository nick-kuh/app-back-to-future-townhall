/* Plano B · fotos de perfil sem servidor.
 * O pacote criptografado do servidor (server/seed/fotos.enc, que vai no repositório) é aberto aqui no navegador com a
 * mesma chave do Render (FOTOS_KEY): scrypt + AES-256-GCM, como o server/fotos.js faz. Nada sai deste computador.
 * Cada foto é ligada a uma pessoa pelo nome do arquivo, com o mesmo critério do servidor. */
(function () {
  'use strict';
  // scrypt (N=16384, r=8, p=1, como o crypto.scryptSync do Node) usando o PBKDF2-SHA256 do navegador
  function salsa(B, x) {
    x.set(B); const R = (a, b) => (a << b) | (a >>> (32 - b));
    for (let i = 0; i < 8; i += 2) {
      x[4] ^= R(x[0] + x[12], 7); x[8] ^= R(x[4] + x[0], 9); x[12] ^= R(x[8] + x[4], 13); x[0] ^= R(x[12] + x[8], 18);
      x[9] ^= R(x[5] + x[1], 7); x[13] ^= R(x[9] + x[5], 9); x[1] ^= R(x[13] + x[9], 13); x[5] ^= R(x[1] + x[13], 18);
      x[14] ^= R(x[10] + x[6], 7); x[2] ^= R(x[14] + x[10], 9); x[6] ^= R(x[2] + x[14], 13); x[10] ^= R(x[6] + x[2], 18);
      x[3] ^= R(x[15] + x[11], 7); x[7] ^= R(x[3] + x[15], 9); x[11] ^= R(x[7] + x[3], 13); x[15] ^= R(x[11] + x[7], 18);
      x[1] ^= R(x[0] + x[3], 7); x[2] ^= R(x[1] + x[0], 9); x[3] ^= R(x[2] + x[1], 13); x[0] ^= R(x[3] + x[2], 18);
      x[6] ^= R(x[5] + x[4], 7); x[7] ^= R(x[6] + x[5], 9); x[4] ^= R(x[7] + x[6], 13); x[5] ^= R(x[4] + x[7], 18);
      x[11] ^= R(x[10] + x[9], 7); x[8] ^= R(x[11] + x[10], 9); x[9] ^= R(x[8] + x[11], 13); x[10] ^= R(x[9] + x[8], 18);
      x[12] ^= R(x[15] + x[14], 7); x[13] ^= R(x[12] + x[15], 9); x[14] ^= R(x[13] + x[12], 13); x[15] ^= R(x[14] + x[13], 18);
    }
    for (let i = 0; i < 16; i++) B[i] = (B[i] + x[i]) | 0;
  }
  function blockMix(B, Y, r, X, tmp) {
    X.set(B.subarray((2 * r - 1) * 16, 2 * r * 16));
    for (let i = 0; i < 2 * r; i++) {
      for (let k = 0; k < 16; k++) X[k] ^= B[i * 16 + k];
      salsa(X, tmp);
      Y.set(X, (i % 2 ? r + (i >> 1) : i >> 1) * 16);
    }
  }
  async function scrypt(pass, salt, N, r, p, dkLen) {
    const pw = typeof pass === 'string' ? new TextEncoder().encode(pass) : pass;
    const key = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
    const B = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 1, hash: 'SHA-256' }, key, p * 128 * r * 8));
    const W = 32 * r, V = new Uint32Array(W * N), X = new Uint32Array(W), Y = new Uint32Array(W), T = new Uint32Array(16), T2 = new Uint32Array(16);
    const dv = new DataView(B.buffer);
    for (let q = 0; q < p; q++) {
      const off = q * 128 * r;
      for (let k = 0; k < W; k++) X[k] = dv.getUint32(off + k * 4, true);
      for (let i = 0; i < N; i++) { V.set(X, i * W); blockMix(X, Y, r, T, T2); X.set(Y); if (!(i & 2047)) await null; }
      for (let i = 0; i < N; i++) {
        const o = (X[(2 * r - 1) * 16] & (N - 1)) * W;
        for (let k = 0; k < W; k++) X[k] ^= V[o + k];
        blockMix(X, Y, r, T, T2); X.set(Y);
        if (!(i & 2047)) await null;
      }
      for (let k = 0; k < W; k++) dv.setUint32(off + k * 4, X[k], true);
    }
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: B, iterations: 1, hash: 'SHA-256' }, key, dkLen * 8));
  }
  // de quem é a foto: o mesmo critério do server/fotos.js
  const norm = s => String(s || '').replace(/#U([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\.(jpe?g|png|webp)$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function tokenScore(t, n) {
    if (t === n) return 10 + n.length;
    if (n.length === 1) return t[0] === n ? 1 : 0;
    if (t.length >= 3 && n.startsWith(t)) return 5 + t.length;
    const lim = Math.min(t.length, n.length) >= 7 ? 2 : Math.min(t.length, n.length) >= 5 ? 1 : 0;
    return lim && distance(t, n) <= lim ? 3 + Math.min(t.length, n.length) - distance(t, n) : 0;
  }
  function score(label, name) {
    const tk = norm(label).split(' ').filter(t => t && !/^\d+$/.test(t)), ns = norm(name).split(' ').filter(Boolean), used = new Set();
    if (!tk.length || !ns.length) return 0;
    let total = 0;
    for (const t of tk) {
      let best = 0, at = -1;
      ns.forEach((n, i) => { if (used.has(i)) return; const s = tokenScore(t, n); if (s > best) { best = s; at = i; } });
      if (!best) return 0;
      used.add(at); total += best;
    }
    return total + (tk.length === ns.length ? 2 : 0);
  }
  function matchPerson(label, people) {
    let best = 0, who = null, tie = false;
    for (const p of people) { const s = score(label, p.name); if (s > best) { best = s; who = p; tie = false; } else if (s && s === best) tie = true; }
    return best && !tie ? who : null;
  }
  const sniff = b => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e ? 'image/png' : b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 ? 'image/webp' : null);
  const unb64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  // abre o pacote e devolve Map(id da pessoa → blob: URL)
  async function abrir(secret, people, packB64) {
    if (!packB64) throw new Error('o pacote de fotos não veio junto (dados/fotos.js)');
    if (!window.crypto || !crypto.subtle) throw new Error('este navegador não abre o pacote (use o Chrome ou o Edge)');
    const buf = unb64(packB64), magic = 'BTTFFOTOS1';
    for (let i = 0; i < magic.length; i++) if (buf[i] !== magic.charCodeAt(i)) throw new Error('o pacote de fotos não está no formato esperado');
    let o = magic.length;
    const salt = buf.slice(o, o += 16), iv = buf.slice(o, o += 12), tag = buf.slice(o, o += 16), body = buf.slice(o);
    const k = await scrypt(String(secret), salt, 16384, 8, 1, 32);
    const key = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']);
    const ct = new Uint8Array(body.length + 16); ct.set(body); ct.set(tag, body.length);
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, ct); } catch { throw new Error('essa chave não abre o pacote de fotos'); }
    const files = JSON.parse(new TextDecoder().decode(plain)), out = new Map(), sem = [];
    for (const f of files) {
      const p = matchPerson(f.name, people || []), bytes = unb64(String(f.data)), mime = sniff(bytes);
      if (!p || !mime) { sem.push(f.name); continue; }
      out.set(p.id, URL.createObjectURL(new Blob([bytes], { type: mime })));
    }
    out.semDono = sem; out.arquivos = files.length;
    return out;
  }
  window.PlanoBFotos = { abrir, matchPerson, scrypt, norm };
})();
