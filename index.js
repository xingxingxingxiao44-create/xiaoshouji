// 全局字体 · SillyTavern / TauriTavern 前端扩展
// 批量导入字体（ttf/otf/woff/woff2/ttc/链接），一键全局应用；字号/行高可拖动或输入。
// 字体文件存 IndexedDB，扩展设置里只存元数据。
const MODULE = 'global_font';
const VERSION = '1.0.2';
const CHANGELOG = [
    '预览文字换成通用示例，不再出现角色名',
    '每个字体右边都有「应用」按钮，想用哪个点哪个，一键切换',
    '全新扩展「全局字体」上线',
    '一次可导入多个字体：ttf / otf / woff / woff2 / ttc，支持拖拽',
    '支持从链接导入：字体文件直链、Google Fonts 链接、CSS @import',
    '「应用字体」后酒馆全局生效，重启自动应用；「恢复默认」一键还原',
    '字号 / 行高：滑块拖动或直接输入数字，可选仅聊天或全局界面',
];
const PREVIEW = '永和九年，岁在癸丑。AaBbCc 0123';
const FALLBACK = `system-ui, -apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`;
const STYLE_ID = 'gf-global-style';
const DB_NAME = 'st_global_font';
const STORE = 'fonts';

/* ---------------- 基础 ---------------- */
function ctx() { return SillyTavern.getContext(); }
function S() {
    const all = ctx().extensionSettings;
    if (!all[MODULE] || typeof all[MODULE] !== 'object') all[MODULE] = {};
    const s = all[MODULE];
    if (!Array.isArray(s.fonts)) s.fonts = [];
    if (s.selected === undefined) s.selected = null;
    if (s.applied === undefined) s.applied = null;
    if (!s.size || typeof s.size !== 'object') s.size = { enabled: false, px: 15, scope: 'chat' };
    if (!s.lh || typeof s.lh !== 'object') s.lh = { enabled: false, val: 1.5 };
    return s;
}
function save() { try { ctx().saveSettingsDebounced(); } catch (e) { /* ignore */ } }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function toast(msg, kind = 'info') {
    try { if (window.toastr) { window.toastr[kind](msg, '全局字体'); return; } } catch (e) { /* ignore */ }
    showMiniToast(msg);
}
function showMiniToast(msg) {
    let t = document.getElementById('gf-mini-toast');
    if (!t) { t = el('<div id="gf-mini-toast"></div>'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
}
function fmtSize(n) {
    if (!n) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
}
function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function famOf(f) { return f.kind === 'css' ? f.cssFamily : 'GF_' + f.id; }
function quoteFam(n) { return '"' + String(n).replace(/["\\]/g, '') + '"'; }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const ICON = {
    font: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l6-16h1l6 16"/><path d="M6.5 14h9"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
};

/* ---------------- IndexedDB ---------------- */
let dbP = null;
function db() {
    if (dbP) return dbP;
    dbP = new Promise((res, rej) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => { dbP = null; rej(r.error); };
    });
    return dbP;
}
async function idb(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
        const tx = d.transaction(STORE, mode);
        const st = tx.objectStore(STORE);
        let out;
        const r = fn(st);
        if (r) r.onsuccess = () => { out = r.result; };
        tx.oncomplete = () => res(out);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error('事务中止'));
    });
}
const dbPut = (id, blob) => idb('readwrite', st => st.put({ id, blob }));
const dbGet = id => idb('readonly', st => st.get(id)).then(r => r ? r.blob : null);
const dbDel = id => idb('readwrite', st => st.delete(id));

/* ---------------- 格式识别 ---------------- */
function sniff(buf) {
    const b = new Uint8Array(buf.slice(0, 40));
    const tag = String.fromCharCode(b[0], b[1], b[2], b[3]);
    if (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) return 'ttf';
    if (tag === 'true') return 'ttf';
    if (tag === 'OTTO') return 'otf';
    if (tag === 'wOFF') return 'woff';
    if (tag === 'wOF2') return 'woff2';
    if (tag === 'ttcf') return 'ttc';
    if (b.length >= 36 && b[34] === 0x4C && b[35] === 0x50) return 'eot'; // EOT 魔数 0x504C (LP)
    return null;
}
const MIME = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', ttc: 'font/collection' };

// 尝试读取字体内部名称（ttf/otf/ttc 首字体的 name 表）
function readName(buf, fmt) {
    try {
        const dv = new DataView(buf);
        let off = 0;
        if (fmt === 'ttc') off = dv.getUint32(12);
        else if (fmt !== 'ttf' && fmt !== 'otf') return null;
        const n = dv.getUint16(off + 4);
        for (let i = 0; i < n; i++) {
            const r = off + 12 + i * 16;
            const tag = String.fromCharCode(dv.getUint8(r), dv.getUint8(r + 1), dv.getUint8(r + 2), dv.getUint8(r + 3));
            if (tag !== 'name') continue;
            const t = dv.getUint32(r + 8);
            const count = dv.getUint16(t + 2), so = t + dv.getUint16(t + 4);
            let best = null, bestScore = -1;
            for (let j = 0; j < count; j++) {
                const e = t + 6 + j * 12;
                const pid = dv.getUint16(e), lang = dv.getUint16(e + 4), nid = dv.getUint16(e + 6);
                const len = dv.getUint16(e + 8), so2 = so + dv.getUint16(e + 10);
                if (nid !== 4 && nid !== 1) continue;
                if (pid !== 3 && pid !== 0) continue;
                let s = '';
                for (let k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(so2 + k));
                s = s.trim(); if (!s) continue;
                let score = (nid === 4 ? 2 : 1) + ([0x804, 0x404, 0xC04, 0x1004].includes(lang) ? 4 : 0);
                if (score > bestScore) { best = s; bestScore = score; }
            }
            return best;
        }
    } catch (e) { /* ignore */ }
    return null;
}

/* ---------------- 字体注册 ---------------- */
const loaded = new Map(); // id -> Promise<boolean>
const blobUrls = new Map(); // id -> blob url
async function getBlobUrl(f) {
    if (blobUrls.has(f.id)) return blobUrls.get(f.id);
    const blob = await dbGet(f.id);
    if (!blob) throw new Error('字体文件丢失，请重新导入');
    const url = URL.createObjectURL(blob);
    blobUrls.set(f.id, url);
    return url;
}
function ensureCssLink(f) {
    const id = 'gf-css-' + f.id;
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id; l.rel = 'stylesheet'; l.href = f.cssUrl;
    document.head.appendChild(l);
}
function ensureLoaded(f) {
    if (loaded.has(f.id)) return loaded.get(f.id);
    const p = (async () => {
        if (f.kind === 'css') {
            ensureCssLink(f);
            try { await document.fonts.load(`16px ${quoteFam(f.cssFamily)}`, '你好Ab'); } catch (e) { /* ignore */ }
            return true;
        }
        const blob = await dbGet(f.id);
        if (!blob) throw new Error('字体文件丢失');
        const face = new FontFace(famOf(f), await blob.arrayBuffer(), { display: 'swap' });
        await face.load();
        document.fonts.add(face);
        return true;
    })();
    p.catch(() => loaded.delete(f.id));
    loaded.set(f.id, p);
    return p;
}

/* ---------------- 全局样式 ---------------- */
const ICON_EXCLUDE = [
    '.fa', '.fas', '.far', '.fab', '.fal', '.fad', '.fa-solid', '.fa-regular', '.fa-brands', '[class*="fa-"]',
    '.material-icons', '.material-symbols-outlined', '.material-symbols-rounded', '.glyphicon', '.icon', '[class*="icon-"]',
    '.codicon', '.bi', '[class^="ri-"]', 'code', 'pre', 'kbd', 'samp', '.gf-keep',
].map(s => `:not(${s})`).join('');

async function buildCss() {
    const s = S();
    const parts = [];
    const f = s.applied ? s.fonts.find(x => x.id === s.applied) : null;
    if (f) {
        let stack;
        if (f.kind === 'css') { ensureCssLink(f); stack = `${quoteFam(f.cssFamily)}, ${FALLBACK}`; }
        else {
            const url = await getBlobUrl(f);
            const fmt = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2', ttc: 'collection' }[f.format] || 'truetype';
            parts.push(`@font-face{font-family:${quoteFam(famOf(f))};src:url("${url}") format("${fmt}");font-display:swap;}`);
            stack = `${quoteFam(famOf(f))}, ${FALLBACK}`;
        }
        parts.push(`:root{--mainFontFamily:${stack} !important;--monoFontFamily:${stack} !important;--gf-family:${stack};}`);
        parts.push(`html body, html body *${ICON_EXCLUDE}, html body *${ICON_EXCLUDE}::placeholder{font-family:${stack} !important;}`);
    }
    if (s.size.enabled) {
        const px = clamp(Number(s.size.px) || 15, 8, 48);
        if (s.size.scope === 'global') {
            parts.push(`:root{--mainFontSize:${px}px !important;} html body{font-size:${px}px !important;}`);
            parts.push(`#chat .mes_text, #chat .mes_text *, textarea, input, select, button, .menu_button, .list-group-item, .popup, .popup *{font-size:${px}px !important;}`);
        } else {
            parts.push(`#chat .mes_text, #chat .mes_text p, #chat .mes_text li, #chat .mes_text span, #chat .mes_text q, #chat .mes_text em, #chat .mes_text i, #chat .mes_text b, #chat .mes_text strong, #send_textarea{font-size:${px}px !important;}`);
        }
    }
    if (s.lh.enabled) {
        const v = clamp(Number(s.lh.val) || 1.5, 1, 3);
        parts.push(`#chat .mes_text, #chat .mes_text p, #chat .mes_text li${S().size.scope === 'global' ? ', html body' : ''}{line-height:${v} !important;}`);
    }
    return parts.join('\n');
}
async function refreshStyle() {
    const css = await buildCss();
    let st = document.getElementById(STYLE_ID);
    if (!css) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = STYLE_ID; }
    st.textContent = css;
    document.head.appendChild(st); // 保持在最后，优先级最高
}

async function applySelected() {
    const s = S();
    const f = s.fonts.find(x => x.id === s.selected);
    if (!f) { toast('请先在列表中选择一个字体', 'warning'); return false; }
    try {
        await ensureLoaded(f);
        s.applied = f.id; save();
        await refreshStyle();
        toast(`已全局应用「${f.name}」`, 'success');
        return true;
    } catch (e) {
        toast('应用失败：' + (e.message || e), 'error');
        return false;
    }
}
async function restoreDefault() {
    const s = S();
    s.applied = null; save();
    await refreshStyle();
    toast('已恢复默认字体', 'info');
}

/* ---------------- 导入 ---------------- */
async function importBuffer(buf, fileName, source) {
    const fmt = sniff(buf);
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (fmt === 'eot' || (!fmt && ext === 'eot')) throw new Error('EOT 是旧版 IE 格式，现代浏览器不支持，请换成 ttf / otf / woff2');
    if (!fmt) throw new Error('无法识别的字体文件（不是 ttf/otf/woff/woff2/ttc）');
    const id = uid();
    const fam = 'GF_' + id;
    try {
        const face = new FontFace(fam, buf, { display: 'swap' });
        await face.load();
        document.fonts.add(face);
    } catch (e) {
        throw new Error(fmt === 'ttc' ? '浏览器无法读取此 TTC 字体集' : '浏览器无法加载此字体（文件可能损坏）');
    }
    const inner = readName(buf, fmt);
    const base = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[?#].*$/, '') || '字体';
    const blob = new Blob([buf], { type: MIME[fmt] || 'application/octet-stream' });
    await dbPut(id, blob);
    const meta = {
        id, kind: 'file', name: (inner || base).slice(0, 60), file: fileName.slice(0, 120), format: fmt,
        size: buf.byteLength, added: Date.now(), source: source || 'file',
        note: fmt === 'ttc' ? 'TTC 字体集：浏览器只使用其中第一个字体' : '',
    };
    loaded.set(id, Promise.resolve(true));
    S().fonts.unshift(meta); save();
    return meta;
}

async function importFiles(files, report) {
    const list = Array.from(files || []);
    if (!list.length) return;
    const rows = list.map(f => report.add(f.name, '读取中…'));
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
        const file = list[i];
        try {
            const buf = await file.arrayBuffer();
            const m = await importBuffer(buf, file.name, 'file');
            ok++;
            report.set(rows[i], true, `${m.format.toUpperCase()} · ${fmtSize(m.size)}${m.note ? ' · ' + m.note : ''}`);
        } catch (e) {
            report.set(rows[i], false, e.message || String(e));
        }
        renderList();
    }
    if (ok) {
        const s = S();
        if (!s.selected) { s.selected = s.fonts[0].id; save(); renderList(); }
        toast(`成功导入 ${ok} / ${list.length} 个字体`, ok === list.length ? 'success' : 'warning');
    }
}

function extractUrl(text) {
    const t = String(text || '').trim();
    let m = t.match(/@import\s+url\(\s*['"]?([^'")\s]+)['"]?\s*\)/i) || t.match(/@import\s+['"]([^'"]+)['"]/i)
        || t.match(/<link[^>]+href=["']([^"']+)["']/i) || t.match(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/i) || t.match(/https?:\/\/\S+/i);
    let u = m ? (m[1] || m[0]) : t;
    u = u.replace(/&amp;/g, '&').replace(/[;'"]+$/, '');
    if (u.startsWith('//')) u = 'https:' + u;
    return u;
}
async function importFromUrl(text, report) {
    const url = extractUrl(text);
    if (!/^https?:\/\//i.test(url)) { toast('请粘贴以 http(s) 开头的字体链接', 'warning'); return; }
    const row = report.add(url.replace(/^https?:\/\//, '').slice(0, 60), '下载中…');
    try {
        const isCss = /fonts\.googleapis\.com\/css|\.css(\?|$)|fonts\.loli\.net\/css|fonts\.font\.im\/css|@import/i.test(url + text);
        if (isCss) {
            let fams = [];
            const known = /fonts\.googleapis\.com|fonts\.loli\.net|fonts\.font\.im|googlefonts\.cn/i.test(url);
            if (known) {
                const u = new URL(url);
                fams = u.searchParams.getAll('family').flatMap(v => v.split('|')).map(v => v.split(':')[0].replace(/\+/g, ' ').trim()).filter(Boolean);
            }
            if (!fams.length) try {
                const r = await fetch(url);
                if (r.ok) {
                    const css = await r.text();
                    fams = [...css.matchAll(/font-family:\s*['"]?([^;'"]+)['"]?\s*;/gi)].map(x => x[1].trim());
                }
            } catch (e) { /* 部分 CSS 跨域不可读，改用链接参数 */ }
            if (!fams.length) {
                const u = new URL(url);
                fams = u.searchParams.getAll('family').map(v => v.split(':')[0].replace(/\+/g, ' '));
            }
            fams = [...new Set(fams)];
            if (!fams.length) throw new Error('没能从 CSS 中找到 font-family');
            const metas = [];
            for (const fam of fams) {
                const id = uid();
                const meta = { id, kind: 'css', name: fam.slice(0, 60), cssFamily: fam, cssUrl: url, format: 'css', size: 0, added: Date.now(), source: 'url', note: '在线字体：需要联网' };
                S().fonts.unshift(meta); metas.push(meta);
                await ensureLoaded(meta);
            }
            save();
            report.set(row, true, `CSS 链接 · ${metas.map(m => m.name).join('、')}（需联网）`);
        } else {
            const r = await fetch(url);
            if (!r.ok) throw new Error('下载失败 HTTP ' + r.status);
            const buf = await r.arrayBuffer();
            const name = decodeURIComponent((new URL(url).pathname.split('/').pop() || 'font'));
            const m = await importBuffer(buf, name, 'url');
            report.set(row, true, `${m.format.toUpperCase()} · ${fmtSize(m.size)}`);
        }
        const s = S();
        if (!s.selected && s.fonts[0]) s.selected = s.fonts[0].id;
        save(); renderList();
    } catch (e) {
        const msg = e instanceof TypeError ? '无法下载（链接不可跨域访问或网络错误）' : (e.message || String(e));
        report.set(row, false, msg);
    }
}

async function deleteFont(id) {
    const s = S();
    const f = s.fonts.find(x => x.id === id); if (!f) return;
    if (!confirm(`删除字体「${f.name}」？`)) return;
    s.fonts = s.fonts.filter(x => x.id !== id);
    if (s.selected === id) s.selected = s.fonts[0]?.id || null;
    const wasApplied = s.applied === id;
    if (wasApplied) s.applied = null;
    save();
    try { if (f.kind !== 'css') await dbDel(id); } catch (e) { /* ignore */ }
    if (blobUrls.has(id)) { URL.revokeObjectURL(blobUrls.get(id)); blobUrls.delete(id); }
    document.getElementById('gf-css-' + id)?.remove();
    loaded.delete(id);
    if (wasApplied) await refreshStyle();
    renderList(); renderStatus();
}
function renameFont(id) {
    const f = S().fonts.find(x => x.id === id); if (!f) return;
    const n = prompt('重命名字体', f.name);
    if (n == null) return;
    const v = n.trim().slice(0, 60); if (!v) return;
    f.name = v; save(); renderList(); renderStatus();
}

/* ---------------- 界面 ---------------- */
let sheet = null;
let query = '';

function openManager() {
    if (sheet) { sheet.classList.add('open'); return; }
    sheet = el(`
<div id="gf-overlay" class="gf-root">
  <div class="gf-sheet" role="dialog" aria-label="全局字体">
    <div class="gf-grab"></div>
    <header class="gf-head">
      <div class="gf-title"><span class="gf-logo">${ICON.font}</span><div><b>全局字体</b><small>导入字体 · 一键全局应用</small></div></div>
      <button class="gf-icon-btn" data-act="close" aria-label="关闭">${ICON.close}</button>
    </header>
    <div class="gf-body">
      <section class="gf-card gf-status"></section>

      <section class="gf-card">
        <div class="gf-sec-title">导入字体</div>
        <label class="gf-drop" tabindex="0">
          <input type="file" multiple accept=".ttf,.otf,.woff,.woff2,.ttc,.eot,font/*,application/font-woff,application/x-font-ttf,application/octet-stream" hidden>
          <span class="gf-drop-ic">${ICON.upload}</span>
          <b>选择字体文件（可多选）</b>
          <small>或把文件拖到这里 · TTF / OTF / WOFF / WOFF2 / TTC</small>
        </label>
        <div class="gf-url-row">
          <span class="gf-url-ic">${ICON.link}</span>
          <input class="gf-input gf-url" type="text" placeholder="从链接导入：字体直链 / Google Fonts / @import" autocomplete="off">
          <button class="gf-btn gf-btn-soft" data-act="url">导入</button>
        </div>
        <div class="gf-report"></div>
      </section>

      <section class="gf-card">
        <div class="gf-sec-head"><div class="gf-sec-title">我的字体 <span class="gf-count"></span></div></div>
        <div class="gf-search"><span>${ICON.search}</span><input class="gf-input gf-q" type="search" placeholder="搜索字体名称"></div>
        <div class="gf-list"></div>
      </section>

      <section class="gf-card">
        <div class="gf-sec-head">
          <div class="gf-sec-title">字号与行高</div>
          <button class="gf-link-btn" data-act="reset-size">重置</button>
        </div>
        <div class="gf-row">
          <span class="gf-lbl">自定义字号</span>
          <label class="gf-switch"><input type="checkbox" class="gf-size-on"><i></i></label>
        </div>
        <div class="gf-seg" role="tablist">
          <button data-scope="chat">仅聊天</button><button data-scope="global">全局界面</button>
        </div>
        <div class="gf-slider-row">
          <span class="gf-mini">A</span>
          <input type="range" class="gf-range gf-size-range" min="10" max="32" step="0.5">
          <span class="gf-big">A</span>
          <div class="gf-num"><input type="number" class="gf-size-num" min="8" max="48" step="0.5" inputmode="decimal"><em>px</em></div>
        </div>
        <div class="gf-row gf-row-top">
          <span class="gf-lbl">自定义行高</span>
          <label class="gf-switch"><input type="checkbox" class="gf-lh-on"><i></i></label>
        </div>
        <div class="gf-slider-row">
          <span class="gf-mini">≡</span>
          <input type="range" class="gf-range gf-lh-range" min="1" max="2.6" step="0.05">
          <span class="gf-big">≣</span>
          <div class="gf-num"><input type="number" class="gf-lh-num" min="1" max="3" step="0.05" inputmode="decimal"><em>倍</em></div>
        </div>
        <div class="gf-preview-box"><p>${esc(PREVIEW)}</p><p>天地玄黄，宇宙洪荒。The quick brown fox jumps over the lazy dog.</p></div>
      </section>
      <div class="gf-foot-space"></div>
    </div>
    <footer class="gf-foot">
      <button class="gf-btn gf-btn-ghost" data-act="restore">恢复默认</button>
      <button class="gf-btn gf-btn-primary" data-act="apply">应用字体</button>
    </footer>
  </div>
</div>`);
    document.body.appendChild(sheet);
    bindManager();
    renderAll();
    requestAnimationFrame(() => sheet.classList.add('open'));
}
function closeManager() { sheet?.classList.remove('open'); }

const report = {
    add(name, msg) {
        const box = sheet.querySelector('.gf-report');
        const r = el(`<div class="gf-rep busy"><i class="gf-dot"></i><div><b></b><small></small></div></div>`);
        r.querySelector('b').textContent = name; r.querySelector('small').textContent = msg;
        box.prepend(r);
        while (box.children.length > 30) box.lastElementChild.remove();
        return r;
    },
    set(r, ok, msg) {
        r.classList.remove('busy'); r.classList.add(ok ? 'ok' : 'bad');
        r.querySelector('.gf-dot').innerHTML = ok ? ICON.ok : ICON.bad;
        r.querySelector('small').textContent = msg;
    },
};

function bindManager() {
    const q = s => sheet.querySelector(s);
    sheet.addEventListener('click', e => {
        if (e.target === sheet) { closeManager(); return; }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (act === 'close') closeManager();
        else if (act === 'apply') applySelected().then(renderAll);
        else if (act === 'useone') { S().selected = b.dataset.id; save(); applySelected().then(renderAll); }
        else if (act === 'restore') restoreDefault().then(renderAll);
        else if (act === 'url') { const v = q('.gf-url').value; if (v.trim()) { importFromUrl(v, report).then(() => { q('.gf-url').value = ''; renderAll(); }); } }
        else if (act === 'reset-size') { const s = S(); s.size = { enabled: false, px: 15, scope: s.size.scope || 'chat' }; s.lh = { enabled: false, val: 1.5 }; save(); refreshStyle(); renderSize(); toast('字号与行高已重置'); }
        else if (act === 'rename') renameFont(b.dataset.id);
        else if (act === 'del') deleteFont(b.dataset.id);
    });
    q('.gf-url').addEventListener('keydown', e => { if (e.key === 'Enter') q('[data-act="url"]').click(); });
    const fileIn = q('.gf-drop input');
    fileIn.addEventListener('change', () => { importFiles(fileIn.files, report).then(() => { fileIn.value = ''; renderAll(); }); });
    const drop = q('.gf-drop');
    drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('hover'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('hover'); }));
    drop.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files, report).then(renderAll); });
    q('.gf-q').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); renderList(); });
    q('.gf-list').addEventListener('click', e => {
        if (e.target.closest('[data-act]')) return;
        const card = e.target.closest('.gf-font'); if (!card) return;
        S().selected = card.dataset.id; save(); renderList(); renderStatus();
    });

    // 字号：滑块 ⇄ 数字
    const sr = q('.gf-size-range'), sn = q('.gf-size-num'), lr = q('.gf-lh-range'), ln = q('.gf-lh-num');
    const setSize = (v, from) => {
        v = clamp(Math.round(Number(v) * 2) / 2, 8, 48); if (!isFinite(v)) return;
        const s = S(); s.size.px = v; s.size.enabled = true;
        if (from !== 'range') sr.value = clamp(v, 10, 32);
        if (from !== 'num') sn.value = v;
        q('.gf-size-on').checked = true;
        save(); refreshStyle(); renderPreview();
    };
    const setLh = (v, from) => {
        v = clamp(Math.round(Number(v) * 100) / 100, 1, 3); if (!isFinite(v)) return;
        const s = S(); s.lh.val = v; s.lh.enabled = true;
        if (from !== 'range') lr.value = clamp(v, 1, 2.6);
        if (from !== 'num') ln.value = v;
        q('.gf-lh-on').checked = true;
        save(); refreshStyle(); renderPreview();
    };
    sr.addEventListener('input', () => setSize(sr.value, 'range'));
    sn.addEventListener('input', () => { if (sn.value !== '' && Number(sn.value) >= 8) setSize(sn.value, 'num'); });
    sn.addEventListener('change', () => setSize(sn.value || 15, 'num-final'));
    lr.addEventListener('input', () => setLh(lr.value, 'range'));
    ln.addEventListener('input', () => { if (ln.value !== '' && Number(ln.value) >= 1) setLh(ln.value, 'num'); });
    ln.addEventListener('change', () => setLh(ln.value || 1.5, 'num-final'));
    q('.gf-size-on').addEventListener('change', e => { S().size.enabled = e.target.checked; save(); refreshStyle(); renderSize(); });
    q('.gf-lh-on').addEventListener('change', e => { S().lh.enabled = e.target.checked; save(); refreshStyle(); renderSize(); });
    sheet.querySelectorAll('.gf-seg button').forEach(b => b.addEventListener('click', () => { S().size.scope = b.dataset.scope; save(); refreshStyle(); renderSize(); }));
}

function renderAll() { renderStatus(); renderList(); renderSize(); renderPanel(); }

function renderStatus() {
    if (!sheet) { renderPanel(); return; }
    const s = S();
    const ap = s.fonts.find(x => x.id === s.applied);
    const sel = s.fonts.find(x => x.id === s.selected);
    sheet.querySelector('.gf-status').innerHTML = `
      <div class="gf-st-row">
        <div><small>当前全局字体</small><b class="gf-st-name">${ap ? esc(ap.name) : '酒馆默认'}</b></div>
        <span class="gf-pill ${ap ? 'on' : ''}">${ap ? '已应用' : '未启用'}</span>
      </div>
      <div class="gf-st-sel">${sel ? `已选择：<b>${esc(sel.name)}</b>${ap && ap.id === sel.id ? '' : ' · 点下方「应用字体」生效'}` : '导入并选择一个字体后，点「应用字体」即可全局生效'}</div>`;
    renderPanel();
}

function renderList() {
    if (!sheet) return;
    const s = S();
    const box = sheet.querySelector('.gf-list');
    sheet.querySelector('.gf-count').textContent = s.fonts.length ? s.fonts.length : '';
    const arr = s.fonts.filter(f => !query || f.name.toLowerCase().includes(query) || (f.file || '').toLowerCase().includes(query));
    if (!s.fonts.length) { box.innerHTML = '<div class="gf-empty">还没有字体，先从上面导入吧</div>'; return; }
    if (!arr.length) { box.innerHTML = '<div class="gf-empty">没有匹配的字体</div>'; return; }
    box.innerHTML = arr.map(f => `
      <div class="gf-font ${s.selected === f.id ? 'sel' : ''}" data-id="${f.id}">
        <div class="gf-radio">${s.selected === f.id ? ICON.check : ''}</div>
        <div class="gf-font-main">
          <div class="gf-font-top"><b class="gf-keep">${esc(f.name)}</b>${s.applied === f.id ? '<span class="gf-tag">使用中</span>' : ''}</div>
          <div class="gf-font-meta gf-keep">${esc(f.format.toUpperCase())} · ${f.kind === 'css' ? '在线' : fmtSize(f.size)}${f.note ? ' · ' + esc(f.note) : ''}</div>
          <div class="gf-font-prev" data-fid="${f.id}" style="font-family:${esc(quoteFam(famOf(f)))}, ${esc(FALLBACK)} !important">${esc(PREVIEW)}</div>
        </div>
        <div class="gf-font-acts">
          ${s.applied === f.id ? '<span class="gf-use on">已应用</span>' : `<button class="gf-use" data-act="useone" data-id="${f.id}">应用</button>`}
          <button class="gf-icon-btn sm" data-act="rename" data-id="${f.id}" aria-label="重命名">${ICON.edit}</button>
          <button class="gf-icon-btn sm danger" data-act="del" data-id="${f.id}" aria-label="删除">${ICON.trash}</button>
        </div>
      </div>`).join('');
    // 逐个加载预览字体
    (async () => { for (const f of arr) { try { await ensureLoaded(f); } catch (e) { const p = box.querySelector(`[data-fid="${f.id}"]`); if (p) p.classList.add('err'); } } })();
    renderPreview();
}

function renderSize() {
    if (!sheet) return;
    const s = S(); const q = x => sheet.querySelector(x);
    q('.gf-size-on').checked = !!s.size.enabled;
    q('.gf-size-range').value = clamp(s.size.px, 10, 32);
    q('.gf-size-num').value = s.size.px;
    q('.gf-lh-on').checked = !!s.lh.enabled;
    q('.gf-lh-range').value = clamp(s.lh.val, 1, 2.6);
    q('.gf-lh-num').value = s.lh.val;
    sheet.querySelectorAll('.gf-seg button').forEach(b => b.classList.toggle('on', b.dataset.scope === s.size.scope));
    sheet.querySelectorAll('.gf-slider-row')[0].classList.toggle('dim', !s.size.enabled);
    sheet.querySelectorAll('.gf-slider-row')[1].classList.toggle('dim', !s.lh.enabled);
    renderPreview();
}
function renderPreview() {
    if (!sheet) return;
    const s = S();
    const f = s.fonts.find(x => x.id === s.selected) || s.fonts.find(x => x.id === s.applied);
    const box = sheet.querySelector('.gf-preview-box');
    box.style.setProperty('font-family', f ? `${quoteFam(famOf(f))}, ${FALLBACK}` : FALLBACK, 'important');
    box.style.setProperty('font-size', (s.size.enabled ? s.size.px : 15) + 'px', 'important');
    box.style.setProperty('line-height', String(s.lh.enabled ? s.lh.val : 1.5), 'important');
}

/* ---------------- 设置抽屉面板 + 魔杖菜单 ---------------- */
function renderPanel() {
    const p = document.getElementById('gf-panel-state'); if (!p) return;
    const s = S(); const ap = s.fonts.find(x => x.id === s.applied);
    p.textContent = `当前：${ap ? ap.name : '酒馆默认'} · 已导入 ${s.fonts.length} 个${s.size.enabled ? ` · 字号 ${s.size.px}px` : ''}`;
}
function addSettingsPanel() {
    if (document.getElementById('gf-settings')) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;
    const html = el(`
<div id="gf-settings" class="gf-settings">
  <div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>全局字体</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <div class="gf-panel">
        <div id="gf-panel-state" class="gf-panel-state"></div>
        <button class="gf-btn gf-btn-primary gf-open-btn" type="button">打开字体管理</button>
      </div>
    </div>
  </div>
</div>`);
    host.appendChild(html);
    html.querySelector('.gf-open-btn').addEventListener('click', openManager);
    renderPanel();
}
function addWandItem() {
    if (document.getElementById('gf-wand')) return;
    const menu = document.getElementById('extensionsMenu'); if (!menu) return;
    const it = el(`<div id="gf-wand" class="list-group-item flex-container flexGap5 interactable" tabindex="0" title="全局字体"><div class="fa-solid fa-font extensionsMenuExtensionButton"></div><span>全局字体</span></div>`);
    it.addEventListener('click', () => { openManager(); try { document.getElementById('extensionsMenu').style.display = 'none'; } catch (e) { /* ignore */ } });
    menu.appendChild(it);
}

/* ---------------- 更新弹窗 ---------------- */
function showChangelog() {
    const s = S();
    if (s.lastSeenVersion === VERSION) return;
    const box = el(`
<div class="gf-root gf-cl-overlay">
  <div class="gf-cl">
    <div class="gf-cl-badge">v${VERSION}</div>
    <h3>全局字体 · 更新内容</h3>
    <ul>${CHANGELOG.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <button class="gf-btn gf-btn-primary" type="button">知道了</button>
  </div>
</div>`);
    const close = () => { box.classList.remove('open'); setTimeout(() => box.remove(), 220); s.lastSeenVersion = VERSION; save(); };
    box.querySelector('button').addEventListener('click', close);
    box.addEventListener('click', e => { if (e.target === box) close(); });
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('open'));
}

/* ---------------- 启动 ---------------- */
async function init() {
    const s = S();
    // 先应用（最快：直接从 IndexedDB 取 Blob 注册 @font-face）
    try { await refreshStyle(); } catch (e) {
        console.warn('[全局字体] 启动应用失败', e);
        s.applied = null; save();
    }
    const ui = () => { addSettingsPanel(); addWandItem(); };
    ui();
    try {
        const { eventSource, eventTypes } = ctx();
        if (eventSource && eventTypes?.APP_READY) eventSource.on(eventTypes.APP_READY, () => { ui(); refreshStyle().catch(() => {}); });
    } catch (e) { /* ignore */ }
    let tries = 0;
    const t = setInterval(() => { ui(); if ((document.getElementById('gf-settings') && document.getElementById('gf-wand')) || ++tries > 30) clearInterval(t); }, 1000);
    setTimeout(showChangelog, 1200);
    window.GlobalFont = { open: openManager, apply: applySelected, restore: restoreDefault, refresh: refreshStyle };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
