/* =====================================================================
   VIEW: Monitoring HarGardu & Validasi Pelanggan Potensial
   Lazy-load saat tab dibuka + peta GPS interaktif Leaflet
   ===================================================================== */
const HarGardu = {
  master: [], hg: [], val: [], loaded: false, loading: false,
  state: { unit: '', year: '', tarif: '', status: '' },
  tableTab: 'master', mapLayer: 'all', mapQuery: '',
  map: null, layerGrp: null, markerById: new Map(), lastBounds: null, leafletPromise: null,
  FREQS: [1, 2, 3, 4, 5, 6, 7, 8, 9],

  init() {
    this.tblMaster = new DataTable($('#hg-tbl-master'), { filename: 'master-hargardu-validasi', pageSize: 15, columns: this.masterColumns() });
    this.tblNeverHg = new DataTable($('#hg-tbl-never-hg'), { filename: 'belum-pernah-hargardu', pageSize: 15, empty: 'Seluruh pelanggan master sudah pernah HarGardu 🎉', columns: this.masterColumns() });
    this.tblNeverVal = new DataTable($('#hg-tbl-never-val'), { filename: 'belum-validasi-potensial', pageSize: 15, empty: 'Seluruh pelanggan master sudah divalidasi 🎉', columns: this.masterColumns() });
    this.tblHg = new DataTable($('#hg-tbl-hg'), { filename: 'riwayat-hargardu', pageSize: 15, columns: this.hgColumns() });
    this.tblVal = new DataTable($('#hg-tbl-val'), { filename: 'riwayat-validasi-potensial', pageSize: 15, columns: this.valColumns() });

    $('#hg-tabs').onclick = e => {
      const b = e.target.closest('button[data-t]'); if (!b) return;
      this.tableTab = b.dataset.t;
      $$('#hg-tabs button').forEach(x => x.classList.toggle('active', x === b));
      $('#hg-tbl-master').hidden = this.tableTab !== 'master';
      $('#hg-tbl-never-hg').hidden = this.tableTab !== 'neverhg';
      $('#hg-tbl-never-val').hidden = this.tableTab !== 'neverval';
      $('#hg-tbl-hg').hidden = this.tableTab !== 'hg';
      $('#hg-tbl-val').hidden = this.tableTab !== 'val';
    };

    $('#hg-map-tabs').onclick = e => {
      const b = e.target.closest('button[data-l]'); if (!b) return;
      this.mapLayer = b.dataset.l;
      $$('#hg-map-tabs button').forEach(x => x.classList.toggle('active', x === b));
      this.renderMap();
    };

    $('#hg-map-search').oninput = e => {
      this.mapQuery = e.target.value.trim().toLowerCase();
      this.renderMap();
    };

    $('#hg-map-fit').onclick = () => {
      if (this.map && this.lastBounds) this.map.fitBounds(this.lastBounds, { padding: [26, 26], maxZoom: 14 });
    };
  },

  masterColumns() {
    return [
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => r.daya || (r.dayaVa ? fmt(r.dayaVa) : '-'), sortVal: r => r.dayaVa || 0 },
      { key: 'fakm', label: 'FAKM', cls: 'num' },
      { key: 'hgLastDate', label: 'HarGardu', text: r => (r.hgCount ? `Sudah (${r.hgCount}× · ${fmtDate(r.hgLastDate)})` : 'Belum pernah'), sortVal: r => (r.hgLastDate ? +r.hgLastDate : 0), html: r => badge(r.hgCount ? `${r.hgCount}× · ${fmtDate(r.hgLastDate)}` : 'Belum pernah', r.hgCount ? 'ok' : 'warn') },
      { key: 'hgDatesTxt', label: 'Tgl HarGardu' },
      { key: 'valLastDate', label: 'Validasi Potensial', text: r => (r.valCount ? `Sudah (${r.valCount}× · ${fmtDate(r.valLastDate)})` : 'Belum validasi'), sortVal: r => (r.valLastDate ? +r.valLastDate : 0), html: r => badge(r.valCount ? (r.valAnom ? `Anomali · ${fmtDate(r.valLastDate)}` : `${r.valCount}× · ${fmtDate(r.valLastDate)}`) : 'Belum validasi', r.valAnom ? 'bad' : (r.valCount ? 'ok' : 'warn')) },
      { key: 'valDatesTxt', label: 'Tgl Validasi' },
      { key: 'valMerk', label: 'Merk Meter' },
      { key: 'valNoBa', label: 'No. BA' },
      { key: 'valKet', label: 'Keterangan Validasi' },
      { key: 'coord', label: 'GPS / Peta', search: false, text: r => (r.coord ? `${r.coord.lat}, ${r.coord.lon}` : ''), html: r => mapLink(r.coord) }
    ];
  },

  hgColumns(withFreq = false) {
    const cols = [
      { key: 'date', label: 'Tanggal', text: r => fmtDate(r.date), sortVal: r => (r.date ? +r.date : 0) },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => r.daya || (r.dayaVa ? fmt(r.dayaVa) : '-'), sortVal: r => r.dayaVa || 0 },
      { key: 'fakm', label: 'FAKM', cls: 'num' }
    ];
    if (withFreq) {
      cols.push({ key: 'freq', label: 'Frekuensi', cls: 'num', text: r => (r.freq ? `${r.freq}×` : '-'), sortVal: r => r.freq || 0, html: r => badge(`${r.freq}×`, 'info') });
      cols.push({ key: 'allDates', label: 'Semua Tgl Realisasi' });
    }
    cols.push({ key: 'coord', label: 'GPS / Peta', search: false, text: r => (r.coord ? `${r.coord.lat}, ${r.coord.lon}` : ''), html: r => mapLink(r.coord) });
    return cols;
  },

  valColumns(withFreq = false) {
    const cols = [
      { key: 'date', label: 'Tgl Periksa', text: r => (r.done ? fmtDate(r.date) : 'Belum validasi'), sortVal: r => (r.date ? +r.date : 0) },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => r.daya || (r.dayaVa ? fmt(r.dayaVa) : '-'), sortVal: r => r.dayaVa || 0 },
      { key: 'fakm', label: 'FAKM', cls: 'num' },
      { key: 'merk', label: 'Merk Meter' },
      { key: 'noMeter', label: 'No Meter' },
      { key: 'kubikel', label: 'Kubikel' },
      { key: 'rasioCt', label: 'Rasio CT' },
      { key: 'rasioVt', label: 'Rasio VT' },
      { key: 'faktorKali', label: 'Faktor Kali' },
      { key: 'bebanKva', label: 'Beban kVA', cls: 'num' },
      { key: 'bebanKw', label: 'Beban kW', cls: 'num' },
      { key: 'bebanPct', label: 'Beban %', cls: 'num' },
      { key: 'noBa', label: 'No. BA' },
      { key: 'statusKet', label: 'Keterangan', text: r => r.ketRaw || r.statusKet, html: r => badge(r.ketRaw || r.statusKet, r.statusKet === 'Normal' ? 'ok' : (r.statusKet === 'Anomali / Temuan' ? 'bad' : 'warn')) }
    ];
    if (withFreq) {
      cols.push({ key: 'freq', label: 'Frekuensi', cls: 'num', text: r => (r.freq ? `${r.freq}×` : '-'), sortVal: r => r.freq || 0, html: r => badge(`${r.freq}×`, 'info') });
      cols.push({ key: 'allDates', label: 'Semua Tgl Realisasi' });
    }
    cols.push({ key: 'coord', label: 'GPS / Peta', search: false, text: r => (r.coord ? `${r.coord.lat}, ${r.coord.lon}` : ''), html: r => mapLink(r.coord) });
    return cols;
  },

  load(masterRes, hgRes, valRes) {
    this.master = Data.parseMasterPelanggan(masterRes.rows);
    this.hg = Data.parseHarGardu(hgRes.rows);
    this.val = Data.parseValidasiPotensial(valRes.rows);
    this.buildIndex();
    this.loaded = true;
    this.paintFilters();
    this.render();
  },

  buildIndex() {
    const hgById = new Map(), valById = new Map(), coordById = new Map();
    for (const r of this.hg) {
      if (!hgById.has(r.idpel)) hgById.set(r.idpel, []);
      hgById.get(r.idpel).push(r);
      if (r.coord) coordById.set(r.idpel, r.coord);
    }
    for (const list of hgById.values()) list.sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));

    for (const r of this.val) {
      if (r.coord && !coordById.has(r.idpel)) coordById.set(r.idpel, r.coord);
      if (!r.done) continue;
      if (!valById.has(r.idpel)) valById.set(r.idpel, []);
      valById.get(r.idpel).push(r);
    }
    for (const list of valById.values()) list.sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));

    this.hgById = hgById;
    this.valById = valById;
    this.coordById = coordById;

    const joinDates = list => list.map(x => fmtDate(x.date)).filter(d => d && d !== '-').join(', ');
    const mkCust = (base, hl, vl) => {
      const hgLast = hl[0] || null;
      const valLast = vl[0] || null;
      const coord = (valLast && valLast.coord) || (hgLast && hgLast.coord) || coordById.get(base.idpel) || null;
      return {
        ...base,
        hgList: hl,
        valList: vl,
        hgCount: hl.length,
        hgLastDate: hgLast ? hgLast.date : null,
        hgDatesTxt: joinDates(hl) || '-',
        hgYears: new Set(hl.map(x => x.year).filter(Boolean)),
        valCount: vl.length,
        valLastDate: valLast ? valLast.date : null,
        valDatesTxt: joinDates(vl) || '-',
        valYears: new Set(vl.map(x => x.year).filter(Boolean)),
        valLast,
        valMerk: valLast ? [valLast.merk, valLast.noMeter].filter(Boolean).join(' · ') : '-',
        valNoBa: valLast ? (valLast.noBa || '-') : '-',
        valKet: valLast ? (valLast.ketRaw || valLast.statusKet) : '-',
        valAnom: valLast ? valLast.statusKet === 'Anomali / Temuan' : false,
        coord
      };
    };

    this.masterEnriched = this.master.map(m => mkCust(m, hgById.get(m.idpel) || [], valById.get(m.idpel) || []));

    const masterSet = new Set(this.master.map(m => m.idpel));
    const extrasMap = new Map();
    for (const r of [...this.hg, ...this.val]) {
      if (masterSet.has(r.idpel) || extrasMap.has(r.idpel)) continue;
      extrasMap.set(r.idpel, mkCust({
        idpel: r.idpel, kode: r.kode, unit: r.unit, nama: r.nama, alamat: r.alamat,
        tarif: r.tarif, daya: r.daya, dayaVa: r.dayaVa, fakm: r.fakm, extra: true
      }, hgById.get(r.idpel) || [], valById.get(r.idpel) || []));
    }

    this.custById = new Map();
    for (const c of [...this.masterEnriched, ...extrasMap.values()]) this.custById.set(c.idpel, c);
    this.allGeoCustomers = [...this.custById.values()].filter(c => c.coord);
  },

  paintFilters() {
    const years = uniq([...this.hg, ...this.val], r => r.year).sort();
    const units = sortUnits(uniq([...this.master, ...this.hg, ...this.val], r => r.unit));
    const tarifs = uniq([...this.master, ...this.hg, ...this.val], r => r.tarif).sort();
    buildFilters($('#hg-filters'), [
      { key: 'unit', label: 'ULP', options: units.map(u => ({ value: u, text: Data.shortUnit(u) })) },
      { key: 'year', label: 'Tahun Kegiatan', options: years, all: 'Semua Tahun' },
      { key: 'tarif', label: 'Tarif', options: tarifs },
      { key: 'status', label: 'Status Pelanggan', options: [
        { value: 'both', text: 'Sudah HarGardu & Validasi' },
        { value: 'never_hg', text: 'Belum Pernah HarGardu' },
        { value: 'never_val', text: 'Belum Validasi Potensial' },
        { value: 'anom', text: 'Temuan / Anomali Validasi' },
        { value: 'gps', text: 'Memiliki Data GPS' }
      ] }
    ], this.state, () => this.render());
  },

  matchMasterStatus(m) {
    const st = this.state.status;
    if (!st) return true;
    if (st === 'both') return m.hgCount > 0 && m.valCount > 0;
    if (st === 'never_hg') return m.hgCount === 0;
    if (st === 'never_val') return m.valCount === 0;
    if (st === 'anom') return m.valAnom;
    if (st === 'gps') return !!m.coord;
    return true;
  },

  filteredMaster(ignoreUnit = false) {
    const s = this.state;
    return this.masterEnriched.filter(m =>
      (ignoreUnit || !s.unit || m.unit === s.unit) &&
      (!s.tarif || m.tarif === s.tarif) &&
      this.matchMasterStatus(m)
    );
  },

  filteredHg(ignoreUnit = false, ignoreYear = false) {
    const s = this.state;
    return this.hg.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) &&
      (ignoreYear || !s.year || r.year == s.year) &&
      (!s.tarif || r.tarif === s.tarif)
    );
  },

  filteredVal(ignoreUnit = false, ignoreYear = false, onlyDone = true) {
    const s = this.state;
    return this.val.filter(r =>
      (!onlyDone || r.done) &&
      (ignoreUnit || !s.unit || r.unit === s.unit) &&
      (ignoreYear || !s.year || r.year == s.year) &&
      (!s.tarif || r.tarif === s.tarif)
    );
  },

  render() {
    const s = this.state;
    const masterBase = this.masterEnriched.filter(m => (!s.unit || m.unit === s.unit) && (!s.tarif || m.tarif === s.tarif));
    const masterFilt = this.filteredMaster();
    const hgRows = this.filteredHg();
    const valRows = this.filteredVal(false, false, true);

    const hgIds = new Set(hgRows.map(r => r.idpel));
    const valIds = new Set(valRows.map(r => r.idpel));
    const pernahHgMaster = s.year ? masterBase.filter(m => hgIds.has(m.idpel)).length : masterBase.filter(m => m.hgCount > 0).length;
    const belumHgMaster = masterBase.filter(m => m.hgCount === 0).length;
    const pernahValMaster = s.year ? masterBase.filter(m => valIds.has(m.idpel)).length : masterBase.filter(m => m.valCount > 0).length;
    const belumValMaster = masterBase.filter(m => m.valCount === 0).length;
    const geoCount = this.allGeoCustomers.filter(c => (!s.unit || c.unit === s.unit) && (!s.tarif || c.tarif === s.tarif) && this.matchMasterStatus(c)).length;

    const yrTxt = s.year ? `tahun ${s.year}` : 'seluruh tahun';
    renderKpis($('#hg-kpis'), [
      { icon: 'user', label: 'Master Pelanggan Potensial', value: fmt(masterBase.length), sub: s.unit ? Data.shortUnit(s.unit) : 'UP3 Pekanbaru', tone: 'indigo', hint: 'Total pelanggan pada sheet MASTER PELANGGAN' },
      { icon: 'check', label: s.year ? `HarGardu (${s.year})` : 'Sudah HarGardu (Unik)', value: fmt(pernahHgMaster), sub: `${fmt1(pct(pernahHgMaster, masterBase.length))}% dari Master · ${fmt(hgRows.length)} realisasi ${yrTxt}`, tone: 'green', bar: pct(pernahHgMaster, masterBase.length) },
      { icon: 'alert', label: 'Belum Pernah HarGardu', value: fmt(belumHgMaster), sub: `${fmt1(pct(belumHgMaster, masterBase.length))}% dari Master (semua tahun)`, tone: belumHgMaster ? 'amber' : 'green', hint: 'Pelanggan Master yang belum pernah sama sekali masuk HarGardu' },
      { icon: 'bolt', label: s.year ? `Validasi (${s.year})` : 'Sudah Validasi Potensial', value: fmt(pernahValMaster), sub: `${fmt1(pct(pernahValMaster, masterBase.length))}% dari Master · ${fmt(valRows.length)} realisasi`, tone: 'cyan', bar: pct(pernahValMaster, masterBase.length) },
      { icon: 'clock', label: 'Belum Validasi Potensial', value: fmt(belumValMaster), sub: `${fmt1(pct(belumValMaster, masterBase.length))}% dari Master (belum diperiksa)`, tone: belumValMaster ? 'rose' : 'green', hint: 'Pelanggan Master yang belum ada tanggal/berita acara pemeriksaan Validasi Potensial' },
      { icon: 'pin', label: 'Pelanggan Terpetakan GPS', value: fmt(geoCount), sub: 'Dari data koordinat HarGardu & Validasi', tone: 'violet', hint: 'Titik lokasi pelanggan yang dapat dibuka langsung pada peta & Google Maps' }
    ]);

    this.insight(masterBase, hgRows, valRows, pernahHgMaster, belumHgMaster, pernahValMaster, belumValMaster, geoCount);
    this.rekapHarGardu();
    this.rekapValidasi();
    this.renderMap();
    this.charts(masterBase, hgRows, valRows);

    const neverHg = masterBase.filter(m => m.hgCount === 0);
    const neverVal = masterBase.filter(m => m.valCount === 0);
    this.tblMaster.set(masterFilt);
    this.tblNeverHg.set(neverHg);
    this.tblNeverVal.set(neverVal);
    this.tblHg.set(hgRows.slice().sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)));
    this.tblVal.set(this.filteredVal(false, false, false).sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)));

    $('#hg-tab-master-n').textContent = fmt(masterFilt.length);
    $('#hg-tab-nhg-n').textContent = fmt(neverHg.length);
    $('#hg-tab-nval-n').textContent = fmt(neverVal.length);
    $('#hg-tab-hg-n').textContent = fmt(hgRows.length);
    $('#hg-tab-val-n').textContent = fmt(valRows.length);
  },

  insight(master, hgRows, valRows, pHg, bHg, pVal, bVal, geoCount) {
    const el = $('#hg-insight');
    if (!master.length && !hgRows.length && !valRows.length) {
      el.innerHTML = '<b>Tidak ada data</b> untuk kombinasi filter ini.';
      return;
    }
    const s = this.state;
    const scope = [s.unit ? Data.shortUnit(s.unit) : 'UP3 Pekanbaru', s.year ? `tahun ${s.year}` : 'seluruh tahun'].join(' · ');
    const anom = valRows.filter(r => r.statusKet === 'Anomali / Temuan').length;
    el.innerHTML = [
      `Pada <b>${esc(scope)}</b> terdapat <b>${fmt(master.length)}</b> Master Pelanggan Potensial.`,
      `<b>${fmt(pHg)}</b> (${fmt1(pct(pHg, master.length))}%) sudah HarGardu (${fmt(hgRows.length)} realisasi) dan <b class="${bHg ? 'warn' : 'ok'}">${fmt(bHg)}</b> pelanggan belum pernah HarGardu sama sekali.`,
      `Untuk Validasi Potensial: <b>${fmt(pVal)}</b> (${fmt1(pct(pVal, master.length))}%) sudah divalidasi (${fmt(valRows.length)} realisasi) dan <b class="${bVal ? 'warn' : 'ok'}">${fmt(bVal)}</b> belum divalidasi${anom ? ` (terdapat <b class="warn">${fmt(anom)}</b> catatan anomali)` : ''}.`,
      `Tersedia <b>${fmt(geoCount)}</b> titik koordinat GPS pada peta interaktif di bawah.`
    ].join(' ');
  },

  openDrill(title, list, columns, filename) {
    Drill.open({ title, filename, columns, rows: list });
  },

  /** Hitung kelompok frekuensi 1x..9x dari daftar realisasi per IDPEL */
  groupFreq(rows) {
    const byId = new Map();
    for (const r of rows) {
      if (!byId.has(r.idpel)) byId.set(r.idpel, []);
      byId.get(r.idpel).push(r);
    }
    const counts = new Array(10).fill(0);
    for (const list of byId.values()) {
      const k = Math.min(9, list.length);
      counts[k]++;
    }
    return { byId, counts, uniqCount: byId.size };
  },

  /** Susun detail seluruh baris untuk pelanggan berfrekuensi k (k=9 mencakup >=9x) */
  rowsForFreq(rows, k) {
    const byId = new Map();
    for (const r of rows) {
      if (!byId.has(r.idpel)) byId.set(r.idpel, []);
      byId.get(r.idpel).push(r);
    }
    const out = [];
    for (const list of byId.values()) {
      const match = k === 9 ? list.length >= 9 : list.length === k;
      if (!match) continue;
      list.sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));
      const allDates = list.map(x => fmtDate(x.date)).filter(d => d && d !== '-').join(', ') || '-';
      for (const r of list) out.push({ ...r, freq: list.length, allDates });
    }
    return out.sort((a, b) => a.idpel.localeCompare(b.idpel) || ((b.date ? +b.date : 0) - (a.date ? +a.date : 0)));
  },

  openCustomerDetail(idpel) {
    const c = this.custById?.get(idpel);
    if (!c) return;
    const rows = [
      ...c.hgList.map(r => ({ jenis: 'HarGardu', date: r.date, unit: r.unit, idpel: r.idpel, nama: r.nama, info: `FAKM: ${r.fakm || '-'}`, merk: '-', noBa: '-', ket: '-', coord: r.coord })),
      ...c.valList.map(r => ({ jenis: 'Validasi Potensial', date: r.date, unit: r.unit, idpel: r.idpel, nama: r.nama, info: `CT ${r.rasioCt || '-'} · Beban ${r.bebanKva || '-'} kVA (${r.bebanPct || '-'})`, merk: [r.merk, r.noMeter].filter(Boolean).join(' · ') || '-', noBa: r.noBa || '-', ket: r.ketRaw || r.statusKet, coord: r.coord }))
    ].sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));
    if (!rows.length) {
      this.openDrill(`Detail Pelanggan ${c.nama || idpel}`, [c], this.masterColumns(), `pelanggan-${idpel}`);
      return;
    }
    this.openDrill(`Riwayat Lengkap: ${c.nama || idpel} (${idpel})`, rows, [
      { key: 'jenis', label: 'Kegiatan', html: r => badge(r.jenis, r.jenis === 'HarGardu' ? 'ok' : 'info') },
      { key: 'date', label: 'Tanggal', text: r => fmtDate(r.date), sortVal: r => (r.date ? +r.date : 0) },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'merk', label: 'Merk & No Meter' },
      { key: 'info', label: 'Parameter / Beban' },
      { key: 'noBa', label: 'No. BA' },
      { key: 'ket', label: 'Keterangan' },
      { key: 'coord', label: 'GPS / Peta', search: false, text: r => (r.coord ? `${r.coord.lat}, ${r.coord.lon}` : ''), html: r => mapLink(r.coord) }
    ], `riwayat-${idpel}`);
  },

  pickUnit(u) {
    this.state.unit = !u || this.state.unit === u ? '' : u;
    const sel = $('#hg-filters select[data-k="unit"]');
    if (sel) sel.value = this.state.unit;
    this.render();
  },

  rekapHarGardu() {
    const el = $('#hg-rekap-hg'), s = this.state;
    const years = uniq(this.hg, r => r.year).map(Number).sort((a, b) => a - b);
    const mRows = this.masterEnriched.filter(m => !s.tarif || m.tarif === s.tarif);
    const hRows = this.hg.filter(r => !s.tarif || r.tarif === s.tarif);
    const units = sortUnits(uniq([...mRows, ...hRows], r => r.unit));

    const calc = u => {
      const mList = mRows.filter(m => m.unit === u);
      const hList = hRows.filter(r => r.unit === u);
      const byYr = new Map();
      for (const y of years) byYr.set(y, 0);
      for (const r of hList) if (r.year && byYr.has(r.year)) byYr.set(r.year, byYr.get(r.year) + 1);
      const fg = this.groupFreq(hList);
      const sudahMaster = mList.filter(m => m.hgCount > 0).length;
      const belum = mList.length - sudahMaster;
      return {
        unit: u, kode: UNIT_KODE[u] || '', master: mList.length,
        byYr, realisasi: hList.length, counts: fg.counts, uniqReal: fg.uniqCount,
        sudahMaster, belum, pct: pct(sudahMaster, mList.length)
      };
    };

    const rows = units.map(calc);
    const totByYr = new Map();
    for (const y of years) totByYr.set(y, rows.reduce((a, r) => a + (r.byYr.get(y) || 0), 0));
    const totCounts = new Array(10).fill(0);
    for (const r of rows) for (const k of this.FREQS) totCounts[k] += r.counts[k];
    const tot = {
      unit: '', kode: '', master: rows.reduce((a, r) => a + r.master, 0),
      byYr: totByYr, realisasi: rows.reduce((a, r) => a + r.realisasi, 0),
      counts: totCounts, uniqReal: rows.reduce((a, r) => a + r.uniqReal, 0),
      sudahMaster: rows.reduce((a, r) => a + r.sudahMaster, 0),
      belum: rows.reduce((a, r) => a + r.belum, 0)
    };
    tot.pct = pct(tot.sudahMaster, tot.master);

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted ${cls}" data-col="${col}">-</td>`);
    const renderRow = (r, isTot) => {
      const tone = r.pct >= 90 ? 'ok' : r.pct >= 60 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && s.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${esc(r.kode)} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        <td class="num sep" data-col="master"><b>${r.master ? fmt(r.master) : '-'}</b></td>
        ${years.map((y, i) => dash(r.byYr.get(y) || 0, 'y' + y, i === 0 ? 'sep' : '')).join('')}
        <td class="num" data-col="realisasi"><b>${r.realisasi ? fmt(r.realisasi) : '-'}</b></td>
        ${this.FREQS.map((k, i) => dash(r.counts[k], 'f' + k, i === 0 ? 'sep' : '')).join('')}
        ${dash(r.sudahMaster, 'sudah', 'sep')}
        ${dash(r.belum, 'belum', 'bad-txt')}
        <td class="num" data-col="sudah">${r.master ? `<span class="badge ${tone}">${fmt1(r.pct)}%</span>` : '<span class="muted">-</span>'}</td>
      </tr>`;
    };

    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr>
          <th rowspan="2">ULP</th>
          <th rowspan="2" class="num sep">MASTER<br>PELANGGAN</th>
          <th colspan="${years.length + 1}" class="grp sep">REALISASI HARGARDU</th>
          <th colspan="9" class="grp sep">FREKUENSI PELAKSANAAN PER PELANGGAN (1×–9×)</th>
          <th colspan="3" class="grp sep">CAKUPAN MASTER PELANGGAN</th>
        </tr>
        <tr>
          ${years.map((y, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${y}</th>`).join('')}<th class="num">TOTAL<br>REALISASI</th>
          ${this.FREQS.map((k, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${k === 9 ? '9×+' : k + '×'}</th>`).join('')}
          <th class="num sep">SUDAH<br>HARGARDU</th><th class="num">BELUM<br>PERNAH</th><th class="num">%</th>
        </tr>
      </thead>
      <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
    </table></div>`;

    bindRekapEvents(el, u => this.pickUnit(u), (u, col) => {
      const uLbl = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const mList = mRows.filter(m => !u || m.unit === u);
      const hList = hRows.filter(r => !u || r.unit === u);
      if (col === 'master') return this.openDrill(`Master Pelanggan — ${uLbl}`, mList, this.masterColumns(), 'master-pelanggan');
      if (col === 'sudah') return this.openDrill(`Sudah Pernah HarGardu — ${uLbl}`, mList.filter(m => m.hgCount > 0), this.masterColumns(), 'sudah-hargardu');
      if (col === 'belum') return this.openDrill(`Belum Pernah HarGardu — ${uLbl}`, mList.filter(m => m.hgCount === 0), this.masterColumns(), 'belum-pernah-hargardu');
      if (col === 'realisasi') return this.openDrill(`Semua Realisasi HarGardu — ${uLbl}`, hList.slice().sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)), this.hgColumns(), 'riwayat-hargardu');
      if (col.startsWith('f')) {
        const k = +col.slice(1);
        const list = this.rowsForFreq(hList, k);
        return this.openDrill(`HarGardu Frekuensi ${k === 9 ? '≥9×' : k + '×'} — ${uLbl}`, list, this.hgColumns(true), `hargardu-${k}x`);
      }
      if (col.startsWith('y')) {
        const yr = +col.slice(1);
        return this.openDrill(`HarGardu Tahun ${yr} — ${uLbl}`, hList.filter(r => r.year === yr).sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)), this.hgColumns(), `hargardu-${yr}`);
      }
    });
  },

  rekapValidasi() {
    const el = $('#hg-rekap-val'), s = this.state;
    const years = uniq(this.val.filter(r => r.done), r => r.year).map(Number).sort((a, b) => a - b);
    const mRows = this.masterEnriched.filter(m => !s.tarif || m.tarif === s.tarif);
    const vRows = this.val.filter(r => r.done && (!s.tarif || r.tarif === s.tarif));
    const units = sortUnits(uniq([...mRows, ...vRows], r => r.unit));

    const calc = u => {
      const mList = mRows.filter(m => m.unit === u);
      const vList = vRows.filter(r => r.unit === u);
      const byYr = new Map();
      for (const y of years) byYr.set(y, 0);
      let norm = 0, anom = 0, empty = 0;
      for (const r of vList) {
        if (r.year && byYr.has(r.year)) byYr.set(r.year, byYr.get(r.year) + 1);
        if (r.statusKet === 'Normal') norm++;
        else if (r.statusKet === 'Anomali / Temuan') anom++;
        else empty++;
      }
      const fg = this.groupFreq(vList);
      const sudahMaster = mList.filter(m => m.valCount > 0).length;
      const belum = mList.length - sudahMaster;
      return {
        unit: u, kode: UNIT_KODE[u] || '', master: mList.length,
        byYr, realisasi: vList.length, counts: fg.counts, uniqReal: fg.uniqCount,
        sudahMaster, belum, pct: pct(sudahMaster, mList.length),
        norm, anom, empty
      };
    };

    const rows = units.map(calc);
    const totByYr = new Map();
    for (const y of years) totByYr.set(y, rows.reduce((a, r) => a + (r.byYr.get(y) || 0), 0));
    const totCounts = new Array(10).fill(0);
    for (const r of rows) for (const k of this.FREQS) totCounts[k] += r.counts[k];
    const tot = {
      unit: '', kode: '', master: rows.reduce((a, r) => a + r.master, 0),
      byYr: totByYr, realisasi: rows.reduce((a, r) => a + r.realisasi, 0),
      counts: totCounts, uniqReal: rows.reduce((a, r) => a + r.uniqReal, 0),
      sudahMaster: rows.reduce((a, r) => a + r.sudahMaster, 0),
      belum: rows.reduce((a, r) => a + r.belum, 0),
      norm: rows.reduce((a, r) => a + r.norm, 0),
      anom: rows.reduce((a, r) => a + r.anom, 0),
      empty: rows.reduce((a, r) => a + r.empty, 0)
    };
    tot.pct = pct(tot.sudahMaster, tot.master);

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted ${cls}" data-col="${col}">-</td>`);
    const renderRow = (r, isTot) => {
      const tone = r.pct >= 90 ? 'ok' : r.pct >= 60 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && s.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${esc(r.kode)} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        <td class="num sep" data-col="master"><b>${r.master ? fmt(r.master) : '-'}</b></td>
        ${years.map((y, i) => dash(r.byYr.get(y) || 0, 'vy' + y, i === 0 ? 'sep' : '')).join('')}
        <td class="num" data-col="valReal"><b>${r.realisasi ? fmt(r.realisasi) : '-'}</b></td>
        ${this.FREQS.map((k, i) => dash(r.counts[k], 'vf' + k, i === 0 ? 'sep' : '')).join('')}
        ${dash(r.sudahMaster, 'valSudah', 'sep')}
        ${dash(r.belum, 'valBelum', 'bad-txt')}
        <td class="num" data-col="valSudah">${r.master ? `<span class="badge ${tone}">${fmt1(r.pct)}%</span>` : '<span class="muted">-</span>'}</td>
        ${dash(r.norm, 'norm', 'sep')}
        ${dash(r.anom, 'anom', 'bad-txt')}
        ${dash(r.empty, 'empty')}
      </tr>`;
    };

    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr>
          <th rowspan="2">ULP</th>
          <th rowspan="2" class="num sep">MASTER<br>PELANGGAN</th>
          <th colspan="${years.length + 1}" class="grp sep">REALISASI VALIDASI POTENSIAL</th>
          <th colspan="9" class="grp sep">FREKUENSI PELAKSANAAN PER PELANGGAN (1×–9×)</th>
          <th colspan="3" class="grp sep">CAKUPAN MASTER</th>
          <th colspan="3" class="grp sep">HASIL PEMERIKSAAN</th>
        </tr>
        <tr>
          ${years.map((y, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${y}</th>`).join('')}<th class="num">TOTAL<br>REALISASI</th>
          ${this.FREQS.map((k, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${k === 9 ? '9×+' : k + '×'}</th>`).join('')}
          <th class="num sep">SUDAH<br>VALIDASI</th><th class="num">BELUM<br>VALIDASI</th><th class="num">%</th>
          <th class="num sep">NORMAL</th><th class="num">ANOMALI /<br>CATATAN</th><th class="num">KET.<br>KOSONG</th>
        </tr>
      </thead>
      <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
    </table></div>`;

    bindRekapEvents(el, u => this.pickUnit(u), (u, col) => {
      const uLbl = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const mList = mRows.filter(m => !u || m.unit === u);
      const vList = vRows.filter(r => !u || r.unit === u);
      if (col === 'master') return this.openDrill(`Master Pelanggan — ${uLbl}`, mList, this.masterColumns(), 'master-pelanggan');
      if (col === 'valSudah') return this.openDrill(`Sudah Validasi Potensial — ${uLbl}`, mList.filter(m => m.valCount > 0), this.masterColumns(), 'sudah-validasi');
      if (col === 'valBelum') return this.openDrill(`Belum Validasi Potensial — ${uLbl}`, mList.filter(m => m.valCount === 0), this.masterColumns(), 'belum-validasi');
      if (col === 'valReal') return this.openDrill(`Semua Realisasi Validasi — ${uLbl}`, vList.slice().sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)), this.valColumns(), 'riwayat-validasi');
      if (col === 'norm') return this.openDrill(`Hasil Validasi Normal — ${uLbl}`, vList.filter(r => r.statusKet === 'Normal'), this.valColumns(), 'validasi-normal');
      if (col === 'anom') return this.openDrill(`Hasil Validasi Anomali / Catatan — ${uLbl}`, vList.filter(r => r.statusKet === 'Anomali / Temuan'), this.valColumns(), 'validasi-anomali');
      if (col === 'empty') return this.openDrill(`Keterangan Validasi Kosong — ${uLbl}`, vList.filter(r => r.statusKet !== 'Normal' && r.statusKet !== 'Anomali / Temuan'), this.valColumns(), 'validasi-ket-kosong');
      if (col.startsWith('vf')) {
        const k = +col.slice(2);
        const list = this.rowsForFreq(vList, k);
        return this.openDrill(`Validasi Frekuensi ${k === 9 ? '≥9×' : k + '×'} — ${uLbl}`, list, this.valColumns(true), `validasi-${k}x`);
      }
      if (col.startsWith('vy')) {
        const yr = +col.slice(2);
        return this.openDrill(`Validasi Potensial Tahun ${yr} — ${uLbl}`, vList.filter(r => r.year === yr).sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0)), this.valColumns(), `validasi-${yr}`);
      }
    });
  },

  showMapDetail(p) {
    const el = $('#hg-map-detail');
    if (!el || !p) return;
    const vl = p.valLast;
    const gmaps = `https://www.google.com/maps?q=${p.coord.lat},${p.coord.lon}`;
    const hgBadge = badge(p.hgCount ? `Sudah ${p.hgCount}×` : 'Belum pernah', p.hgCount ? 'ok' : 'warn');
    const valBadge = badge(p.valCount ? (p.valAnom ? `Anomali · ${p.valCount}×` : `Sudah ${p.valCount}×`) : 'Belum validasi', p.valAnom ? 'bad' : (p.valCount ? 'ok' : 'warn'));

    el.hidden = false;
    el.innerHTML = `
      <div class="map-detail-head">
        <div>
          <b style="font-size:15px">${esc(p.nama || '-')}</b>
          <div class="muted" style="font-size:12.5px">IDPEL: <b>${esc(p.idpel)}</b> · ${esc(Data.shortUnit(p.unit))}${p.alamat ? ' · ' + esc(p.alamat) : ''}</div>
        </div>
        <div class="head-meta">
          <a class="sheet-btn" target="_blank" rel="noopener" href="${gmaps}">📍 Buka Google Maps ↗</a>
          <button type="button" class="btn sm primary" id="hg-map-detail-btn">🔍 Riwayat &amp; Unduh Excel</button>
        </div>
      </div>
      <div class="map-detail-grid">
        <div class="map-detail-sec">
          <b class="sec-t">Data Pelanggan &amp; GPS</b>
          <div>Tarif / Daya: <b>${esc(p.tarif || '-')}</b> / <b>${esc(p.daya || fmt(p.dayaVa) || '-')}</b> VA</div>
          <div>FAKM Master: <b>${esc(p.fakm || '-')}</b></div>
          <div>Koordinat: <code>${p.coord.lat.toFixed(6)}, ${p.coord.lon.toFixed(6)}</code></div>
        </div>
        <div class="map-detail-sec">
          <b class="sec-t">Status HarGardu ${hgBadge}</b>
          <div>Terakhir: <b>${p.hgLastDate ? fmtDate(p.hgLastDate) : 'Belum pernah HarGardu'}</b></div>
          <div>Riwayat Tanggal (${p.hgCount}×): <b>${esc(p.hgDatesTxt || '-')}</b></div>
        </div>
        <div class="map-detail-sec">
          <b class="sec-t">Validasi Potensial ${valBadge}</b>
          <div>Tgl Periksa (${p.valCount}×): <b>${esc(p.valDatesTxt || 'Belum validasi')}</b></div>
          ${vl ? `
            <div>Merk / No Meter: <b>${esc(vl.merk || '-')}</b> / <b>${esc(vl.noMeter || '-')}</b></div>
            <div>Kubikel / CT / VT / FK: <b>${esc(vl.kubikel || '-')}</b> · CT <b>${esc(vl.rasioCt || '-')}</b> · VT <b>${esc(vl.rasioVt || '-')}</b> · FK <b>${esc(vl.faktorKali || '-')}</b></div>
            <div>Beban: <b>${esc(vl.bebanKva || '-')} kVA</b> · <b>${esc(vl.bebanKw || '-')} kW</b> (<b>${esc(vl.bebanPct || '-')}</b>)</div>
            <div>No. BA: <b>${esc(vl.noBa || '-')}</b> · Ket: <b>${esc(vl.ketRaw || vl.statusKet)}</b></div>
          ` : '<div class="muted">Belum ada pemeriksaan Validasi Potensial.</div>'}
        </div>
      </div>`;
    $('#hg-map-detail-btn').onclick = () => this.openCustomerDetail(p.idpel);
  },

  loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (this.leafletPromise) return this.leafletPromise;
    this.leafletPromise = new Promise(res => {
      if (!document.querySelector('link[href*="leaflet.css"]')) {
        const lk = document.createElement('link');
        lk.rel = 'stylesheet';
        lk.href = 'assets/vendor/leaflet.css';
        document.head.appendChild(lk);
      }
      const sc = document.createElement('script');
      sc.src = 'assets/vendor/leaflet.js';
      sc.onload = () => res(window.L || null);
      sc.onerror = () => res(null);
      document.head.appendChild(sc);
    });
    return this.leafletPromise;
  },

  async renderMap() {
    const s = this.state, q = this.mapQuery;
    const pts = this.allGeoCustomers.filter(c => {
      if (s.unit && c.unit !== s.unit) return false;
      if (s.tarif && c.tarif !== s.tarif) return false;
      if (!this.matchMasterStatus(c)) return false;
      if (q && !(c.idpel.toLowerCase().includes(q) || (c.nama || '').toLowerCase().includes(q) || (c.alamat || '').toLowerCase().includes(q))) return false;
      if (s.year) {
        const hgOk = c.hgYears && c.hgYears.has(+s.year);
        const valOk = c.valYears && c.valYears.has(+s.year);
        if (this.mapLayer === 'hg' && !hgOk) return false;
        if (this.mapLayer === 'val' && !valOk) return false;
        if (this.mapLayer === 'both' && !(hgOk && valOk)) return false;
        if (this.mapLayer === 'all' && !hgOk && !valOk && c.hgCount + c.valCount > 0) return false;
      }
      if (this.mapLayer === 'both') return c.hgCount > 0 && c.valCount > 0;
      if (this.mapLayer === 'hg') return c.hgCount > 0;
      if (this.mapLayer === 'val') return c.valCount > 0;
      if (this.mapLayer === 'neverhg') return c.hgCount === 0;
      if (this.mapLayer === 'neverval') return c.valCount === 0;
      return true;
    });

    $('#hg-map-count').textContent = `${fmt(pts.length)} pelanggan bertitik GPS`;
    if (pts.length === 1) this.showMapDetail(pts[0]);

    const L = await this.loadLeaflet();
    const box = $('#hg-map');
    if (!L || !box || $('#view-hargardu').hidden) return;

    if (!this.map) {
      this.map = L.map(box, { center: [0.5071, 101.4478], zoom: 11, scrollWheelZoom: true });
      const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      });
      tiles.on('tileerror', () => {
        const msg = $('#hg-map-offline');
        if (msg) msg.hidden = false;
      });
      tiles.addTo(this.map);
      this.layerGrp = L.layerGroup().addTo(this.map);
    }
    this.map.invalidateSize();
    this.layerGrp.clearLayers();
    this.markerById.clear();

    const bounds = [];
    for (const p of pts) {
      const col = p.valAnom ? '#ef4444'
        : (p.hgCount > 0 && p.valCount > 0) ? '#6366f1'
        : p.hgCount > 0 ? '#10b981'
        : p.valCount > 0 ? '#06b6d4'
        : '#f59e0b';
      const ll = [p.coord.lat, p.coord.lon];
      bounds.push(ll);
      const mk = L.circleMarker(ll, { radius: 7, color: '#ffffff', weight: 1.8, fillColor: col, fillOpacity: 0.9 });
      const vl = p.valLast;
      const hgTxt = p.hgCount ? `Sudah ${p.hgCount}× (${p.hgDatesTxt})` : 'Belum pernah HarGardu';
      const valTxt = p.valCount ? `Sudah ${p.valCount}× (${p.valDatesTxt})` : 'Belum validasi';
      const gmaps = `https://www.google.com/maps?q=${p.coord.lat},${p.coord.lon}`;
      mk.bindTooltip(`${p.nama || p.idpel} (${Data.shortUnit(p.unit)})`);
      mk.bindPopup(`
        <div class="map-pop">
          <b>${esc(p.nama || '-')}</b>
          <div class="muted">${esc(p.idpel)} · ${esc(Data.shortUnit(p.unit))}</div>
          ${p.alamat ? `<div>${esc(p.alamat)}</div>` : ''}
          <div>Tarif/Daya/FAKM: <b>${esc(p.tarif || '-')}</b> / <b>${esc(p.daya || fmt(p.dayaVa) || '-')}</b> / FK <b>${esc(p.fakm || '-')}</b></div>
          <div>HarGardu: <b>${esc(hgTxt)}</b></div>
          <div>Validasi: <b>${esc(valTxt)}</b></div>
          ${vl ? `<div>Meter: <b>${esc(vl.merk || '-')}</b> (${esc(vl.noMeter || '-')}) · Kubikel <b>${esc(vl.kubikel || '-')}</b></div>
                <div>CT/VT: <b>${esc(vl.rasioCt || '-')}</b> / <b>${esc(vl.rasioVt || '-')}</b> · Beban <b>${esc(vl.bebanKva || '-')} kVA (${esc(vl.bebanPct || '-')})</b></div>
                <div>No. BA: <b>${esc(vl.noBa || '-')}</b> · Ket: <b>${esc(vl.ketRaw || vl.statusKet)}</b></div>` : ''}
          <div>GPS: <code>${p.coord.lat.toFixed(6)}, ${p.coord.lon.toFixed(6)}</code></div>
          <div class="map-pop-acts">
            <a class="maplink" target="_blank" rel="noopener" href="${gmaps}">📍 Google Maps ↗</a>
            <button type="button" class="map-pop-btn" onclick="HarGardu.openCustomerDetail('${esc(p.idpel)}')">🔍 Detail Riwayat</button>
          </div>
        </div>
      `);
      mk.on('click', () => this.showMapDetail(p));
      mk.addTo(this.layerGrp);
      this.markerById.set(p.idpel, mk);
    }
    if (bounds.length) {
      this.lastBounds = bounds;
      this.map.fitBounds(bounds, { padding: [26, 26], maxZoom: q && bounds.length <= 3 ? 16 : 14 });
      if (q && pts.length === 1) this.markerById.get(pts[0].idpel)?.openPopup();
    }
  },

  charts(master, hgRows, valRows) {
    const units = sortUnits(uniq([...master, ...hgRows, ...valRows], r => r.unit));
    const s = this.state;

    // 1) HarGardu per Tahun per ULP
    const hgAllScoped = this.filteredHg(false, true);
    const hgYears = uniq(hgAllScoped, r => r.year).map(Number).sort((a, b) => a - b);
    const hgYrMap = new Map();
    for (const r of hgAllScoped) { const k = r.unit + '|' + r.year; hgYrMap.set(k, (hgYrMap.get(k) || 0) + 1); }
    Charts.draw('c-hg-unit-year', barCfg({
      labels: units.map(Data.shortUnit),
      datasets: hgYears.map((y, i) => ({ label: String(y), color: PALETTE[i % PALETTE.length], data: units.map(u => hgYrMap.get(u + '|' + y) || 0) }))
    }), !hgAllScoped.length, (idx, dsIdx) => {
      const u = units[idx], yr = hgYears[dsIdx];
      this.openDrill(`HarGardu ${yr} — ${Data.shortUnit(u)}`, hgAllScoped.filter(r => r.unit === u && r.year === yr), this.hgColumns(), `hargardu-${yr}`);
    });

    // 2) Cakupan HarGardu vs Master per ULP
    const mAllTarif = this.masterEnriched.filter(m => !s.tarif || m.tarif === s.tarif);
    const mUnits = sortUnits(uniq(mAllTarif, m => m.unit));
    const hgDoneU = new Map(), hgPendU = new Map();
    for (const m of mAllTarif) {
      if (m.hgCount > 0) hgDoneU.set(m.unit, (hgDoneU.get(m.unit) || 0) + 1);
      else hgPendU.set(m.unit, (hgPendU.get(m.unit) || 0) + 1);
    }
    Charts.draw('c-hg-cov', barCfg({
      labels: mUnits.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: [
        { label: 'Sudah HarGardu', color: COLOR.ok, data: mUnits.map(u => hgDoneU.get(u) || 0) },
        { label: 'Belum Pernah HarGardu', color: COLOR.warn, data: mUnits.map(u => hgPendU.get(u) || 0) }
      ]
    }), !mAllTarif.length, (idx, dsIdx) => {
      const u = mUnits[idx], done = dsIdx === 0;
      this.openDrill(`${Data.shortUnit(u)} — ${done ? 'Sudah HarGardu' : 'Belum Pernah HarGardu'}`, mAllTarif.filter(m => m.unit === u && (done ? m.hgCount > 0 : m.hgCount === 0)), this.masterColumns(), done ? 'sudah-hargardu' : 'belum-hargardu');
    });

    // 3) Validasi Potensial per Tahun per ULP
    const valAllScoped = this.filteredVal(false, true, true);
    const valYears = uniq(valAllScoped, r => r.year).map(Number).sort((a, b) => a - b);
    const valYrMap = new Map();
    for (const r of valAllScoped) { const k = r.unit + '|' + r.year; valYrMap.set(k, (valYrMap.get(k) || 0) + 1); }
    Charts.draw('c-val-unit-year', barCfg({
      labels: units.map(Data.shortUnit),
      datasets: valYears.map((y, i) => ({ label: String(y), color: PALETTE[(i + 1) % PALETTE.length], data: units.map(u => valYrMap.get(u + '|' + y) || 0) }))
    }), !valAllScoped.length, (idx, dsIdx) => {
      const u = units[idx], yr = valYears[dsIdx];
      this.openDrill(`Validasi Potensial ${yr} — ${Data.shortUnit(u)}`, valAllScoped.filter(r => r.unit === u && r.year === yr), this.valColumns(), `validasi-${yr}`);
    });

    // 4) Cakupan Validasi vs Master per ULP
    const valDoneU = new Map(), valPendU = new Map();
    for (const m of mAllTarif) {
      if (m.valCount > 0) valDoneU.set(m.unit, (valDoneU.get(m.unit) || 0) + 1);
      else valPendU.set(m.unit, (valPendU.get(m.unit) || 0) + 1);
    }
    Charts.draw('c-val-cov', barCfg({
      labels: mUnits.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: [
        { label: 'Sudah Validasi', color: COLOR.cyan, data: mUnits.map(u => valDoneU.get(u) || 0) },
        { label: 'Belum Validasi', color: COLOR.bad, data: mUnits.map(u => valPendU.get(u) || 0) }
      ]
    }), !mAllTarif.length, (idx, dsIdx) => {
      const u = mUnits[idx], done = dsIdx === 0;
      this.openDrill(`${Data.shortUnit(u)} — ${done ? 'Sudah Validasi' : 'Belum Validasi'}`, mAllTarif.filter(m => m.unit === u && (done ? m.valCount > 0 : m.valCount === 0)), this.masterColumns(), done ? 'sudah-validasi' : 'belum-validasi');
    });

    // 5) Tren Bulanan HarGardu vs Validasi
    const mKeys = [...new Set([...hgRows, ...valRows].filter(r => r.year && r.month != null).map(r => r.year * 12 + r.month))].sort((a, b) => a - b);
    const hgM = new Map(), valM = new Map();
    for (const r of hgRows) if (r.year && r.month != null) { const k = r.year * 12 + r.month; hgM.set(k, (hgM.get(k) || 0) + 1); }
    for (const r of valRows) if (r.year && r.month != null) { const k = r.year * 12 + r.month; valM.set(k, (valM.get(k) || 0) + 1); }
    Charts.draw('c-hg-trend', barCfg({
      labels: mKeys.map(k => `${MON3[k % 12]} ${String(Math.floor(k / 12)).slice(2)}`),
      datasets: [
        { label: 'HarGardu', color: COLOR.ok, data: mKeys.map(k => hgM.get(k) || 0) },
        { label: 'Validasi Potensial', color: COLOR.info, data: mKeys.map(k => valM.get(k) || 0) }
      ]
    }), !mKeys.length, (idx, dsIdx) => {
      const k = mKeys[idx], yr = Math.floor(k / 12), mo = k % 12;
      if (dsIdx === 0) this.openDrill(`HarGardu ${MONTHS[mo]} ${yr}`, hgRows.filter(r => r.year === yr && r.month === mo), this.hgColumns(), 'hargardu-bulan');
      else this.openDrill(`Validasi ${MONTHS[mo]} ${yr}`, valRows.filter(r => r.year === yr && r.month === mo), this.valColumns(), 'validasi-bulan');
    });

    // 6) Tarif Master Pelanggan
    const tf = topN(countBy(master.filter(m => m.tarif), m => m.tarif), 8);
    Charts.draw('c-hg-tarif', doughnutCfg(tf.map(x => x[0]), tf.map(x => x[1])), !tf.length, idx => {
      const t = tf[idx][0];
      this.openDrill(`Master Pelanggan Tarif ${t}`, master.filter(m => m.tarif === t), this.masterColumns(), `master-tarif-${t}`);
    });

    // 7) Merk kWh Meter Validasi
    const mk = topN(countBy(valRows.filter(r => r.merk), r => r.merk), 6);
    Charts.draw('c-val-merk', doughnutCfg(mk.map(x => x[0]), mk.map(x => x[1])), !mk.length, idx => {
      const m = mk[idx][0];
      this.openDrill(`Validasi Merk Meter: ${m}`, valRows.filter(r => r.merk === m), this.valColumns(), 'validasi-merk');
    });
  }
};
