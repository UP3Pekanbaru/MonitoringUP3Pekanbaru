/* =====================================================================
   VIEW: Monitoring kWh & MCB Gangguan
   ===================================================================== */
const Kwh = {
  rows: [], mon: { units: [], total: null }, loaded: false,
  state: { unit: '', year: '', month: '', kelompok: '', tindak: '', status: '' },
  tabs: {}, tableTab: 'pending', rekapMode: 'split', dailyMonth: '', ulpPatch: {},
  P1_VA: new Set([250, 450, 900, 1100, 1300, 1301, 2200, 3500, 4400, 5500, 7700, 11000]),
  needType(r) {
    const va = r.dayaVa || Data.parseDayaVa(r.daya);
    if (va > 53000) return '3_10';
    if (va > 0) return (this.P1_VA.has(va) || (va < 6600 && va !== 3900)) ? '1p' : '3_80';
    if (/^(B3|I3|P3|S3|T|C|L3)$/.test(r.tarif)) return '3_10';
    return 'unk';
  },

  KEL: { 'KWH METER': 'kWh Meter', 'MCB / MCCB': 'MCB / MCCB', 'KWH METER & MCB': 'kWh Meter & MCB', 'KABEL / SR': 'Kabel / SR', 'CT / VT': 'CT / VT' },
  TINDAK_COLOR: { 'SAMBUNG LANGSUNG': '#6366f1', 'PASANG DUMMY': '#f59e0b', 'LISTRIK NYALA': '#10b981', 'LISTRIK PADAM': '#ef4444' },
  kel(k) { return this.KEL[k] || Data.clean(k).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()); },
  tin(t) { return Data.clean(t).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()); },

  init() {
    this.tblPending = new DataTable($('#kwh-tbl-pending'), { filename: 'gangguan-belum-diganti', pageSize: 12, empty: 'Tidak ada gangguan yang belum diganti 🎉', columns: this.columns(true) });
    this.tblAll = new DataTable($('#kwh-tbl-all'), { filename: 'gangguan-semua', pageSize: 12, columns: this.columns(false) });
    $('#kwh-tabs').onclick = e => {
      const b = e.target.closest('button[data-t]'); if (!b) return;
      this.tableTab = b.dataset.t;
      $$('#kwh-tabs button').forEach(x => x.classList.toggle('active', x === b));
      $('#kwh-tbl-pending').hidden = this.tableTab === 'all';
      $('#kwh-tbl-all').hidden = this.tableTab !== 'all';
      if (this.tableTab === 'all') this.syncAllTable();
      else this.syncPendingTable();
    };
    $('#kwh-rekap-tabs').onclick = e => {
      const b = e.target.closest('button[data-m]'); if (!b) return;
      this.rekapMode = b.dataset.m;
      $$('#kwh-rekap-tabs button').forEach(x => x.classList.toggle('active', x === b));
      this.rekapUlp();
      this.rekapHarian();
    };
    $('#kwh-daily-month').onchange = e => {
      this.dailyMonth = e.target.value;
      this.rekapHarian();
    };
  },

  syncPendingTable() {
    const pend = this.filtered(true).filter(r => !r.done).sort((a, b) => (b.umur == null ? -1 : b.umur) - (a.umur == null ? -1 : a.umur));
    const view = this.tableTab === 'kwh' ? pend.filter(r => /KWH/.test(r.kelompok))
      : this.tableTab === 'mcb' ? pend.filter(r => /MCB/.test(r.kelompok)) : pend;
    this.tblPending.set(view);
  },

  syncAllTable() {
    if (!this._allDirty) return;
    this._allDirty = false;
    this.tblAll.set((this._allRows || []).slice().sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)));
  },

  columns(pending) {
    const cols = [
      { key: 'date', label: 'Tgl Lapor', text: r => fmtDate(r.date), sortVal: r => +r.date },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'kelompok', label: 'Gangguan', text: r => this.kel(r.kelompok) },
      { key: 'tindak', label: 'Tindak Lanjut', text: r => this.tin(r.tindak) },
      { key: 'petugas', label: 'Petugas' }
    ];
    if (pending) cols.push({ key: 'umur', label: 'Umur (hari)', cls: 'num', text: r => (r.umur == null ? '-' : r.umur), sortVal: r => (r.umur == null ? -1 : r.umur), html: r => (r.umur == null ? '<span class="muted">Tgl ?</span>' : badge(fmt(r.umur) + ' hari', r.umur > 30 ? 'bad' : r.umur > 7 ? 'warn' : 'ok')) });
    else cols.push({ key: 'done', label: 'Status', text: r => (r.done ? 'Sudah diganti' : 'Belum diganti'), html: r => badge(r.done ? 'Sudah diganti' : 'Belum diganti', r.done ? 'ok' : 'warn') });
    return cols;
  },

  detailColumns(pending) {
    return [
      { key: 'date', label: 'Tgl Lapor', text: r => fmtDate(r.date), sortVal: r => (r.date ? +r.date : 0) },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya' },
      { key: 'kelompok', label: 'Gangguan', text: r => this.kel(r.kelompok) },
      { key: 'tindak', label: 'Tindak Lanjut', text: r => this.tin(r.tindak) },
      { key: 'standAwal', label: 'Stand Awal' },
      { key: 'ket', label: 'Keterangan' },
      { key: 'petugas', label: 'Petugas' },
      { key: 'pdlRaw', label: 'Proses PDL', text: r => r.pdlRaw || r.pdl },
      pending
        ? { key: 'umur', label: 'Umur (hari)', cls: 'num', text: r => (r.umur == null ? '-' : r.umur), sortVal: r => (r.umur == null ? -1 : r.umur), html: r => (r.umur == null ? '<span class="muted">Tgl ?</span>' : badge(fmt(r.umur) + ' hari', r.umur > 30 ? 'bad' : r.umur > 7 ? 'warn' : 'ok')) }
        : { key: 'done', label: 'Status', text: r => (r.done ? 'Sudah diganti' : 'Belum diganti'), html: r => badge(r.done ? 'Sudah diganti' : 'Belum diganti', r.done ? 'ok' : 'warn') }
    ];
  },

  load(gangguan, mon) {
    this.rows = Data.parseGangguan(gangguan.rows);
    this.mon = Data.parseMon(mon.rows);
    this.applyUlpPatch();
    if (!this.loaded) {
      const years = uniq(this.rows, r => r.year).sort((a, b) => a - b);
      this.state.year = (years.length <= 1 && this.rows.some(r => r.year == null)) ? '' : String(years[years.length - 1] || '');
    }
    this.loaded = true;
    this.paintFilters();
    this.render();
    this.enrichDaya();
  },

  buildUlpPatch(tabRows) {
    const byIdPend = new Map(), byIdAll = new Map();
    for (const r of Data.parseGangguan(tabRows)) {
      if (!r.idpel || (!r.dayaVa && !r.tarif)) continue;
      const val = { daya: r.daya, dayaVa: r.dayaVa, tarif: r.tarif };
      if (!r.done && !byIdPend.has(r.idpel)) byIdPend.set(r.idpel, val);
      if (!byIdAll.has(r.idpel) || (!byIdAll.get(r.idpel).dayaVa && val.dayaVa)) byIdAll.set(r.idpel, val);
    }
    return { byIdPend, byIdAll };
  },

  applyUlpPatch() {
    const unitTabs = CONFIG.kwh?.ulpTabs || {};
    let changed = false;
    for (const r of this.rows) {
      if (r.dayaVa) continue;
      const tk = unitTabs[r.unit];
      const p = tk && this.ulpPatch[tk];
      if (!p) continue;
      const hit = (!r.done && p.byIdPend.get(r.idpel)) || p.byIdAll.get(r.idpel);
      if (hit && hit.dayaVa) {
        r.daya = hit.daya;
        r.dayaVa = hit.dayaVa;
        if (!r.tarif && hit.tarif) r.tarif = hit.tarif;
        changed = true;
      }
    }
    return changed;
  },

  /** Lengkapi daya yang terhapus oleh rumus QUERY tab UP3PKU (mis. teks "1.300 VA" di tab KOTIM) */
  async enrichDaya() {
    const unitTabs = CONFIG.kwh?.ulpTabs || {};
    const needUnits = uniq(this.rows.filter(r => !r.done && /KWH/.test(r.kelompok) && !r.dayaVa), r => r.unit);
    const keys = uniq(needUnits.map(u => unitTabs[u]).filter(k => k && CONFIG.kwh.tabs[k]));
    if (!keys.length) return;
    await Promise.all(keys.map(async k => {
      try {
        if (!this.ulpPatch[k]) {
          const c = await Data.cached('kwh', k);
          if (c?.rows) {
            this.ulpPatch[k] = this.buildUlpPatch(c.rows);
            if (this.applyUlpPatch()) this.render();
          }
        }
        const res = await Data.sheet('kwh', k, { skipIfSame: !!this.ulpPatch[k] });
        if (res && !res.unchanged && res.rows) {
          this.ulpPatch[k] = this.buildUlpPatch(res.rows);
          if (this.applyUlpPatch()) this.render();
        }
      } catch (e) { console.warn('[Kwh] enrichDaya', k, e.message); }
    }));
  },

  paintFilters() {
    const r = this.rows;
    buildFilters($('#kwh-filters'), [
      { key: 'unit', label: 'ULP', options: sortUnits(uniq(r, x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
      { key: 'year', label: 'Tahun', options: uniq(r, x => x.year).sort(), default: this.state.year },
      { key: 'month', label: 'Bulan', options: MONTHS.map((m, i) => ({ value: i, text: m })) },
      { key: 'kelompok', label: 'Jenis Gangguan', options: uniq(r, x => x.kelompok).sort().map(k => ({ value: k, text: this.kel(k) })) },
      { key: 'tindak', label: 'Tindak Lanjut', options: uniq(r, x => x.tindak).sort().map(k => ({ value: k, text: this.tin(k) })) },
      { key: 'status', label: 'Status', options: [{ value: 'done', text: 'Sudah diganti' }, { value: 'pending', text: 'Belum diganti' }] }
    ], this.state, () => this.render());
  },

  filtered(ignoreStatus = false) {
    const s = this.state;
    return this.rows.filter(r =>
      (!s.unit || r.unit === s.unit) && (!s.year || r.year == s.year) && (s.month === '' || r.month == s.month) &&
      (!s.kelompok || r.kelompok === s.kelompok) && (!s.tindak || r.tindak === s.tindak) &&
      (ignoreStatus || !s.status || (s.status === 'done' ? r.done : !r.done)));
  },

  periodLabel() {
    const s = this.state;
    if (s.month !== '' && s.year) return `${MONTHS[s.month]} ${s.year}`;
    if (s.month !== '') return MONTHS[s.month];
    return s.year ? `tahun ${s.year}` : 'seluruh periode';
  },

  people(r) { return Data.clean(r.petugas).split(/\s*(?:[\/&,+]| dan )\s*/i).map(x => Data.clean(x).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())).filter(Boolean); },

  agingStats(list) {
    const dated = list.filter(r => r.umur != null);
    if (!dated.length) return { count: list.length, max: 0, avg: 0, over7: 0 };
    const max = dated.reduce((m, r) => Math.max(m, r.umur), 0);
    const avg = dated.reduce((a, r) => a + r.umur, 0) / dated.length;
    const over7 = dated.filter(r => r.umur > 7).length;
    return { count: list.length, max, avg, over7 };
  },

  filteredForScope(ignoreStatus = false, ignoreUnit = false) {
    const s = this.state;
    return this.rows.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) && (!s.year || r.year == s.year) && (s.month === '' || r.month == s.month) &&
      (!s.kelompok || r.kelompok === s.kelompok) && (!s.tindak || r.tindak === s.tindak) &&
      (ignoreStatus || !s.status || (s.status === 'done' ? r.done : !r.done)));
  },

  render() {
    const rows = this.filtered(), pend = rows.filter(r => !r.done), done = rows.length - pend.length;
    const cnt = k => rows.filter(r => r.tindak === k).length;
    const mcb = rows.filter(r => /MCB/.test(r.kelompok)).length;
    const oldest = pend.reduce((m, r) => (r.umur != null ? Math.max(m, r.umur) : m), 0);
    const over7 = pend.filter(r => r.umur != null && r.umur > 7).length;
    const allPend = this.filtered(true).filter(r => !r.done);
    const ageKwh = this.agingStats(allPend.filter(r => /KWH/.test(r.kelompok)));
    const ageMcb = this.agingStats(allPend.filter(r => /MCB/.test(r.kelompok)));
    const dummySum = this.mon.units.reduce((a, u) => a + u.jumlah, 0);
    const dummyUnit = this.state.unit ? this.mon.units.find(u => u.unit === this.state.unit) : null;
    const dummyStok = dummyUnit ? dummyUnit.jumlah : (dummySum || (this.mon.total ? this.mon.total.jumlah : 0));
    const dummyTerpasang = this.rows.filter(r => (!this.state.unit || r.unit === this.state.unit) && !r.done && r.tindak === 'PASANG DUMMY').length;
    const dummySisa = dummyStok - dummyTerpasang;

    renderKpis($('#kwh-kpis'), [
      { icon: 'doc', label: 'Total Laporan Gangguan', value: fmt(rows.length), sub: this.periodLabel(), tone: 'indigo', hint: 'Jumlah laporan gangguan kWh meter / MCB pada periode terpilih' },
      { icon: 'check', label: 'Sudah Diganti', value: fmt(done), sub: `${fmt1(pct(done, rows.length))}% terselesaikan`, tone: 'green', bar: pct(done, rows.length), hint: 'Meter/MCB sudah diganti petugas' },
      { icon: 'clock', label: 'Belum Diganti', value: fmt(pend.length), sub: pend.length ? `Terlama ${fmt(oldest)} hari · ${fmt(over7)} lewat 7 hari` : 'Tidak ada tunggakan', tone: pend.length ? 'amber' : 'green', hint: 'Pelanggan yang masih menunggu penggantian meter/MCB' },
      { icon: 'clock', label: 'Umur Gangguan kWh', value: ageKwh.count ? `${fmt(ageKwh.max)} hari` : '0 hari', sub: ageKwh.count ? `${fmt(ageKwh.count)} belum · rata-rata ${fmt1(ageKwh.avg)} hr · >7 hr: ${fmt(ageKwh.over7)}` : 'Tidak ada tunggakan kWh', tone: ageKwh.max > 30 ? 'rose' : ageKwh.count ? 'amber' : 'green', hint: 'Umur terlama gangguan kWh meter yang belum diganti' },
      { icon: 'clock', label: 'Umur Gangguan MCB/MCCB', value: ageMcb.count ? `${fmt(ageMcb.max)} hari` : '0 hari', sub: ageMcb.count ? `${fmt(ageMcb.count)} belum · rata-rata ${fmt1(ageMcb.avg)} hr · >7 hr: ${fmt(ageMcb.over7)}` : 'Tidak ada tunggakan MCB', tone: ageMcb.max > 30 ? 'rose' : ageMcb.count ? 'amber' : 'green', hint: 'Umur terlama gangguan MCB / MCCB yang belum diganti' },
      { icon: 'plug', label: 'Pasang Dummy', value: fmt(cnt('PASANG DUMMY')), sub: `${fmt1(pct(cnt('PASANG DUMMY'), rows.length))}% dari laporan`, tone: 'cyan', hint: 'Meter dummy dipasang sementara agar pelanggan tetap menyala' },
      { icon: 'bolt', label: 'Sambung Langsung', value: fmt(cnt('SAMBUNG LANGSUNG')), sub: `${fmt1(pct(cnt('SAMBUNG LANGSUNG'), rows.length))}% dari laporan`, tone: 'violet', hint: 'Pelanggan disambung langsung sementara menunggu meter pengganti' },
      { icon: 'alert', label: 'Gangguan MCB / MCCB', value: fmt(mcb), sub: `${fmt1(pct(mcb, rows.length))}% dari laporan`, tone: 'rose', hint: 'Laporan yang melibatkan pembatas daya MCB / MCCB' },
      { icon: 'box', label: 'Sisa Meter Dummy', value: fmt(dummySisa), sub: `${fmt(dummyTerpasang)} terpasang dari ${fmt(dummyStok)} stok${this.state.unit ? '' : ' (UP3)'}`, tone: dummySisa < 0 ? 'rose' : 'slate', bar: dummyStok ? Math.max(0, pct(dummySisa, dummyStok)) : 0, hint: 'Stok meter dummy dikurangi meter dummy yang masih terpasang (belum diganti)' }
    ]);

    this.insight(rows, pend, done, oldest, over7);
    this.rekapUlp();
    this.rekapHarian();
    this.charts(rows, pend);

    const pendAll = this.filtered(true).filter(r => !r.done);
    this._allRows = rows;
    this._allDirty = true;
    if (this.tableTab === 'all') this.syncAllTable();
    else this.syncPendingTable();
    $('#kwh-pending-n').textContent = fmt(pendAll.length);
    $('#kwh-pending-kwh-n').textContent = fmt(pendAll.filter(r => /KWH/.test(r.kelompok)).length);
    $('#kwh-pending-mcb-n').textContent = fmt(pendAll.filter(r => /MCB/.test(r.kelompok)).length);
  },

  insight(rows, pend, done, oldest, over7) {
    const el = $('#kwh-insight');
    if (!rows.length) { el.innerHTML = '<b>Tidak ada data</b> untuk kombinasi filter ini. Coba ubah filter atau klik “Atur ulang”.'; return; }
    const topUnit = topN(countBy(rows, r => r.unit), 1)[0];
    const ppl = new Map(); rows.forEach(r => this.people(r).forEach(p => ppl.set(p, (ppl.get(p) || 0) + 1)));
    const topP = topN(ppl, 1)[0];
    const parts = [
      `Pada <b>${esc(this.periodLabel())}</b> tercatat <b>${fmt(rows.length)}</b> laporan gangguan. <b>${fmt(done)}</b> (${fmt1(pct(done, rows.length))}%) sudah diganti`,
      pend.length ? `dan <b class="warn">${fmt(pend.length)}</b> masih menunggu penggantian — yang terlama sudah <b class="warn">${fmt(oldest)} hari</b>${over7 ? `, ${fmt(over7)} di antaranya lewat 7 hari dan perlu diprioritaskan` : ''}.` : 'dan <b class="ok">tidak ada tunggakan</b>.',
      topUnit ? ` ULP dengan laporan terbanyak: <b>${esc(Data.shortUnit(topUnit[0]))}</b> (${fmt(topUnit[1])}).` : '',
      topP ? ` Petugas paling banyak menangani: <b>${esc(topP[0])}</b> (${fmt(topP[1])}).` : ''
    ];
    el.innerHTML = parts.join(' ');
  },

  openDrill(title, list, filename = 'rincian-gangguan', pending = false) {
    Drill.open({ title, filename, columns: this.detailColumns(pending), rows: list.slice().sort((a, b) => (pending ? (b.umur ?? -1) - (a.umur ?? -1) : (b.date ? +b.date : 0) - (a.date ? +a.date : 0))) });
  },

  charts(rows, pend) {
    const s = this.state;
    // 1) Tren (abaikan baris tanpa tanggal)
    const dated = rows.filter(r => r.date);
    const tindaks = uniq(dated, r => r.tindak).sort();
    let keys, labels, keyOf;
    if (s.month !== '' && s.year) {
      const n = new Date(+s.year, +s.month + 1, 0).getDate();
      keys = Array.from({ length: n }, (_, i) => i + 1); labels = keys.map(String); keyOf = r => r.day;
      $('#kwh-trend-title').textContent = `Tren Harian — ${MONTHS[s.month]} ${s.year}`;
    } else {
      const set = new Set(dated.map(r => r.year * 12 + r.month));
      keys = [...set].sort((a, b) => a - b); labels = keys.map(k => `${MON3[k % 12]} ${String(Math.floor(k / 12)).slice(2)}`); keyOf = r => r.year * 12 + r.month;
      $('#kwh-trend-title').textContent = 'Tren Laporan Gangguan per Bulan';
    }
    const mTrend = new Map(), mUnit = new Map();
    for (const r of dated) { const k = keyOf(r) + '|' + r.tindak; mTrend.set(k, (mTrend.get(k) || 0) + 1); }
    for (const r of rows) { const k = r.unit + '|' + (r.done ? 1 : 0); mUnit.set(k, (mUnit.get(k) || 0) + 1); }

    Charts.draw('c-kwh-trend', barCfg({
      labels, stacked: true,
      datasets: tindaks.map((t, i) => ({ label: this.tin(t), color: this.TINDAK_COLOR[t] || PALETTE[(i + 4) % PALETTE.length], data: keys.map(k => mTrend.get(k + '|' + t) || 0) }))
    }), !dated.length, (idx, dsIdx) => {
      const t = tindaks[dsIdx], k = keys[idx];
      this.openDrill(`${this.tin(t)} (${labels[idx]})`, dated.filter(r => r.tindak === t && keyOf(r) === k), 'gangguan-tren');
    });

    // 2) Jenis gangguan
    const kel = [...countBy(rows, r => r.kelompok).entries()].sort((a, b) => b[1] - a[1]);
    Charts.draw('c-kwh-kelompok', doughnutCfg(kel.map(k => this.kel(k[0])), kel.map(k => k[1])), !rows.length, idx => {
      const k = kel[idx][0];
      this.openDrill(`Gangguan ${this.kel(k)}`, rows.filter(r => r.kelompok === k), 'gangguan-jenis');
    });

    // 3) Status penyelesaian
    Charts.draw('c-kwh-status', doughnutCfg(['Sudah diganti', 'Belum diganti'], [rows.length - pend.length, pend.length], [COLOR.ok, COLOR.warn]), !rows.length, idx => {
      const done = idx === 0;
      this.openDrill(done ? 'Sudah Diganti' : 'Belum Diganti', rows.filter(r => r.done === done), done ? 'sudah-diganti' : 'belum-diganti');
    });

    // 4) Per ULP
    const units = sortUnits(uniq(rows, r => r.unit));
    Charts.draw('c-kwh-unit', barCfg({
      labels: units.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: [
        { label: 'Sudah diganti', color: COLOR.ok, data: units.map(u => mUnit.get(u + '|1') || 0) },
        { label: 'Belum diganti', color: COLOR.warn, data: units.map(u => mUnit.get(u + '|0') || 0) }
      ]
    }), !rows.length, (idx, dsIdx) => {
      const u = units[idx], done = dsIdx === 0;
      this.openDrill(`${Data.shortUnit(u)} — ${done ? 'Sudah diganti' : 'Belum diganti'}`, rows.filter(r => r.unit === u && r.done === done), 'gangguan-ulp', !done);
    });

    // 5) Petugas
    const ppl = new Map(); rows.forEach(r => this.people(r).forEach(p => ppl.set(p, (ppl.get(p) || 0) + 1)));
    const tp = topN(ppl, 10);
    Charts.draw('c-kwh-petugas', barCfg({ labels: tp.map(x => x[0]), horizontal: true, datasets: [{ label: 'Jumlah penugasan', color: COLOR.info, data: tp.map(x => x[1]) }] }), !tp.length, idx => {
      const p = tp[idx][0];
      this.openDrill(`Petugas: ${p}`, rows.filter(r => this.people(r).includes(p)), 'gangguan-petugas');
    });

    // 6) Aging backlog dipisah kWh Meter dan MCB/MCCB
    const B = [['0–3 hari', 0, 3, '#10b981'], ['4–6 hari', 4, 6, '#84cc16'], ['7–30 hari', 7, 30, '#f59e0b'], ['31–90 hari', 31, 90, '#f97316'], ['> 90 hari', 91, 1e9, '#ef4444']];
    const filtPend = this.filtered(true).filter(r => !r.done);
    const drawAging = (canvasId, hintId, label, list) => {
      const st = this.agingStats(list);
      $(hintId).textContent = st.count ? `${fmt(st.count)} belum diganti · terlama ${fmt(st.max)} hari · rata-rata ${fmt1(st.avg)} hari` : 'Tidak ada tunggakan';
      Charts.draw(canvasId, barCfg({ labels: B.map(b => b[0]), datasets: [{ label: 'Belum diganti', backgroundColor: B.map(b => b[3]), data: B.map(b => list.filter(r => r.umur != null && r.umur >= b[1] && r.umur <= b[2]).length) }] }), !list.filter(r => r.umur != null).length, idx => {
        const b = B[idx];
        this.openDrill(`Umur Gangguan ${label}: ${b[0]}`, list.filter(r => r.umur != null && r.umur >= b[1] && r.umur <= b[2]), `umur-${label.toLowerCase()}`, true);
      });
    };
    drawAging('c-kwh-aging-kwh', '#kwh-aging-kwh-hint', 'kWh Meter', filtPend.filter(r => /KWH/.test(r.kelompok)));
    drawAging('c-kwh-aging-mcb', '#kwh-aging-mcb-hint', 'MCB / MCCB', filtPend.filter(r => /MCB/.test(r.kelompok)));
  },

  rekapUlp() {
    const el = $('#kwh-rekap-ulp');
    const scoped = this.filteredForScope(false, true);
    const unitList = this.mon.units.map(u => ({ kode: u.kode, unit: u.unit, stok: u.jumlah }));
    uniq(scoped, r => r.unit).forEach(u => {
      if (!unitList.some(x => x.unit === u)) unitList.push({ kode: UNIT_KODE[u] || '', unit: u, stok: 0 });
    });

    const calc = (u, list, allRows, stok) => {
      const lap = list.length;
      let dummy = 0, langsung = 0, padam = 0, lain = 0;
      let sudah = 0, u3 = 0, u46 = 0, u7 = 0, need1p = 0, need3_80 = 0, need3_10 = 0, needUnk = 0;
      let pdlS = 0, pdlB = 0, pdlT = 0;
      for (const r of list) {
        if (r.tindak === 'PASANG DUMMY') dummy++;
        else if (r.tindak === 'SAMBUNG LANGSUNG') langsung++;
        else if (/PADAM/.test(r.tindak)) padam++;
        else lain++;
        if (r.done) {
          sudah++;
          if (r.pdl === 'SUDAH') pdlS++;
          else if (r.pdl === 'TIDAK PERLU') pdlT++;
          else pdlB++;
        } else {
          if (r.umur != null) {
            if (r.umur <= 3) u3++;
            else if (r.umur <= 6) u46++;
            else u7++;
          }
          if (/KWH/.test(r.kelompok)) {
            const nt = this.needType(r);
            if (nt === '1p') need1p++;
            else if (nt === '3_80') need3_80++;
            else if (nt === '3_10') need3_10++;
            else needUnk++;
          }
        }
      }
      const belum = lap - sudah;
      const terpasang = allRows.filter(r => !r.done && r.tindak === 'PASANG DUMMY').length;
      return { kode: u.kode, unit: u.unit, lap, dummy, langsung, padam, lain, sudah, pct: pct(sudah, lap), u3, u46, u7, belum, need1p, need3_80, need3_10, needUnk, pdlS, pdlB, pdlT, stok, terpasang, sisa: stok - terpasang };
    };

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted" data-col="${col}">-</td>`);
    const pctPill = (p, lap) => {
      if (!lap) return '<td class="num muted" data-col="sudah">-</td>';
      const tone = p >= 99.5 ? 'ok' : p >= 80 ? 'warn' : 'bad';
      return `<td class="num" data-col="sudah"><span class="badge ${tone}">${fmt1(p)}%</span></td>`;
    };

    const buildTable = (secId, title, subset, showMeter) => {
      const rows = unitList.map(u => calc(
        u,
        subset.filter(r => r.unit === u.unit),
        this.rows.filter(r => r.unit === u.unit),
        u.stok
      ));
      const sumKeys = ['lap','dummy','langsung','padam','lain','sudah','u3','u46','u7','belum','need1p','need3_80','need3_10','needUnk','pdlS','pdlB','pdlT','stok','terpasang'];
      const tot = rows.reduce((a, r) => {
        for (const k of sumKeys) a[k] += r[k];
        return a;
      }, Object.fromEntries(sumKeys.map(k => [k, 0])));
      tot.pct = pct(tot.sudah, tot.lap);
      tot.sisa = tot.stok - tot.terpasang;

      const renderRow = (r, isTot) => `
        <tr class="${isTot ? 'tot click' : 'click'} ${!isTot && this.state.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
          <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${esc(r.kode)} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
          <td class="num sep" data-col="lap"><b>${r.lap ? fmt(r.lap) : '-'}</b></td>
          ${dash(r.dummy, 'dummy', 'sep')}${dash(r.langsung, 'langsung')}${dash(r.padam, 'padam')}${dash(r.lain, 'lain')}
          ${dash(r.sudah, 'sudah', 'sep')}${pctPill(r.pct, r.lap)}
          ${dash(r.u3, 'u3', 'sep')}${dash(r.u46, 'u46')}${dash(r.u7, 'u7', 'bad-txt')}<td class="num" data-col="belum"><b>${r.belum ? fmt(r.belum) : '<span class="muted">-</span>'}</b></td>
          ${showMeter ? `${dash(r.need1p, 'need1p', 'sep')}${dash(r.need3_80, 'need3_80')}${dash(r.need3_10, 'need3_10')}${dash(r.needUnk, 'needUnk')}` : ''}
          ${dash(r.pdlS, 'pdlS', 'sep')}${dash(r.pdlB, 'pdlB')}${dash(r.pdlT, 'pdlT')}
          ${showMeter ? `<td class="num sep">${r.stok ? fmt(r.stok) : '<span class="muted">-</span>'}</td>${dash(r.terpasang, 'terpasang')}<td class="num ${r.sisa < 0 ? 'bad-txt' : ''}" data-col="terpasang">${r.sisa || r.stok ? fmt(r.sisa) : '<span class="muted">-</span>'}</td>` : ''}
        </tr>`;

      return `<section data-sec="${secId}">
        ${title ? `<div class="rekap-sec-head"><b>${title}</b><span class="hint">${fmt(tot.lap)} laporan · ${fmt(tot.belum)} belum diganti${showMeter ? ` · kWh: 1P ${fmt(tot.need1p)}, 3P 5/80A ${fmt(tot.need3_80)}, 3P 5/10A ${fmt(tot.need3_10)}` : ''}</span></div>` : ''}
        <div class="tbl-wrap"><table class="rekap-tbl">
          <thead>
            <tr>
              <th rowspan="2">ULP</th>
              <th rowspan="2" class="num sep">LAPORAN</th>
              <th colspan="4" class="grp sep">TINDAK LANJUT</th>
              <th colspan="2" class="grp sep">SUDAH DIGANTI</th>
              <th colspan="4" class="grp sep">BELUM DIGANTI</th>
              ${showMeter ? '<th colspan="4" class="grp sep">KEBUTUHAN KWH (BELUM GANTI)</th>' : ''}
              <th colspan="3" class="grp sep">PDL (SUDAH GANTI)</th>
              ${showMeter ? '<th colspan="3" class="grp sep">METER DUMMY</th>' : ''}
            </tr>
            <tr>
              <th class="num sep">PASANG<br>DUMMY</th><th class="num">SAMBUNG<br>LANGSUNG</th><th class="num">PADAM</th><th class="num">LAINNYA</th>
              <th class="num sep">JML</th><th class="num">%</th>
              <th class="num sep">≤ 3 HR</th><th class="num">4–6 HR</th><th class="num">≥ 7 HR</th><th class="num">TOTAL</th>
              ${showMeter ? '<th class="num sep">1<br>PHASA</th><th class="num">3P<br>5/80A</th><th class="num" title="Daya di atas 53 kVA">3P 5/10A<br>(&gt;53KVA)</th><th class="num" title="Daya/Tarif belum terisi di sheet">DAYA<br>?</th>' : ''}
              <th class="num sep">SUDAH</th><th class="num">BELUM</th><th class="num">TIDAK<br>PERLU</th>
              ${showMeter ? '<th class="num sep">STOK</th><th class="num" title="Meter dummy masih terpasang (belum diganti)">TERPASANG</th><th class="num">SISA</th>' : ''}
            </tr>
          </thead>
          <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
        </table></div>
      </section>`;
    };

    const subsets = {
      kwh: { label: 'kWh Meter', rows: scoped.filter(r => /KWH/.test(r.kelompok)) },
      mcb: { label: 'MCB / MCCB', rows: scoped.filter(r => /MCB/.test(r.kelompok)) },
      all: { label: 'Semua Gangguan', rows: scoped }
    };
    if (this.rekapMode === 'split') {
      el.innerHTML = `<div class="rekap-stack">
        ${buildTable('kwh', '⚡ Gangguan kWh Meter', subsets.kwh.rows, true)}
        ${buildTable('mcb', '🔌 Gangguan MCB / MCCB', subsets.mcb.rows, false)}
      </div>`;
    } else {
      el.innerHTML = buildTable('all', '', subsets.all.rows, true);
    }

    const COL_TEST = {
      lap: { name: 'Semua Laporan', fn: () => true },
      dummy: { name: 'Pasang Dummy', fn: r => r.tindak === 'PASANG DUMMY' },
      langsung: { name: 'Sambung Langsung', fn: r => r.tindak === 'SAMBUNG LANGSUNG' },
      padam: { name: 'Padam', fn: r => /PADAM/.test(r.tindak) },
      lain: { name: 'Tindak Lanjut Lainnya', fn: r => r.tindak !== 'PASANG DUMMY' && r.tindak !== 'SAMBUNG LANGSUNG' && !/PADAM/.test(r.tindak) },
      sudah: { name: 'Sudah Diganti', fn: r => r.done },
      u3: { name: 'Belum Diganti ≤ 3 Hari', fn: r => !r.done && r.umur != null && r.umur <= 3, pend: true },
      u46: { name: 'Belum Diganti 4–6 Hari', fn: r => !r.done && r.umur != null && r.umur >= 4 && r.umur <= 6, pend: true },
      u7: { name: 'Belum Diganti ≥ 7 Hari', fn: r => !r.done && r.umur != null && r.umur >= 7, pend: true },
      belum: { name: 'Total Belum Diganti', fn: r => !r.done, pend: true },
      need1p: { name: 'Kebutuhan kWh 1 Phasa (Belum Ganti)', fn: r => !r.done && /KWH/.test(r.kelompok) && this.needType(r) === '1p', pend: true },
      need3_80: { name: 'Kebutuhan kWh 3 Phasa 5/80A (Belum Ganti)', fn: r => !r.done && /KWH/.test(r.kelompok) && this.needType(r) === '3_80', pend: true },
      need3_10: { name: 'Kebutuhan kWh 3 Phasa 5/10A >53 kVA (Belum Ganti)', fn: r => !r.done && /KWH/.test(r.kelompok) && this.needType(r) === '3_10', pend: true },
      needUnk: { name: 'Belum Ganti kWh Meter (Daya Belum Diisi)', fn: r => !r.done && /KWH/.test(r.kelompok) && this.needType(r) === 'unk', pend: true },
      pdlS: { name: 'PDL Sudah', fn: r => r.done && r.pdl === 'SUDAH' },
      pdlB: { name: 'PDL Belum', fn: r => r.done && r.pdl === 'BELUM' },
      pdlT: { name: 'PDL Tidak Perlu', fn: r => r.done && r.pdl === 'TIDAK PERLU' }
    };

    el.querySelectorAll('section[data-sec]').forEach(sec => {
      const info = subsets[sec.dataset.sec];
      bindRekapEvents(sec, u => {
        this.state.unit = !u || this.state.unit === u ? '' : u;
        const sel = $('#kwh-filters select[data-k="unit"]');
        if (sel) sel.value = this.state.unit;
        this.render();
      }, (u, col) => {
        const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
        if (col === 'terpasang') {
          const list = this.rows.filter(r => (!u || r.unit === u) && !r.done && r.tindak === 'PASANG DUMMY');
          this.openDrill(`Meter Dummy Terpasang — ${uLabel}`, list, 'dummy-terpasang', true);
          return;
        }
        const spec = COL_TEST[col]; if (!spec) return;
        const list = info.rows.filter(r => (!u || r.unit === u) && spec.fn(r));
        this.openDrill(`${spec.name} (${info.label}) — ${uLabel}`, list, `rekap-${col}`, !!spec.pend);
      });
    });
  },

  rekapHarian() {
    const el = $('#kwh-rekap-daily'), sel = $('#kwh-daily-month'), s = this.state;
    const base = this.rows.filter(r =>
      (!s.year || r.year == s.year) && (!s.kelompok || r.kelompok === s.kelompok) &&
      (!s.tindak || r.tindak === s.tindak) &&
      (!s.status || (s.status === 'done' ? r.done : !r.done)) &&
      r.day >= 1 && r.day <= 31 && r.month != null);

    const availMonths = uniq(base, r => r.month).map(Number).sort((a, b) => a - b);
    const latestMo = availMonths.length ? availMonths[availMonths.length - 1] : null;
    if (s.month !== '') {
      this.dailyMonth = String(s.month);
    } else if (this.dailyMonth !== 'all' && (this.dailyMonth === '' || (availMonths.length && !availMonths.includes(+this.dailyMonth)))) {
      this.dailyMonth = latestMo != null ? String(latestMo) : 'all';
    }

    const opts = [{ v: 'all', t: 'Semua Bulan (Akumulasi Tgl 1–31)' }]
      .concat(MONTHS.map((m, i) => ({ v: String(i), t: `${m}${s.year ? ' ' + s.year : ''}` })));
    sel.innerHTML = opts.map(o => `<option value="${o.v}" ${this.dailyMonth === o.v ? 'selected' : ''}>${esc(o.t)}</option>`).join('');
    sel.disabled = s.month !== '';

    const activeMo = this.dailyMonth === 'all' ? null : +this.dailyMonth;
    const periodTxt = activeMo != null ? `${MONTHS[activeMo]}${s.year ? ' ' + s.year : ''}` : `Semua Bulan${s.year ? ' ' + s.year : ''}`;
    $('#kwh-daily-title').textContent = `Rekap Harian per ULP (Tgl 1–31) — ${periodTxt}`;

    const scoped = activeMo == null ? base : base.filter(r => r.month === activeMo);
    const unitList = this.mon.units.map(u => ({ kode: u.kode, unit: u.unit }));
    uniq(scoped, r => r.unit).forEach(u => {
      if (!unitList.some(x => x.unit === u)) unitList.push({ kode: UNIT_KODE[u] || '', unit: u });
    });
    const days = Array.from({ length: 31 }, (_, i) => i + 1);

    const buildDaily = (secId, title, subset, rgb) => {
      const m = new Map(), uSum = new Map(), dSum = new Array(32).fill(0);
      let grand = 0;
      for (const r of subset) {
        m.set(r.unit + '|' + r.day, (m.get(r.unit + '|' + r.day) || 0) + 1);
        uSum.set(r.unit, (uSum.get(r.unit) || 0) + 1);
        dSum[r.day]++;
        grand++;
      }
      let maxCell = 1;
      for (const v of m.values()) if (v > maxCell) maxCell = v;

      const cell = (v, d) => v
        ? `<td class="hv" data-col="${d}" title="Tgl ${d}: ${fmt(v)} laporan (klik 2× untuk rincian)" style="background:rgba(${rgb},${(0.12 + 0.78 * v / maxCell).toFixed(2)});color:${v / maxCell > 0.5 ? '#fff' : 'inherit'}">${fmt(v)}</td>`
        : `<td class="hv z" data-col="${d}">·</td>`;

      return `<section data-sec="${secId}">
        ${title ? `<div class="rekap-sec-head"><b>${title}</b><span class="hint">${fmt(grand)} laporan bertanggal · ${periodTxt}</span></div>` : ''}
        <div class="tbl-wrap"><table class="heat daily">
          <thead><tr><th>ULP</th>${days.map(d => `<th class="num">${d}</th>`).join('')}<th class="num tot">JML</th></tr></thead>
          <tbody>
            ${unitList.map(u => {
              const totU = uSum.get(u.unit) || 0;
              return `<tr class="click ${this.state.unit === u.unit ? 'sel' : ''}" data-u="${esc(u.unit)}">
                <th>${u.kode ? `<span class="muted">${esc(u.kode)} · </span>` : ''}${esc(Data.shortUnit(u.unit))}</th>
                ${days.map(d => cell(m.get(u.unit + '|' + d) || 0, d)).join('')}
                <td class="num tot" data-col="total">${totU ? fmt(totU) : '-'}</td>
              </tr>`;
            }).join('')}
            <tr class="tot click" data-u="">
              <th>UP3 PEKANBARU</th>
              ${days.map(d => `<td class="num" data-col="${d}">${dSum[d] ? fmt(dSum[d]) : '·'}</td>`).join('')}
              <td class="num tot" data-col="total">${fmt(grand)}</td>
            </tr>
          </tbody>
        </table></div>
      </section>`;
    };

    const subs = {
      kwh: { label: 'kWh Meter', rows: scoped.filter(r => /KWH/.test(r.kelompok)), rgb: '99,102,241' },
      mcb: { label: 'MCB / MCCB', rows: scoped.filter(r => /MCB/.test(r.kelompok)), rgb: '245,158,11' },
      all: { label: 'Semua Gangguan', rows: scoped, rgb: '99,102,241' }
    };

    if (this.rekapMode === 'split') {
      el.innerHTML = `<div class="rekap-stack">
        ${buildDaily('kwh', '⚡ Harian Gangguan kWh Meter', subs.kwh.rows, subs.kwh.rgb)}
        ${buildDaily('mcb', '🔌 Harian Gangguan MCB / MCCB', subs.mcb.rows, subs.mcb.rgb)}
      </div>`;
    } else {
      el.innerHTML = buildDaily('all', '', subs.all.rows, subs.all.rgb);
    }

    el.querySelectorAll('section[data-sec]').forEach(sec => {
      const info = subs[sec.dataset.sec];
      bindRekapEvents(sec, u => {
        this.state.unit = !u || this.state.unit === u ? '' : u;
        const unitSel = $('#kwh-filters select[data-k="unit"]');
        if (unitSel) unitSel.value = this.state.unit;
        this.render();
      }, (u, col) => {
        const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
        const d = col === 'total' ? null : +col;
        const list = info.rows.filter(r => (!u || r.unit === u) && (!d || r.day === d));
        const tglTxt = d ? `Tgl ${d} ${periodTxt}` : periodTxt;
        this.openDrill(`Harian ${info.label} — ${uLabel} (${tglTxt})`, list, `harian-${sec.dataset.sec}-${d || 'all'}`);
      });
    });
  }
};
