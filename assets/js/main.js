/* =====================================================================
   MAIN: navigasi, tema, pemuatan data on-demand & cache instan
   ===================================================================== */
const App = {
  view: 'kwh', timer: null, busy: false,

  MODS: {
    kwh:      { mod: () => Kwh,      tabs: ['gangguan', 'mon'],                snap: true,  label: 'kWh & MCB',          wait: 'Memuat data kWh & MCB…' },
    amr:      { mod: () => Amr,      tabs: ['rekap', 'kendala'],               snap: true,  label: 'AMRisasi',           wait: 'Memuat data AMRisasi…' },
    lbkb:     { mod: () => Lbkb,     tabs: ['data'],                           snap: true,  label: 'LBKB',               wait: 'Memuat data LBKB…' },
    kwhtua:   { mod: () => KwhTua,   tabs: ['ods', 'valid'],                   snap: false, label: 'kWh Tua',            wait: 'Mengunduh data kWh Tua (~76 rb baris)…' },
    gmkpi:    { mod: () => GmKpi,    tabs: ['data', 'target'],                 snap: false, label: 'Ganti Meter KPI',    wait: 'Mengunduh data Ganti Meter KPI (~27 rb baris)…' },
    hargardu: { mod: () => HarGardu, tabs: ['master', 'hargardu', 'validasi'], snap: false, label: 'HarGardu & Validasi', wait: 'Mengunduh data HarGardu & Validasi…' }
  },

  init() {
    const saved = localStorage.getItem('theme');
    this.setTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    $('#btn-theme').onclick = () => this.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);

    $$('#nav button').forEach(b => (b.onclick = () => this.go(b.dataset.v)));
    addEventListener('hashchange', () => this.go(location.hash.slice(1), false));

    $('#btn-refresh').onclick = () => this.loadAll();
    $('#btn-help').onclick = () => $('#help').showModal();
    $('#help').addEventListener('click', e => { if (e.target.id === 'help' || e.target.closest('[data-close]')) $('#help').close(); });
    $$('[data-retry]').forEach(b => (b.onclick = () => this.loadTab(this.view)));
    $('#btn-print').onclick = () => print();

    Kwh.init(); Amr.init(); KwhTua.init(); Lbkb.init(); GmKpi.init(); HarGardu.init(); WaReport.init(); PdfReport.init(); PptReport.init(); Drill.init();
    const h = location.hash.slice(1);
    const startView = this.MODS[h] ? h : 'kwh';
    this.go(startView, false);
    this.loadAll();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.stale()) this.loadAll(true); });
    this.schedule();
  },

  setTheme(t, persist) {
    document.documentElement.dataset.theme = t;
    if (persist) localStorage.setItem('theme', t);
    $('#btn-theme').innerHTML = t === 'dark' ? '☀️<span>Terang</span>' : '🌙<span>Gelap</span>';
    if (window.Chart && Object.keys(Charts.inst).length) {
      Object.values(this.MODS).forEach(s => { const m = s.mod(); if (m.loaded) m.render(); });
    }
  },

  go(v, push = true) {
    if (!this.MODS[v]) v = 'kwh';
    this.view = v;
    $$('#nav button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    Object.keys(this.MODS).forEach(k => ($('#view-' + k).hidden = k !== v));
    if (push && location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
    const titles = { kwh: 'Monitoring kWh & MCB Gangguan', amr: 'Monitoring AMRisasi', kwhtua: 'Monitoring kWh Tua', lbkb: 'Monitoring LBKB', gmkpi: 'Monitoring Ganti Meter KPI', hargardu: 'Monitoring HarGardu & Validasi Potensial' };
    document.title = titles[v] + ' · UP3 Pekanbaru';

    const mod = this.MODS[v].mod();
    if (!mod.loaded && !mod.loading && this.lastLoad != null) this.loadTab(v);
    requestAnimationFrame(() => { if (mod.loaded) mod.render(); });
    scrollTo({ top: 0 });
  },

  stale() { return !this.lastLoad || Date.now() - this.lastLoad > (CONFIG.refreshMinutes || 5) * 60000; },
  schedule() {
    clearInterval(this.timer);
    if (CONFIG.refreshMinutes > 0) this.timer = setInterval(() => { if (!document.hidden) this.loadAll(true); }, CONFIG.refreshMinutes * 60000);
  },

  async loadTab(key, silent = false) {
    const spec = this.MODS[key];
    if (!spec) return 'error';
    const mod = spec.mod();
    if (mod.loading) return 'busy';
    mod.loading = true;

    const panel = $('#err-' + key), wrap = $('#view-' + key), asof = $('#asof-' + key);
    if (!mod.loaded) {
      asof.textContent = spec.wait;
      if (!silent) this.status('loading', `Memuat ${spec.label}…`);

      // 1) Coba CacheDB lokal (<30ms) agar langsung tampil tanpa menunggu jaringan
      const cached = await Promise.all(spec.tabs.map(t => Data.cached(key, t)));
      if (cached.every(Boolean) && !mod.loaded) {
        mod.load(...cached);
        panel.hidden = true; wrap.classList.remove('has-error');
        asof.textContent = 'Cache lokal · menyegarkan…';
        document.body.classList.remove('loading');
      } else if (spec.snap && !mod.loaded) {
        // 2) Kunjungan pertama (cache kosong): tampilkan snapshot instan paralel sambil menunggu Google Sheet
        Data.snapshotRows(key, spec.tabs).then(snaps => {
          if (snaps && !mod.loaded) {
            mod.load(...snaps);
            panel.hidden = true; wrap.classList.remove('has-error');
            asof.textContent = `Salinan cepat · menyegarkan data live…`;
            document.body.classList.remove('loading');
          }
        }).catch(() => {});
      }
    }

    const full = async (t, res) => res.rows ? res : ((await Data.cached(key, t)) || Data.sheet(key, t));
    try {
      const resList = await Promise.all(spec.tabs.map(t => Data.sheet(key, t, { skipIfSame: mod.loaded })));
      if (resList.some(r => !r.unchanged)) {
        const fullList = await Promise.all(resList.map((r, i) => full(spec.tabs[i], r)));
        mod.load(...fullList);
      }
      panel.hidden = true; wrap.classList.remove('has-error');
      this.stamp(key, resList[0]);
      if (!silent) {
        const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const hasFallback = resList.some(r => r.source === 'snapshot' || r.source === 'cache');
        this.status(hasFallback ? 'warn' : 'ok', hasFallback ? 'Data cadangan (offline)' : `Live · diperbarui ${t}`);
      }
      return resList.some(r => r.source === 'snapshot' || r.source === 'cache') ? 'fallback' : 'live';
    } catch (e) {
      console.error(key, e);
      if (!mod.loaded) { panel.hidden = false; wrap.classList.add('has-error'); }
      $('.err-msg', panel).textContent = e.message || String(e);
      if (!silent) this.status('err', `Data ${spec.label} gagal dimuat`);
      return 'error';
    } finally {
      mod.loading = false;
      document.body.classList.remove('loading');
    }
  },

  async loadAll(silent = false) {
    if (this.busy) return;
    this.busy = true;
    const activeMod = this.MODS[this.view].mod();
    if (!activeMod.loaded) document.body.classList.add('loading');
    $('#btn-refresh').disabled = true;

    const src = [];
    // Muat HANYA tab aktif saat buka pertama agar langsung tampil tanpa menunggu tab lain
    src.push(await this.loadTab(this.view, silent));
    this.lastLoad = Date.now();
    document.body.classList.remove('loading');
    $('#btn-refresh').disabled = false;

    // Saat refresh manual/berkala, segarkan juga tab lain yang sudah pernah dibuka user
    const opened = Object.keys(this.MODS).filter(k => k !== this.view && this.MODS[k].mod().loaded);
    if (opened.length) {
      const more = await Promise.all(opened.map(k => this.loadTab(k, true)));
      src.push(...more);
    }

    const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (src.includes('error')) this.status('err', 'Sebagian data gagal dimuat');
    else if (src.includes('fallback')) this.status('warn', 'Data cadangan (offline)');
    else this.status('ok', `Live · diperbarui ${t}`);
    this.busy = false;
  },

  stamp(name, res) {
    const suf = res?.source === 'snapshot' ? ' · salinan cadangan ' + fmtDate(res.at) : '';
    if (name === 'lbkb') {
      const last = Lbkb.rows.reduce((m, r) => (r.blth > m ? r.blth : m), '');
      const lbl = last ? `${MON3[+last.slice(4, 6) - 1]} ${last.slice(0, 4)}` : '-';
      $('#asof-lbkb').textContent = `BLTH terakhir: ${lbl}${suf}`;
      return;
    }
    if (name === 'kwhtua') {
      $('#asof-kwhtua').textContent = `Live · ODS ${fmt(KwhTua.ods.length)} · kWh Valid ${fmt(KwhTua.valid.length)}${suf}`;
      return;
    }
    if (name === 'gmkpi') {
      const last = GmKpi.rows.reduce((m, r) => (r.date > m ? r.date : m), new Date(0));
      $('#asof-gmkpi').textContent = `Data terakhir: ${last.getTime() ? fmtDate(last) : '-'} · ${fmt(GmKpi.rows.length)} baris${suf}`;
      return;
    }
    if (name === 'hargardu') {
      $('#asof-hargardu').textContent = `Master ${fmt(HarGardu.master.length)} · HarGardu ${fmt(HarGardu.hg.length)} · Validasi ${fmt(HarGardu.val.filter(x => x.done).length)}${suf}`;
      return;
    }
    const rows = name === 'kwh' ? Kwh.rows : Amr.rows;
    const last = rows.reduce((m, r) => (r.date > m ? r.date : m), new Date(0));
    $('#asof-' + name).textContent = `Data terakhir: ${last.getTime() ? fmtDate(last) : '-'}${suf}`;
  },

  status(kind, text) { const el = $('#status'); el.className = 'chip ' + kind; el.textContent = text; }
};
addEventListener('DOMContentLoaded', () => App.init());
