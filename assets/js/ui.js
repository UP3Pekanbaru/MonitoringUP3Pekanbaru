/* =====================================================================
   UI HELPERS: format, chart wrapper, filter bar, data table
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = new Intl.NumberFormat('id-ID');
const fmt = n => nf.format(Math.round(n || 0));
const fmt1 = n => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n || 0);
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => d ? `${String(d.getDate()).padStart(2, '0')} ${MON3[d.getMonth()]} ${d.getFullYear()}` : '-';
const countBy = (arr, fn) => { const m = new Map(); arr.forEach(x => { const k = fn(x); m.set(k, (m.get(k) || 0) + 1); }); return m; };
const topN = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
const uniq = (arr, fn = x => x) => [...new Set(arr.map(fn))].filter(v => v !== '' && v != null);

const PALETTE = ['#6366f1', '#06b6d4', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b'];
const COLOR = { ok: '#10b981', warn: '#f59e0b', bad: '#ef4444', info: '#6366f1', cyan: '#06b6d4', mute: '#94a3b8' };

/* Urutan resmi ULP UP3 Pekanbaru */
const UNIT_ORDER = ['ULP KOTA TIMUR', 'ULP KOTA BARAT', 'ULP SIMPANG TIGA', 'ULP RUMBAI', 'ULP PANAM', 'ULP PERAWANG', 'ULP SIAK', 'ULP PANGKALAN KERINCI'];
const UNIT_KODE = { 'ULP KOTA TIMUR': '18110', 'ULP KOTA BARAT': '18111', 'ULP SIMPANG TIGA': '18120', 'ULP RUMBAI': '18130', 'ULP PANAM': '18140', 'ULP PERAWANG': '18150', 'ULP SIAK': '18170', 'ULP PANGKALAN KERINCI': '18180' };
const sortUnits = arr => [...arr].sort((a, b) => {
  const ia = UNIT_ORDER.indexOf(a), ib = UNIT_ORDER.indexOf(b);
  if (ia >= 0 && ib >= 0) return ia - ib;
  if (ia >= 0) return -1;
  if (ib >= 0) return 1;
  return String(a).localeCompare(String(b));
});

const ICONS = {
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r="1"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>'
};
const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

/* ---------- KPI cards ---------- */
function renderKpis(el, items) {
  el.innerHTML = items.map(k => `
    <div class="kpi ${k.tone || ''}" ${k.hint ? `title="${esc(k.hint)}"` : ''}>
      <div class="kpi-ico">${icon(k.icon)}</div>
      <div class="kpi-body">
        <div class="kpi-label">${esc(k.label)}</div>
        <div class="kpi-value">${k.value}</div>
        <div class="kpi-sub">${k.sub || '&nbsp;'}</div>
        ${k.bar != null ? `<div class="bar"><i style="width:${Math.min(100, k.bar)}%"></i></div>` : ''}
      </div>
    </div>`).join('');
}

/* ---------- Chart wrapper ---------- */
const Charts = {
  inst: {},
  theme() {
    const cs = getComputedStyle(document.documentElement);
    return { ink: cs.getPropertyValue('--text').trim() || '#0f172a', text: cs.getPropertyValue('--muted').trim() || '#64748b', grid: cs.getPropertyValue('--line').trim() || '#e2e8f0', card: cs.getPropertyValue('--card').trim() || '#fff' };
  },
  valueLabelsPlugin: {
    id: 'valueLabels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      const ink = Charts.theme().ink;
      const fontFamily = Chart.defaults.font.family || 'sans-serif';
      ctx.save();
      if (chart.config.type === 'doughnut' || chart.config.type === 'pie') {
        const meta = chart.getDatasetMeta(0), data = chart.data.datasets[0]?.data || [];
        ctx.font = `700 11px ${fontFamily}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        meta.data.forEach((arc, i) => {
          const v = +data[i] || 0;
          if (!v || !chart.getDataVisibility(i) || (arc.endAngle - arc.startAngle) < 0.24) return;
          const a = (arc.startAngle + arc.endAngle) / 2, r = (arc.innerRadius + arc.outerRadius) / 2;
          const x = arc.x + Math.cos(a) * r, y = arc.y + Math.sin(a) * r;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.strokeText(fmt(v), x, y);
          ctx.fillStyle = '#fff'; ctx.fillText(fmt(v), x, y);
        });
        ctx.restore();
        return;
      }

      if (chart.config.type !== 'bar') { ctx.restore(); return; }
      const horiz = chart.options.indexAxis === 'y';
      const stacked = !!(chart.options.scales?.x?.stacked || chart.options.scales?.y?.stacked);
      const count = chart.data.labels?.length || 0;
      const fs = count > 20 ? 10.5 : 11.5;
      const totals = new Array(count).fill(0);
      const tops = new Array(count).fill(null);

      chart.data.datasets.forEach((ds, di) => {
        if (!chart.isDatasetVisible(di)) return;
        const meta = chart.getDatasetMeta(di);
        meta.data.forEach((bar, i) => {
          const v = +ds.data[i] || 0;
          if (!v) return;
          if (stacked) {
            totals[i] += v;
            if (!tops[i] || (horiz ? bar.x > tops[i].x : bar.y < tops[i].y)) tops[i] = bar;
            const p = bar.getProps(['x', 'y', 'base', 'width', 'height'], true);
            const segW = horiz ? Math.abs(p.x - p.base) : p.width;
            const segH = horiz ? p.height : Math.abs(p.base - p.y);
            if (segW >= 22 && segH >= 15) {
              const cx = horiz ? (p.x + p.base) / 2 : p.x;
              const cy = horiz ? p.y : (p.y + p.base) / 2;
              ctx.font = `700 ${fs - 0.5}px ${fontFamily}`;
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillStyle = '#fff';
              ctx.fillText(fmt(v), cx, cy);
            }
          } else {
            ctx.font = `700 ${fs}px ${fontFamily}`;
            ctx.fillStyle = ink;
            if (horiz) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(v), bar.x + 6, bar.y); }
            else { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(v), bar.x, bar.y - 4); }
          }
        });
      });

      if (stacked) {
        ctx.font = `700 ${fs}px ${fontFamily}`;
        ctx.fillStyle = ink;
        for (let i = 0; i < count; i++) {
          if (!totals[i] || !tops[i]) continue;
          const b = tops[i];
          if (horiz) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(totals[i]), b.x + 6, b.y); }
          else { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(totals[i]), b.x, b.y - 4); }
        }
      }
      ctx.restore();
    }
  },
  /** cfg = konfigurasi Chart.js standar; empty=true tampilkan "tidak ada data" */
  draw(id, cfg, empty = false, onDblClick = null) {
    const cv = document.getElementById(id);
    if (!cv) return;
    const box = cv.closest('.chart-box');
    if (this.inst[id]) { this.inst[id].destroy(); delete this.inst[id]; }
    box.classList.toggle('is-empty', !!empty);
    cv.ondblclick = null;
    cv.style.cursor = '';
    if (empty) return;
    const t = this.theme();
    Chart.defaults.color = t.text;
    Chart.defaults.borderColor = t.grid;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: { duration: 200 } }, cfg.options || {});
    const isRound = cfg.type === 'doughnut' || cfg.type === 'pie';
    const isSpan4 = !!box?.closest('.span-4');
    const narrow = box?.clientWidth ? box.clientWidth < 460 : (isSpan4 || window.innerWidth < 640);
    const horiz = cfg.options.indexAxis === 'y';
    if (!cfg.options.layout) {
      cfg.options.layout = {
        padding: isRound
          ? (narrow ? 4 : 8)
          : (horiz ? { top: 4, right: narrow ? 40 : 48, left: 2, bottom: 2 } : { top: 22, right: 10, left: 2, bottom: 2 })
      };
    }
    cfg.options.plugins = Object.assign({
      legend: {
        display: isRound || (cfg.data.datasets.length > 1),
        position: (isRound && !narrow) ? 'right' : 'bottom',
        labels: { boxWidth: narrow ? 9 : 11, boxHeight: narrow ? 9 : 11, usePointStyle: true, padding: narrow ? 10 : 14, font: { size: narrow ? 11.5 : 12.5 } }
      }
    }, cfg.options.plugins || {});
    if (isRound) cfg.data.datasets.forEach(d => { d.borderColor = t.card; d.borderWidth = 2; });
    cfg.plugins = (cfg.plugins || []).concat(this.valueLabelsPlugin);
    this.inst[id] = new Chart(cv, cfg);
    if (onDblClick) {
      cv.style.cursor = 'pointer';
      cv.title = 'Klik 2× pada batang/bagian grafik untuk melihat & unduh data';
      cv.ondblclick = e => {
        const ch = this.inst[id]; if (!ch) return;
        const els = ch.getElementsAtEventForMode(e, 'nearest', { intersect: true }, true);
        if (els.length) onDblClick(els[0].index, els[0].datasetIndex, ch);
      };
    }
  },
  redrawAll() { Object.values(this.inst).forEach(c => c.update()); }
};

/** bar chart sederhana (vertikal/horizontal, bertumpuk opsional) */
function barCfg({ labels, datasets, horizontal = false, stacked = false, colors }) {
  const mob = window.innerWidth < 640;
  datasets = datasets.map((d, i) => ({ borderRadius: 5, maxBarThickness: 38, backgroundColor: d.color || (colors && colors[i]) || PALETTE[i % PALETTE.length], ...d }));
  const ax = {
    stacked,
    grid: { display: false },
    ticks: {
      precision: 0,
      autoSkip: !horizontal,
      font: { size: mob ? 10.5 : 12 },
      ...(horizontal ? {
        callback(v) {
          const l = String(this.getLabelForValue(v) ?? '');
          const maxL = mob ? 18 : 26;
          return l.length > maxL ? l.slice(0, maxL - 1) + '…' : l;
        }
      } : {})
    }
  };
  const val = { stacked, beginAtZero: true, grace: '16%', ticks: { precision: 0, font: { size: mob ? 10.5 : 12 } }, grid: { color: Charts.theme().grid } };
  return {
    type: 'bar', data: { labels, datasets },
    options: { indexAxis: horizontal ? 'y' : 'x', scales: horizontal ? { y: ax, x: val } : { x: ax, y: val }, plugins: { tooltip: { mode: 'index', intersect: false } } }
  };
}
function doughnutCfg(labels, values, colors) {
  return { type: 'doughnut', data: { labels, datasets: [{ data: values, backgroundColor: colors || PALETTE }] }, options: { cutout: '64%', plugins: { tooltip: { callbacks: { label: c => ` ${c.label}: ${fmt(c.parsed)} (${fmt1(pct(c.parsed, c.dataset.data.reduce((a, b) => a + b, 0)))}%)` } } } } };
}

/* ---------- Filter bar ---------- */
function buildFilters(el, defs, state, onChange) {
  el.innerHTML = defs.map(d => `
    <label class="field"><span>${esc(d.label)}</span>
      <select data-k="${d.key}">
        <option value="">${esc(d.all || 'Semua')}</option>
        ${d.options.map(o => { const v = typeof o === 'object' ? o.value : o, t = typeof o === 'object' ? o.text : o; return `<option value="${esc(v)}" ${String(state[d.key]) === String(v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}
      </select></label>`).join('') + `<button class="btn ghost" type="button" data-reset>Atur ulang</button>`;
  el.onchange = e => { const k = e.target.dataset.k; if (k) { state[k] = e.target.value; onChange(); } };
  el.querySelector('[data-reset]').onclick = () => { defs.forEach(d => (state[d.key] = d.default != null ? d.default : '')); buildFilters(el, defs, state, onChange); onChange(); };
}

/* ---------- Data table: cari, urut, halaman, ekspor Excel (.xlsx) ---------- */
class DataTable {
  constructor(el, { columns, pageSize = 15, filename = 'data', empty = 'Tidak ada data untuk ditampilkan.' }) {
    this.el = el; this.cols = columns; this.pageSize = pageSize; this.filename = filename; this.empty = empty;
    this.rows = []; this.q = ''; this.sort = null; this.page = 0;
    el.innerHTML = `
      <div class="tbl-tools">
        <input type="search" class="search" placeholder="Cari nama, ID pelanggan, petugas…" aria-label="Cari">
        <span class="tbl-count"></span>
        <button class="btn ghost sm" data-exp type="button">⬇ Unduh Excel (.xlsx)</button>
      </div>
      <div class="tbl-wrap"><table><thead></thead><tbody></tbody></table></div>
      <div class="tbl-pager"></div>`;
    this.$q = $('.search', el);
    this.$q.oninput = () => { this.q = this.$q.value.trim().toLowerCase(); this.page = 0; this.paint(); };
    $('[data-exp]', el).onclick = () => this.exportXlsx();
    $('thead', el).onclick = e => {
      const th = e.target.closest('th[data-i]'); if (!th) return;
      const i = +th.dataset.i;
      this.sort = this.sort && this.sort.i === i ? { i, dir: -this.sort.dir } : { i, dir: 1 };
      this.paint();
    };
    $('.tbl-pager', el).onclick = e => {
      const b = e.target.closest('button[data-p]'); if (!b) return;
      this.page = +b.dataset.p; this.paint(); this.el.scrollIntoView({ block: 'nearest' });
    };
  }
  setColumns(columns, filename = 'data') {
    this.cols = columns; this.filename = filename;
    this.q = ''; this.sort = null; this.page = 0;
    if (this.$q) this.$q.value = '';
  }
  set(rows) { this.rows = rows; this.page = 0; this.paint(); }
  view() {
    let r = this.rows;
    if (this.q) r = r.filter(x => this.cols.some(c => c.search !== false && String(c.text ? c.text(x) : x[c.key] ?? '').toLowerCase().includes(this.q)));
    if (this.sort) {
      const c = this.cols[this.sort.i], d = this.sort.dir;
      const v = x => (c.sortVal ? c.sortVal(x) : (c.text ? c.text(x) : x[c.key]));
      r = [...r].sort((a, b) => { const A = v(a), B = v(b); return (A > B ? 1 : A < B ? -1 : 0) * d; });
    }
    return r;
  }
  paint() {
    const rows = this.view(), pages = Math.max(1, Math.ceil(rows.length / this.pageSize));
    this.page = Math.min(this.page, pages - 1);
    const slice = rows.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize);
    $('thead', this.el).innerHTML = '<tr>' + this.cols.map((c, i) => `<th data-i="${i}" class="${c.cls || ''}">${esc(c.label)}${this.sort && this.sort.i === i ? (this.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    $('tbody', this.el).innerHTML = slice.length
      ? slice.map(r => '<tr>' + this.cols.map(c => `<td class="${c.cls || ''}">${c.html ? c.html(r) : esc(c.text ? c.text(r) : r[c.key] ?? '')}</td>`).join('') + '</tr>').join('')
      : `<tr><td colspan="${this.cols.length}" class="tbl-empty">${esc(this.empty)}</td></tr>`;
    $('.tbl-count', this.el).textContent = `${fmt(rows.length)} baris`;
    const p = this.page;
    $('.tbl-pager', this.el).innerHTML = pages > 1
      ? `<button data-p="${Math.max(0, p - 1)}" ${p === 0 ? 'disabled' : ''}>‹ Sebelumnya</button><span>Halaman ${p + 1} / ${pages}</span><button data-p="${Math.min(pages - 1, p + 1)}" ${p >= pages - 1 ? 'disabled' : ''}>Berikutnya ›</button>` : '';
  }
  async exportXlsx() {
    const btn = $('[data-exp]', this.el);
    if (!window.XLSX) {
      if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyiapkan Excel…'; }
      try {
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = 'assets/vendor/xlsx.full.min.js';
          s.onload = res;
          s.onerror = () => rej(new Error('Gagal memuat pustaka Excel'));
          document.head.appendChild(s);
        });
      } catch (e) {
        alert(e.message || 'Pustaka Excel gagal dimuat.');
        if (btn) { btn.disabled = false; btn.textContent = '⬇ Unduh Excel (.xlsx)'; }
        return;
      }
      if (btn) { btn.disabled = false; btn.textContent = '⬇ Unduh Excel (.xlsx)'; }
    }
    const rows = this.view();
    if (!window.XLSX) { alert('Pustaka Excel belum termuat, muat ulang halaman.'); return; }
    const STR_KEYS = new Set(['idpel', 'nomet', 'noMeter', 'serial', 'simcard', 'kddk', 'blth', 'kode', 'tahunMeter', 'noBa', 'standAwal', 'ip', 'tahun']);
    const valOf = (r, c) => {
      if (c.key === 'coord') return r.coord ? `${r.coord.lat}, ${r.coord.lon}` : '';
      if (c.cls === 'num' && !STR_KEYS.has(c.key)) {
        const raw = c.sortVal ? c.sortVal(r) : r[c.key];
        if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && r[c.key] != null && r[c.key] !== '') return raw;
      }
      const txt = c.text ? c.text(r) : r[c.key];
      return txt == null ? '' : String(txt);
    };
    const header = this.cols.map(c => c.label);
    const aoa = rows.map(r => this.cols.map(c => valOf(r, c)));
    aoa.unshift(header);
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Paksa kolom ID/kode sebagai teks agar tidak berubah menjadi 1,81E+11 di Excel
    const sampleN = Math.min(aoa.length, 400);
    ws['!cols'] = this.cols.map((c, ci) => {
      let maxW = String(header[ci] || '').length;
      for (let ri = 1; ri < sampleN; ri++) {
        const len = String(aoa[ri][ci] ?? '').length;
        if (len > maxW) maxW = len;
      }
      return { wch: Math.min(48, Math.max(10, maxW + 3)) };
    });
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };

    const wb = XLSX.utils.book_new();
    const sheetName = (this.filename || 'Data').replace(/[\\/*?:[\]]/g, '-').slice(0, 31) || 'Data';
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${this.filename}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }
}

const badge = (text, tone) => `<span class="badge ${tone}">${esc(text)}</span>`;
const mapLink = c => c ? `<a class="maplink" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${c.lat},${c.lon}">Peta</a>` : '<span class="muted">-</span>';

/* ---------- Modal rincian & unduh Excel saat klik 2× ---------- */
const Drill = {
  init() {
    const dlg = $('#drill-modal');
    if (!dlg || this.tbl) return;
    this.tbl = new DataTable($('#drill-tbl'), { columns: [], pageSize: 15, filename: 'rincian' });
    dlg.addEventListener('click', e => { if (e.target.id === 'drill-modal' || e.target.closest('[data-close]')) dlg.close(); });
  },
  open({ title, sub = '', filename = 'rincian', columns, rows }) {
    if (!this.tbl) this.init();
    $('#drill-title').textContent = title;
    $('#drill-sub').textContent = sub || `${fmt(rows.length)} data ditemukan — klik "Unduh Excel (.xlsx)" untuk mengunduh`;
    this.tbl.setColumns(columns, filename);
    this.tbl.set(rows);
    $('#drill-modal').showModal();
  }
};

/** Pasang klik 1× (filter ULP) & klik 2× (buka modal data) tanpa bentrok */
function bindRekapEvents(el, onPickUnit, onDrillCell) {
  let timer = null;
  el.onclick = e => {
    const tr = e.target.closest('tr[data-u]'); if (!tr) return;
    const u = tr.dataset.u;
    if (e.target.closest('th')) { clearTimeout(timer); onPickUnit(u); return; }
    if (e.target.closest('td[data-col]')) {
      clearTimeout(timer);
      timer = setTimeout(() => onPickUnit(u), 230);
    }
  };
  el.ondblclick = e => {
    clearTimeout(timer);
    const td = e.target.closest('td[data-col]'); if (!td) return;
    const tr = td.closest('tr[data-u]'); if (!tr) return;
    onDrillCell(tr.dataset.u, td.dataset.col);
  };
}
