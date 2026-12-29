/* =====================================================================
   MAIN: navigasi, tema, pemuatan data & auto-refresh
   ===================================================================== */
const App = {
  view: 'kwh', timer: null, busy: false,

  init() {
    // tema
    const saved = localStorage.getItem('theme');
    this.setTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    $('#btn-theme').onclick = () => this.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);

    // navigasi
    $$('#nav button').forEach(b => (b.onclick = () => this.go(b.dataset.v)));
    addEventListener('hashchange', () => this.go(location.hash.slice(1), false));

    // aksi
    $('#btn-refresh').onclick = () => this.loadAll();
    $('#btn-help').onclick = () => $('#help').showModal();
    $('#help').addEventListener('click', e => { if (e.target.id === 'help' || e.target.closest('[data-close]')) $('#help').close(); });
    $$('[data-retry]').forEach(b => (b.onclick = () => this.loadAll()));
    $('#btn-print').onclick = () => print();

    Kwh.init(); Amr.init(); KwhTua.init(); Lbkb.init(); GmKpi.init(); HarGardu.init(); WaReport.init(); Drill.init();
    const h = location.hash.slice(1);
    this.go(['kwh', 'amr', 'kwhtua', 'lbkb', 'gmkpi', 'hargardu'].includes(h) ? h : 'kwh', false);
    this.loadAll();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.stale()) this.loadAll(); });
    this.schedule();
  },

  setTheme(t, persist) {
    document.documentElement.dataset.theme = t;
    if (persist) localStorage.setItem('theme', t);
    $('#btn-theme').innerHTML = t === 'dark' ? '☀️<span>Terang</span>' : '🌙<span>Gelap</span>';
      if (window.Chart && Object.keys(Charts.inst).length) { Kwh.loaded && Kwh.render(); Amr.loaded && Amr.render(); KwhTua.loaded && KwhTua.render(); Lbkb.loaded && Lbkb.render(); GmKpi.loaded && GmKpi.render(); HarGardu.loaded && HarGardu.render(); }
  },

  go(v, push = true) {
    if (!['kwh', 'amr', 'kwhtua', 'lbkb', 'gmkpi', 'hargardu'].includes(v)) v = 'kwh';
    this.view = v;
    $$('#nav button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    $('#view-kwh').hidden = v !== 'kwh';
    $('#view-amr').hidden = v !== 'amr';
    $('#view-kwhtua').hidden = v !== 'kwhtua';
    $('#view-lbkb').hidden = v !== 'lbkb';
    $('#view-gmkpi').hidden = v !== 'gmkpi';
    $('#view-hargardu').hidden = v !== 'hargardu';
    if (push && location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
    const titles = { kwh: 'Monitoring kWh & MCB Gangguan', amr: 'Monitoring AMRisasi', kwhtua: 'Monitoring kWh Tua', lbkb: 'Monitoring LBKB', gmkpi: 'Monitoring Ganti Meter KPI', hargardu: 'Monitoring HarGardu & Validasi Potensial' };
    document.title = titles[v] + ' · UP3 Pekanbaru';
    if (v === 'kwhtua' && !KwhTua.loaded && !KwhTua.loading) this.loadKwhTua();
    if (v === 'gmkpi' && !GmKpi.loaded && !GmKpi.loading) this.loadGmKpi();
    if (v === 'hargardu' && !HarGardu.loaded && !HarGardu.loading) this.loadHarGardu();
    // grafik yang dibuat saat tampilan tersembunyi berukuran 0 -> gambar ulang setelah tampil
    requestAnimationFrame(() => { if (v === 'kwh' && Kwh.loaded) Kwh.render(); if (v === 'amr' && Amr.loaded) Amr.render(); if (v === 'kwhtua' && KwhTua.loaded) KwhTua.render(); if (v === 'lbkb' && Lbkb.loaded) Lbkb.render(); if (v === 'gmkpi' && GmKpi.loaded) GmKpi.render(); if (v === 'hargardu' && HarGardu.loaded) HarGardu.render(); });
    scrollTo({ top: 0 });
  },

  stale() { return !this.lastLoad || Date.now() - this.lastLoad > (CONFIG.refreshMinutes || 5) * 60000; },
  schedule() {
    clearInterval(this.timer);
    if (CONFIG.refreshMinutes > 0) this.timer = setInterval(() => { if (!document.hidden) this.loadAll(true); }, CONFIG.refreshMinutes * 60000);
  },

  async loadAll(silent = false) {
    if (this.busy) return;
    this.busy = true;
    document.body.classList.add('loading');
    $('#btn-refresh').disabled = true;
    this.status('loading', 'Memuat data…');
    const src = [];
    const run = async (name, fn) => {
      const panel = $('#err-' + name), wrap = $('#view-' + name);
      try { await fn(); panel.hidden = true; wrap.classList.remove('has-error'); }
      catch (e) {
        console.error(name, e);
        const isLoaded = { kwh: Kwh.loaded, amr: Amr.loaded, lbkb: Lbkb.loaded }[name];
        if (!isLoaded) { panel.hidden = false; wrap.classList.add('has-error'); }
        $('.err-msg', panel).textContent = e.message || String(e);
        src.push('error');
      }
    };
    // Tampilkan cache instan bila ada sambil mengambil data live terbaru
    const warm = async (name, tabs, fn) => {
      const cached = await Promise.all(tabs.map(t => Data.cached(name, t)));
      if (cached.every(Boolean)) { try { fn(cached); } catch {} }
    };
    if (!silent && !Kwh.loaded && !Amr.loaded && !Lbkb.loaded) {
      warm('kwh', ['gangguan', 'mon'], ([g, m]) => { if (!Kwh.loaded) { Kwh.load(g, m); this.stamp('kwh', g); } });
      warm('amr', ['rekap', 'kendala'], ([r, k]) => { if (!Amr.loaded) { Amr.load(r, k); this.stamp('amr', r); } });
      warm('lbkb', ['data'], ([d]) => { if (!Lbkb.loaded) { Lbkb.load(d); this.stamp('lbkb', d); } });
    }
    const full = async (g, t, res) => res.rows ? res : ((await Data.cached(g, t)) || Data.sheet(g, t));
    const jobs = {
      kwh: () => run('kwh', async () => {
        const [g, m] = await Promise.all([Data.sheet('kwh', 'gangguan', { skipIfSame: Kwh.loaded }), Data.sheet('kwh', 'mon', { skipIfSame: Kwh.loaded })]);
        if (!g.unchanged || !m.unchanged) {
          const [gFull, mFull] = await Promise.all([full('kwh', 'gangguan', g), full('kwh', 'mon', m)]);
          Kwh.load(gFull, mFull);
        }
        src.push(g.source, m.source); this.stamp('kwh', g);
      }),
      amr: () => run('amr', async () => {
        const [r, k] = await Promise.all([Data.sheet('amr', 'rekap', { skipIfSame: Amr.loaded }), Data.sheet('amr', 'kendala', { skipIfSame: Amr.loaded })]);
        if (!r.unchanged || !k.unchanged) {
          const [rFull, kFull] = await Promise.all([full('amr', 'rekap', r), full('amr', 'kendala', k)]);
          Amr.load(rFull, kFull);
        }
        src.push(r.source, k.source); this.stamp('amr', r);
      }),
      lbkb: () => run('lbkb', async () => {
        const d = await Data.sheet('lbkb', 'data', { skipIfSame: Lbkb.loaded });
        if (!d.unchanged && d.rows) Lbkb.load(d);
        src.push(d.source); this.stamp('lbkb', d);
      })
    };
    // Prioritaskan tab yang sedang dibuka agar cepat tampil
    if (jobs[this.view]) await jobs[this.view]();
    else if (this.view === 'kwhtua') await this.loadKwhTua(true).then(s => src.push(s));
    else if (this.view === 'gmkpi') await this.loadGmKpi(true).then(s => src.push(s));
    else if (this.view === 'hargardu') await this.loadHarGardu(true).then(s => src.push(s));

    const rest = Object.entries(jobs).filter(([k]) => k !== this.view).map(([, fn]) => fn());
    if (this.view !== 'kwhtua' && KwhTua.loaded) rest.push(this.loadKwhTua(true).then(s => src.push(s)));
    if (this.view !== 'gmkpi' && GmKpi.loaded) rest.push(this.loadGmKpi(true).then(s => src.push(s)));
    if (this.view !== 'hargardu' && HarGardu.loaded) rest.push(this.loadHarGardu(true).then(s => src.push(s)));
    await Promise.all(rest);

    this.lastLoad = Date.now();
    const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (src.includes('error')) this.status('err', 'Sebagian data gagal dimuat');
    else if (src.includes('snapshot') || src.includes('cache')) this.status('warn', 'Data cadangan (offline)');
    else this.status('ok', `Live · diperbarui ${t}`);
    document.body.classList.remove('loading');
    $('#btn-refresh').disabled = false;
    this.busy = false;
    if (!silent) this.prewarm();
  },

  /** Diam-diam simpan cache tab besar di latar belakang setelah tab aktif siap */
  prewarm() {
    if (this._warmed) return;
    this._warmed = true;
    setTimeout(async () => {
      const queue = [];
      if (!GmKpi.loaded) queue.push(['gmkpi', 'target'], ['gmkpi', 'data']);
      if (!KwhTua.loaded) queue.push(['kwhtua', 'valid'], ['kwhtua', 'ods']);
      if (!HarGardu.loaded) queue.push(['hargardu', 'master'], ['hargardu', 'hargardu'], ['hargardu', 'validasi']);
      for (const [g, t] of queue) {
        if (document.hidden) break;
        const c = await Data.cached(g, t);
        if (!c || Date.now() - c.at > 1800000) await Data.sheet(g, t, { parse: false }).catch(() => {});
      }
    }, 1500);
  },

  async loadKwhTua(fromAll = false) {
    if (KwhTua.loading) return;
    KwhTua.loading = true;
    const panel = $('#err-kwhtua'), wrap = $('#view-kwhtua');
    $('#asof-kwhtua').textContent = 'Mengunduh data kWh Tua (~76 rb baris)…';
    if (!fromAll) this.status('loading', 'Memuat kWh Tua…');
    if (!KwhTua.loaded) {
      const [co, cv] = await Promise.all([Data.cached('kwhtua', 'ods'), Data.cached('kwhtua', 'valid')]);
      if (co && cv && !KwhTua.loaded) {
        KwhTua.load(co, cv);
        panel.hidden = true; wrap.classList.remove('has-error');
        $('#asof-kwhtua').textContent = `Cache · ODS ${fmt(KwhTua.ods.length)} · menyegarkan…`;
      }
    }
    const full = async (g, t, res) => res.rows ? res : ((await Data.cached(g, t)) || Data.sheet(g, t));
    try {
      const [ods, val] = await Promise.all([Data.sheet('kwhtua', 'ods', { skipIfSame: KwhTua.loaded }), Data.sheet('kwhtua', 'valid', { skipIfSame: KwhTua.loaded })]);
      if (!ods.unchanged || !val.unchanged) {
        const [oF, vF] = await Promise.all([full('kwhtua', 'ods', ods), full('kwhtua', 'valid', val)]);
        KwhTua.load(oF, vF);
      }
      panel.hidden = true; wrap.classList.remove('has-error');
      const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      $('#asof-kwhtua').textContent = `Live · ODS ${fmt(KwhTua.ods.length)} · kWh Valid ${fmt(KwhTua.valid.length)}`;
      if (!fromAll) this.status('ok', `Live · diperbarui ${t}`);
      return 'live';
    } catch (e) {
      console.error('kwhtua', e);
      if (!KwhTua.loaded) { panel.hidden = false; wrap.classList.add('has-error'); }
      $('.err-msg', panel).textContent = e.message || String(e);
      if (!fromAll) this.status('err', 'Data kWh Tua gagal dimuat');
      return 'error';
    } finally { KwhTua.loading = false; }
  },

  async loadGmKpi(fromAll = false) {
    if (GmKpi.loading) return;
    GmKpi.loading = true;
    const panel = $('#err-gmkpi'), wrap = $('#view-gmkpi');
    $('#asof-gmkpi').textContent = 'Mengunduh data Ganti Meter KPI (~27 rb baris)…';
    if (!fromAll) this.status('loading', 'Memuat Ganti Meter KPI…');
    if (!GmKpi.loaded) {
      const [cd, ct] = await Promise.all([Data.cached('gmkpi', 'data'), Data.cached('gmkpi', 'target')]);
      if (cd && ct && !GmKpi.loaded) {
        GmKpi.load(cd, ct);
        panel.hidden = true; wrap.classList.remove('has-error');
        $('#asof-gmkpi').textContent = `Cache · ${fmt(GmKpi.rows.length)} baris · menyegarkan…`;
      }
    }
    const full = async (g, t, res) => res.rows ? res : ((await Data.cached(g, t)) || Data.sheet(g, t));
    try {
      const [d, tg] = await Promise.all([Data.sheet('gmkpi', 'data', { skipIfSame: GmKpi.loaded }), Data.sheet('gmkpi', 'target', { skipIfSame: GmKpi.loaded })]);
      if (!d.unchanged || !tg.unchanged) {
        const [dF, tgF] = await Promise.all([full('gmkpi', 'data', d), full('gmkpi', 'target', tg)]);
        GmKpi.load(dF, tgF);
      }
      panel.hidden = true; wrap.classList.remove('has-error');
      const last = GmKpi.rows.reduce((m, r) => (r.date > m ? r.date : m), new Date(0));
      const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      $('#asof-gmkpi').textContent = `Data terakhir: ${last.getTime() ? fmtDate(last) : '-'} · ${fmt(GmKpi.rows.length)} baris`;
      if (!fromAll) this.status('ok', `Live · diperbarui ${t}`);
      return 'live';
    } catch (e) {
      console.error('gmkpi', e);
      if (!GmKpi.loaded) { panel.hidden = false; wrap.classList.add('has-error'); }
      $('.err-msg', panel).textContent = e.message || String(e);
      if (!fromAll) this.status('err', 'Data Ganti Meter KPI gagal dimuat');
      return 'error';
    } finally { GmKpi.loading = false; }
  },

  async loadHarGardu(fromAll = false) {
    if (HarGardu.loading) return;
    HarGardu.loading = true;
    const panel = $('#err-hargardu'), wrap = $('#view-hargardu');
    $('#asof-hargardu').textContent = 'Mengunduh data HarGardu & Validasi…';
    if (!fromAll) this.status('loading', 'Memuat HarGardu & Validasi…');
    if (!HarGardu.loaded) {
      const [cm, ch, cv] = await Promise.all([Data.cached('hargardu', 'master'), Data.cached('hargardu', 'hargardu'), Data.cached('hargardu', 'validasi')]);
      if (cm && ch && cv && !HarGardu.loaded) {
        HarGardu.load(cm, ch, cv);
        panel.hidden = true; wrap.classList.remove('has-error');
        $('#asof-hargardu').textContent = `Cache · ${fmt(HarGardu.master.length)} master · menyegarkan…`;
      }
    }
    const full = async (g, t, res) => res.rows ? res : ((await Data.cached(g, t)) || Data.sheet(g, t));
    try {
      const [m, h, v] = await Promise.all([
        Data.sheet('hargardu', 'master', { skipIfSame: HarGardu.loaded }),
        Data.sheet('hargardu', 'hargardu', { skipIfSame: HarGardu.loaded }),
        Data.sheet('hargardu', 'validasi', { skipIfSame: HarGardu.loaded })
      ]);
      if (!m.unchanged || !h.unchanged || !v.unchanged) {
        const [mF, hF, vF] = await Promise.all([full('hargardu', 'master', m), full('hargardu', 'hargardu', h), full('hargardu', 'validasi', v)]);
        HarGardu.load(mF, hF, vF);
      }
      panel.hidden = true; wrap.classList.remove('has-error');
      const t = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      $('#asof-hargardu').textContent = `Master ${fmt(HarGardu.master.length)} · HarGardu ${fmt(HarGardu.hg.length)} · Validasi ${fmt(HarGardu.val.filter(x => x.done).length)}`;
      if (!fromAll) this.status('ok', `Live · diperbarui ${t}`);
      return 'live';
    } catch (e) {
      console.error('hargardu', e);
      if (!HarGardu.loaded) { panel.hidden = false; wrap.classList.add('has-error'); }
      $('.err-msg', panel).textContent = e.message || String(e);
      if (!fromAll) this.status('err', 'Data HarGardu & Validasi gagal dimuat');
      return 'error';
    } finally { HarGardu.loading = false; }
  },

  stamp(name, res) {
    if (name === 'lbkb') {
      const last = Lbkb.rows.reduce((m, r) => (r.blth > m ? r.blth : m), '');
      const lbl = last ? `${MON3[+last.slice(4, 6) - 1]} ${last.slice(0, 4)}` : '-';
      $('#asof-lbkb').textContent = `BLTH terakhir: ${lbl}${res.source === 'snapshot' ? ' · salinan cadangan ' + fmtDate(res.at) : ''}`;
      return;
    }
    const rows = name === 'kwh' ? Kwh.rows : Amr.rows;
    const last = rows.reduce((m, r) => (r.date > m ? r.date : m), new Date(0));
    $('#asof-' + name).textContent = `Data terakhir: ${last.getTime() ? fmtDate(last) : '-'}${res.source === 'snapshot' ? ' · salinan cadangan ' + fmtDate(res.at) : ''}`;
  },

  status(kind, text) { const el = $('#status'); el.className = 'chip ' + kind; el.textContent = text; }
};
addEventListener('DOMContentLoaded', () => App.init());
