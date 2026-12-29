/* =====================================================================
   VIEW: Monitoring AMRisasi
   ===================================================================== */
const Amr = {
  rows: [], kendala: [], skipped: 0, loaded: false, sub: 'real',
  state: { unit: '', year: '', month: '', kerja: '', petugas: '' },

  init() {
    this.tblRows = new DataTable($('#amr-tbl'), {
      filename: 'amr-pekerjaan', pageSize: 12,
      columns: [
        { key: 'date', label: 'Tanggal', text: r => fmtDate(r.date), sortVal: r => +r.date },
        { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
        { key: 'kerja', label: 'Pekerjaan', text: r => (r.kerja === 'AMRISASI' ? 'AMRisasi' : 'Pemeliharaan'), html: r => badge(r.kerja === 'AMRISASI' ? 'AMRisasi' : 'Pemeliharaan', r.kerja === 'AMRISASI' ? 'info' : 'warn') },
        { key: 'idpel', label: 'ID Pelanggan' },
        { key: 'nama', label: 'Nama Pelanggan' },
        { key: 'merk', label: 'Meter', text: r => [r.merk, r.tipe].filter(Boolean).join(' ') },
        { key: 'perbaikan', label: 'Tindakan', text: r => (r.kerja === 'AMRISASI' ? 'Pasang AMR baru' : r.perbaikanRaw || r.perbaikan) },
        { key: 'petugas', label: 'Petugas' },
        { key: 'coord', label: 'Lokasi', search: false, text: r => (r.coord ? 'ada' : ''), html: r => mapLink(r.coord) }
      ]
    });
    this.tblKendala = new DataTable($('#amr-kendala-tbl'), {
      filename: 'amr-kendala', pageSize: 12,
      columns: [
        { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
        { key: 'idpel', label: 'ID Pelanggan' },
        { key: 'nama', label: 'Nama Pelanggan' },
        { key: 'alamat', label: 'Alamat' },
        { key: 'merk', label: 'Meter', text: r => [r.merk, r.idMeter].filter(Boolean).join(' · ') },
        { key: 'kendala', label: 'Kendala', html: r => badge(r.kendala, 'bad') },
        { key: 'untuk', label: 'Peruntukan' },
        { key: 'petugas', label: 'Petugas' },
        { key: 'coord', label: 'Lokasi', search: false, text: r => (r.coord ? 'ada' : ''), html: r => mapLink(r.coord) }
      ]
    });
    $('#amr-subtabs').onclick = e => {
      const b = e.target.closest('button[data-t]'); if (!b) return;
      this.sub = b.dataset.t;
      $$('#amr-subtabs button').forEach(x => x.classList.toggle('active', x === b));
      $('#amr-real').hidden = this.sub !== 'real';
      $('#amr-kend').hidden = this.sub !== 'kend';
      requestAnimationFrame(() => (this.sub === 'kend' ? this.renderKendala() : this.renderReal())); // gambar ulang grafik setelah tampil
    };
  },

  load(rekap, kendala) {
    this.rows = Data.parseRekap(rekap.rows);
    this.skipped = this.rows.skipped || 0;
    this.kendala = Data.parseKendala(kendala.rows);
    if (!this.loaded) {
      const years = uniq(this.rows, r => r.year).sort((a, b) => a - b);
      this.state.year = String(years[years.length - 1] || '');
    }
    this.loaded = true;
    this.paintFilters();
    this.render();
  },

  detailColumns() {
    return [
      { key: 'date', label: 'Tanggal', text: r => fmtDate(r.date), sortVal: r => +r.date },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'kerja', label: 'Pekerjaan', text: r => (r.kerja === 'AMRISASI' ? 'AMRisasi' : 'Pemeliharaan'), html: r => badge(r.kerja === 'AMRISASI' ? 'AMRisasi' : 'Pemeliharaan', r.kerja === 'AMRISASI' ? 'info' : 'warn') },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya' },
      { key: 'merk', label: 'Meter & Tipe', text: r => [r.merk, r.tipe].filter(Boolean).join(' ') },
      { key: 'noMeter', label: 'No Meter' },
      { key: 'modemBaru', label: 'Modem Baru', text: r => r.modemBaru || r.modemLama },
      { key: 'serial', label: 'Serial Modem' },
      { key: 'simcard', label: 'Simcard' },
      { key: 'ip', label: 'IP' },
      { key: 'indikasi', label: 'Indikasi Gagal' },
      { key: 'perbaikan', label: 'Perbaikan', text: r => (r.kerja === 'AMRISASI' ? 'Pasang AMR baru' : r.perbaikanRaw || r.perbaikan) },
      { key: 'hasil', label: 'Hasil Dial/Comis' },
      { key: 'untuk', label: 'Peruntukan' },
      { key: 'petugas', label: 'Petugas' },
      { key: 'coord', label: 'Lokasi', search: false, text: r => (r.coord ? 'ada' : ''), html: r => mapLink(r.coord) }
    ];
  },

  kendalaDetailColumns() {
    return [
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya' },
      { key: 'merk', label: 'Meter', text: r => [r.merk, r.idMeter].filter(Boolean).join(' · ') },
      { key: 'kendalaRaw', label: 'Kendala', text: r => r.kendalaRaw || r.kendala, html: r => badge(r.kendalaRaw || r.kendala, 'bad') },
      { key: 'untuk', label: 'Peruntukan' },
      { key: 'petugas', label: 'Petugas' },
      { key: 'coord', label: 'Lokasi', search: false, text: r => (r.coord ? 'ada' : ''), html: r => mapLink(r.coord) }
    ];
  },

  paintFilters() {
    const r = this.rows;
    buildFilters($('#amr-filters'), [
      { key: 'unit', label: 'ULP', options: sortUnits(uniq([...r, ...this.kendala], x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
      { key: 'year', label: 'Tahun', options: uniq(r, x => x.year).sort(), default: this.state.year },
      { key: 'month', label: 'Bulan', options: MONTHS.map((m, i) => ({ value: i, text: m })) },
      { key: 'kerja', label: 'Jenis Pekerjaan', options: [{ value: 'AMRISASI', text: 'AMRisasi (pasang baru)' }, { value: 'PEMELIHARAAN', text: 'Pemeliharaan' }] },
      { key: 'petugas', label: 'Petugas', options: uniq(r, x => x.petugas).sort() }
    ], this.state, () => this.render());
  },

  filtered(skipMonth = false) {
    const s = this.state;
    return this.rows.filter(r => (!s.unit || r.unit === s.unit) && (!s.year || r.year == s.year) && (skipMonth || s.month === '' || r.month == s.month) && (!s.kerja || r.kerja === s.kerja) && (!s.petugas || r.petugas === s.petugas));
  },
  filteredKendala() {
    const s = this.state;
    return this.kendala.filter(r => (!s.unit || r.unit === s.unit) && (!s.petugas || r.petugas === s.petugas));
  },
  periodLabel() {
    const s = this.state;
    if (s.month !== '' && s.year) return `${MONTHS[s.month]} ${s.year}`;
    if (s.month !== '') return MONTHS[s.month];
    return s.year ? `tahun ${s.year}` : 'seluruh periode';
  },

  render() {
    this.renderReal();
    this.renderKendala();
    const note = $('#amr-note');
    note.hidden = !this.skipped;
    note.textContent = `${fmt(this.skipped)} baris di sheet REKAP diabaikan karena tanggal atau jenis pekerjaannya kosong.`;
  },

  renderReal() {
    const rows = this.filtered(), s = this.state;
    const am = rows.filter(r => r.kerja === 'AMRISASI').length, pm = rows.length - am;
    const days = new Set(rows.map(r => +new Date(r.year, r.month, r.day)));
    const byDay = countBy(rows, r => +new Date(r.year, r.month, r.day));
    const best = topN(byDay, 1)[0];
    const ppl = uniq(rows, r => r.petugas).length, units = uniq(rows, r => r.unit).length;
    const kend = this.filteredKendala();

    renderKpis($('#amr-kpis'), [
      { icon: 'doc', label: 'Total Pekerjaan', value: fmt(rows.length), sub: this.periodLabel(), tone: 'indigo', hint: 'AMRisasi + Pemeliharaan pada periode terpilih' },
      { icon: 'wifi', label: 'AMRisasi (Pasang Baru)', value: fmt(am), sub: `${fmt1(pct(am, rows.length))}% dari pekerjaan`, tone: 'cyan', bar: pct(am, rows.length), hint: 'Pemasangan modem AMR pada pelanggan baru' },
      { icon: 'wrench', label: 'Pemeliharaan', value: fmt(pm), sub: `${fmt1(pct(pm, rows.length))}% dari pekerjaan`, tone: 'amber', bar: pct(pm, rows.length), hint: 'Perbaikan / penggantian pada AMR yang sudah terpasang' },
      { icon: 'trend', label: 'Rata-rata per Hari Kerja', value: fmt1(days.size ? rows.length / days.size : 0), sub: `${fmt(days.size)} hari ada pekerjaan`, tone: 'green', hint: 'Total pekerjaan dibagi jumlah hari yang memiliki pekerjaan' },
      { icon: 'cal', label: 'Hari Tersibuk', value: best ? fmt(best[1]) : '0', sub: best ? fmtDate(new Date(best[0])) : '-', tone: 'violet', hint: 'Hari dengan realisasi tertinggi' },
      { icon: 'user', label: 'Petugas Aktif', value: fmt(ppl), sub: `di ${fmt(units)} ULP`, tone: 'slate' },
      { icon: 'alert', label: 'Meter Masih Bermasalah', value: fmt(kend.length), sub: 'Lihat tab “Kendala Meter”', tone: kend.length ? 'rose' : 'green', hint: 'Daftar meter yang belum bisa dibaca AMR (sheet REKAP KENDALA)' }
    ]);

    this.insight(rows, am, pm, best, kend);

    // Tren
    let keys, labels, keyOf;
    if (s.month !== '' && s.year) {
      const n = new Date(+s.year, +s.month + 1, 0).getDate();
      keys = Array.from({ length: n }, (_, i) => i + 1); labels = keys.map(String); keyOf = r => r.day;
      $('#amr-trend-title').textContent = `Realisasi Harian — ${MONTHS[s.month]} ${s.year}`;
    } else {
      keys = [...new Set(rows.map(r => r.year * 12 + r.month))].sort((a, b) => a - b);
      labels = keys.map(k => `${MON3[k % 12]} ${String(Math.floor(k / 12)).slice(2)}`); keyOf = r => r.year * 12 + r.month;
      $('#amr-trend-title').textContent = 'Realisasi per Bulan';
    }
    const KR = [['AMRISASI', 'AMRisasi', COLOR.cyan], ['PEMELIHARAAN', 'Pemeliharaan', COLOR.warn]];
    const openWork = (title, list, fn = 'amr-rincian') => Drill.open({ title, filename: fn, columns: this.detailColumns(), rows: list.slice().sort((a, b) => b.date - a.date) });

    // Agregasi satu lintasan untuk tren, ULP, dan petugas (menghindari scan berulang)
    const mTrend = new Map(), mUnit = new Map(), mPet = new Map();
    for (const r of rows) {
      const tk = keyOf(r) + '|' + r.kerja; mTrend.set(tk, (mTrend.get(tk) || 0) + 1);
      const uk = r.unit + '|' + r.kerja; mUnit.set(uk, (mUnit.get(uk) || 0) + 1);
      const pk = r.petugas + '|' + r.kerja; mPet.set(pk, (mPet.get(pk) || 0) + 1);
    }

    Charts.draw('c-amr-trend', barCfg({ labels, stacked: true, datasets: KR.map(k => ({ label: k[1], color: k[2], data: keys.map(x => mTrend.get(x + '|' + k[0]) || 0) })) }), !rows.length, (idx, dsIdx) => {
      const k = KR[dsIdx], x = keys[idx];
      openWork(`${k[1]} (${labels[idx]})`, rows.filter(r => r.kerja === k[0] && keyOf(r) === x), 'amr-tren');
    });

    // Per ULP
    const un = sortUnits(uniq(rows, r => r.unit));
    Charts.draw('c-amr-unit', barCfg({ labels: un.map(Data.shortUnit), horizontal: true, stacked: true, datasets: KR.map(k => ({ label: k[1], color: k[2], data: un.map(u => mUnit.get(u + '|' + k[0]) || 0) })) }), !rows.length, (idx, dsIdx) => {
      const u = un[idx], k = KR[dsIdx];
      openWork(`${Data.shortUnit(u)} — ${k[1]}`, rows.filter(r => r.unit === u && r.kerja === k[0]), 'amr-ulp');
    });

    // Petugas
    const tp = topN(countBy(rows, r => r.petugas), 10).map(x => x[0]);
    Charts.draw('c-amr-petugas', barCfg({ labels: tp, horizontal: true, stacked: true, datasets: KR.map(k => ({ label: k[1], color: k[2], data: tp.map(p => mPet.get(p + '|' + k[0]) || 0) })) }), !tp.length, (idx, dsIdx) => {
      const p = tp[idx], k = KR[dsIdx];
      openWork(`Petugas ${p} — ${k[1]}`, rows.filter(r => r.petugas === p && r.kerja === k[0]), 'amr-petugas');
    });

    // Merk
    const mk = topN(countBy(rows.filter(r => r.merk), r => r.merk), 6);
    const topMerkNames = new Set(mk.map(x => x[0]));
    const other = rows.filter(r => r.merk).length - mk.reduce((a, b) => a + b[1], 0);
    if (other > 0) mk.push(['Lainnya', other]);
    Charts.draw('c-amr-merk', doughnutCfg(mk.map(x => x[0]), mk.map(x => x[1])), !mk.length, idx => {
      const m = mk[idx][0];
      openWork(`Merk Meter: ${m}`, m === 'Lainnya' ? rows.filter(r => r.merk && !topMerkNames.has(r.merk)) : rows.filter(r => r.merk === m), 'amr-merk');
    });

    // Jenis perbaikan (pemeliharaan)
    const pr = topN(countBy(rows.filter(r => r.perbaikan), r => r.perbaikan), 8);
    Charts.draw('c-amr-perbaikan', barCfg({ labels: pr.map(x => x[0]), horizontal: true, datasets: [{ label: 'Jumlah', color: COLOR.warn, data: pr.map(x => x[1]) }] }), !pr.length, idx => {
      const p = pr[idx][0];
      openWork(`Pemeliharaan: ${p}`, rows.filter(r => r.perbaikan === p), 'amr-pemeliharaan');
    });

    // Peruntukan
    const pu = topN(countBy(rows.filter(r => r.untuk), r => r.untuk), 8);
    Charts.draw('c-amr-untuk', barCfg({ labels: pu.map(x => x[0]), horizontal: true, datasets: [{ label: 'Jumlah', color: COLOR.info, data: pu.map(x => x[1]) }] }), !pu.length, idx => {
      const u = pu[idx][0];
      openWork(`Peruntukan: ${u}`, rows.filter(r => r.untuk === u), 'amr-peruntukan');
    });

    this.heatDaily();
    this.heatMonthly();
    this.tblRows.set(rows.slice().sort((a, b) => b.date - a.date));
  },

  insight(rows, am, pm, best, kend) {
    const el = $('#amr-insight');
    if (!rows.length) { el.innerHTML = '<b>Tidak ada data</b> untuk kombinasi filter ini. Coba ubah filter atau klik “Atur ulang”.'; return; }
    const tu = topN(countBy(rows, r => r.unit), 1)[0], tp = topN(countBy(rows.filter(r => r.petugas !== '(tanpa nama)'), r => r.petugas), 1)[0];
    const pr = topN(countBy(rows.filter(r => r.perbaikan), r => r.perbaikan), 1)[0];
    el.innerHTML = [
      `Pada <b>${esc(this.periodLabel())}</b> terealisasi <b>${fmt(rows.length)}</b> pekerjaan: <b>${fmt(am)}</b> AMRisasi (pasang baru) dan <b>${fmt(pm)}</b> pemeliharaan.`,
      best ? `Hari tersibuk <b>${fmtDate(new Date(best[0]))}</b> dengan ${fmt(best[1])} pekerjaan.` : '',
      tu ? `ULP terbanyak: <b>${esc(Data.shortUnit(tu[0]))}</b> (${fmt(tu[1])}).` : '',
      tp ? `Petugas terbanyak: <b>${esc(tp[0])}</b> (${fmt(tp[1])}).` : '',
      pr ? `Pemeliharaan paling sering: <b>${esc(pr[0])}</b> (${fmt(pr[1])}).` : '',
      kend.length ? `Saat ini masih ada <b class="warn">${fmt(kend.length)}</b> meter bermasalah yang perlu ditindaklanjuti.` : ''
    ].filter(Boolean).join(' ');
  },

  heat(el, rowLabels, colLabels, val, onDbl) {
    const M = rowLabels.map((_, i) => colLabels.map((_, j) => val(i, j)));
    const max = Math.max(1, ...M.flat());
    const cell = (v, i, j) => v
      ? `<td class="hv" data-r="${i}" data-c="${j}" title="Klik 2× untuk lihat &amp; unduh data" style="background:rgba(99,102,241,${(0.12 + 0.78 * v / max).toFixed(2)});color:${v / max > 0.5 ? '#fff' : 'inherit'}">${v}</td>`
      : `<td class="hv z" data-r="${i}" data-c="${j}">·</td>`;
    const colSum = colLabels.map((_, j) => M.reduce((a, r) => a + r[j], 0));
    el.innerHTML = `<div class="tbl-wrap"><table class="heat"><thead><tr><th></th>${colLabels.map(c => `<th class="num">${esc(c)}</th>`).join('')}<th class="num tot">Jumlah</th></tr></thead><tbody>
      ${rowLabels.map((l, i) => `<tr><th>${esc(l)}</th>${M[i].map((v, j) => cell(v, i, j)).join('')}<td class="num tot" data-r="${i}" data-c="-1">${fmt(M[i].reduce((a, b) => a + b, 0))}</td></tr>`).join('')}
      <tr class="tot"><th>Jumlah</th>${colSum.map((v, j) => `<td class="num" data-r="-1" data-c="${j}">${v || '·'}</td>`).join('')}<td class="num" data-r="-1" data-c="-1">${fmt(colSum.reduce((a, b) => a + b, 0))}</td></tr></tbody></table></div>`;
    if (onDbl) {
      el.ondblclick = e => {
        const td = e.target.closest('td[data-r]'); if (!td) return;
        onDbl(+td.dataset.r, +td.dataset.c);
      };
    }
  },

  heatDaily() {
    const s = this.state, base = this.filtered(true);
    let y = s.year ? +s.year : null, m = s.month !== '' ? +s.month : null;
    if (y == null || m == null) {
      const last = base.reduce((a, r) => (r.year * 12 + r.month > a ? r.year * 12 + r.month : a), -1);
      if (last < 0) { $('#amr-heat-daily').innerHTML = '<div class="tbl-empty">Tidak ada data.</div>'; $('#amr-heat-title').textContent = 'Realisasi Harian per Petugas'; return; }
      if (y == null) y = Math.floor(last / 12);
      if (m == null) m = (base.filter(r => r.year === y).reduce((a, r) => Math.max(a, r.month), 0));
    }
    $('#amr-heat-title').textContent = `Realisasi Harian per Petugas — ${MONTHS[m]} ${y}`;
    const rows = base.filter(r => r.year === y && r.month === m);
    const n = new Date(y, m + 1, 0).getDate();
    const ppl = topN(countBy(rows, r => r.petugas), 99).map(x => x[0]);
    if (!ppl.length) { $('#amr-heat-daily').innerHTML = '<div class="tbl-empty">Belum ada realisasi pada bulan ini.</div>'; return; }
    const map = new Map(); rows.forEach(r => { const k = r.petugas + '|' + r.day; map.set(k, (map.get(k) || 0) + 1); });
    this.heat($('#amr-heat-daily'), ppl, Array.from({ length: n }, (_, i) => String(i + 1)), (i, j) => map.get(ppl[i] + '|' + (j + 1)) || 0, (ri, ci) => {
      const p = ri >= 0 ? ppl[ri] : null, d = ci >= 0 ? ci + 1 : null;
      const list = rows.filter(r => (!p || r.petugas === p) && (!d || r.day === d));
      Drill.open({ title: `Realisasi Harian: ${p || 'Semua Petugas'} · ${d ? d + ' ' : ''}${MONTHS[m]} ${y}`, filename: 'amr-harian', columns: this.detailColumns(), rows: list.sort((a, b) => b.date - a.date) });
    });
  },

  heatMonthly() {
    const s = this.state;
    const rows = this.rows.filter(r => (!s.unit || r.unit === s.unit) && (!s.year || r.year == s.year) && (!s.kerja || r.kerja === s.kerja) && (!s.petugas || r.petugas === s.petugas));
    $('#amr-heatm-title').textContent = `Realisasi Bulanan per ULP${s.year ? ' — ' + s.year : ''}`;
    const un = sortUnits(uniq(rows, r => r.unit));
    if (!un.length) { $('#amr-heat-monthly').innerHTML = '<div class="tbl-empty">Tidak ada data.</div>'; return; }
    const map = new Map(); rows.forEach(r => { const k = r.unit + '|' + r.month; map.set(k, (map.get(k) || 0) + 1); });
    this.heat($('#amr-heat-monthly'), un.map(Data.shortUnit), MON3, (i, j) => map.get(un[i] + '|' + j) || 0, (ri, ci) => {
      const u = ri >= 0 ? un[ri] : null, mo = ci >= 0 ? ci : null;
      const list = rows.filter(r => (!u || r.unit === u) && (mo == null || r.month === mo));
      Drill.open({ title: `Realisasi Bulanan: ${u ? Data.shortUnit(u) : 'UP3 PEKANBARU'}${mo != null ? ' — ' + MONTHS[mo] : ''}`, filename: 'amr-bulanan', columns: this.detailColumns(), rows: list.sort((a, b) => b.date - a.date) });
    });
  },

  renderKendala() {
    const k = this.filteredKendala();
    const tk = topN(countBy(k, r => r.kendala), 1)[0], tu = topN(countBy(k, r => r.unit), 1)[0], tp = topN(countBy(k, r => r.petugas), 1)[0];
    renderKpis($('#amr-kend-kpis'), [
      { icon: 'alert', label: 'Total Meter Bermasalah', value: fmt(k.length), sub: this.state.unit ? Data.shortUnit(this.state.unit) : 'UP3 Pekanbaru', tone: k.length ? 'rose' : 'green' },
      { icon: 'wrench', label: 'Kendala Terbanyak', value: tk ? esc(tk[0]) : '-', sub: tk ? `${fmt(tk[1])} meter (${fmt1(pct(tk[1], k.length))}%)` : '', tone: 'amber', vsmall: true },
      { icon: 'pin', label: 'ULP Terbanyak', value: tu ? esc(Data.shortUnit(tu[0])) : '-', sub: tu ? `${fmt(tu[1])} meter` : '', tone: 'violet' },
      { icon: 'user', label: 'Petugas Terbanyak', value: tp ? esc(tp[0]) : '-', sub: tp ? `${fmt(tp[1])} meter` : '', tone: 'slate' }
    ]);
    $$('#amr-kend-kpis .kpi-value').forEach((e, i) => { if (i) e.classList.add('txt'); });
    const openKend = (title, list) => Drill.open({ title, filename: 'amr-kendala', columns: this.kendalaDetailColumns(), rows: list });
    const kd = topN(countBy(k, r => r.kendala), 8);
    Charts.draw('c-kend-jenis', doughnutCfg(kd.map(x => x[0]), kd.map(x => x[1])), !kd.length, idx => {
      const x = kd[idx][0]; openKend(`Kendala: ${x}`, k.filter(r => r.kendala === x));
    });
    const kUnitMap = countBy(k, r => r.unit);
    const un = sortUnits([...kUnitMap.keys()]);
    Charts.draw('c-kend-unit', barCfg({ labels: un.map(Data.shortUnit), horizontal: true, datasets: [{ label: 'Meter', color: COLOR.bad, data: un.map(u => kUnitMap.get(u)) }] }), !un.length, idx => {
      const u = un[idx]; openKend(`Kendala ${Data.shortUnit(u)}`, k.filter(r => r.unit === u));
    });
    const pe = topN(countBy(k, r => r.petugas), 10);
    Charts.draw('c-kend-petugas', barCfg({ labels: pe.map(x => x[0]), horizontal: true, datasets: [{ label: 'Meter', color: COLOR.info, data: pe.map(x => x[1]) }] }), !pe.length, idx => {
      const p = pe[idx][0]; openKend(`Kendala Petugas: ${p}`, k.filter(r => r.petugas === p));
    });
    const mk = topN(countBy(k.filter(r => r.merk), r => r.merk), 6);
    Charts.draw('c-kend-merk', doughnutCfg(mk.map(x => x[0]), mk.map(x => x[1])), !mk.length, idx => {
      const m = mk[idx][0]; openKend(`Kendala Merk: ${m}`, k.filter(r => r.merk === m));
    });
    this.tblKendala.set(k);
    $('#amr-kend-n').textContent = fmt(this.kendala.length);
  }
};
