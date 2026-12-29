/* =====================================================================
   VIEW: Monitoring Ganti Meter KPI (DATA & TARGET)
   Lazy-load saat tab dibuka karena sheet DATA berukuran ~18 MB.
   ===================================================================== */
const GmKpi = {
  rows: [], target: new Map(), loaded: false, loading: false, sebabMode: 'both',
  state: { unit: '', year: '', month: '', layanan: '', sebab: '', usiaBucket: '' },
  AGE_ORDER: ['≤ 5 th', '6 - 10 th', '11 - 15 th', '16 - 20 th', '21 - 25 th', '> 25 th', 'Thn Tdk Valid'],
  AGE_COLORS: ['#10b981', '#06b6d4', '#6366f1', '#f59e0b', '#f97316', '#ef4444', '#94a3b8'],

  columns() {
    return [
      { key: 'date', label: 'Tgl Peremajaan', text: r => fmtDate(r.date), sortVal: r => +r.date },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'pdl', label: 'No PDL' },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'layanan', label: 'Layanan', html: r => badge(r.layanan, r.layanan === 'Pascabayar' ? 'info' : 'warn') },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => fmt(r.daya), sortVal: r => +r.daya || 0 },
      { key: 'sebab', label: 'Sebab Ganti Meter' },
      { key: 'merkLama', label: 'Meter Lama', text: r => [r.merkLama, r.tipeLama, r.noLama].filter(Boolean).join(' · ') },
      { key: 'thLama', label: 'Thn Buat Lama', cls: 'num' },
      { key: 'usia', label: 'Usia (th)', cls: 'num', text: r => (r.usia == null ? '-' : r.usia), sortVal: r => (r.usia == null ? -1 : r.usia), html: r => (r.usia == null ? '<span class="muted">-</span>' : badge(r.usia + ' th', r.usia > 15 ? 'bad' : r.usia > 10 ? 'warn' : 'ok')) },
      { key: 'merkBaru', label: 'Meter Baru', text: r => [r.merkBaru, r.tipeBaru, r.noBaru].filter(Boolean).join(' · ') },
      { key: 'thBaru', label: 'Thn Buat Baru', cls: 'num' },
      { key: 'petugas', label: 'Petugas' },
      { key: 'jenisMeter', label: 'Jenis Meter' }
    ];
  },

  init() {
    this.tblAll = new DataTable($('#gm-tbl'), { filename: 'ganti-meter-kpi', pageSize: 15, columns: this.columns() });
    $('#gm-sebab-tabs').onclick = e => {
      const b = e.target.closest('button[data-m]'); if (!b) return;
      this.sebabMode = b.dataset.m;
      $$('#gm-sebab-tabs button').forEach(x => x.classList.toggle('active', x === b));
      this.renderSebab(this.filtered());
    };
  },

  load(dataRes, targetRes) {
    this.rows = Data.parseGmData(dataRes.rows);
    this.target = Data.parseGmTarget(targetRes.rows);
    if (!this.loaded) {
      const years = uniq(this.rows, r => r.year).sort((a, b) => a - b);
      this.state.year = String(years[years.length - 1] || '');
    }
    this.loaded = true;
    this.paintFilters();
    this.render();
  },

  paintFilters() {
    const r = this.rows;
    buildFilters($('#gm-filters'), [
      { key: 'unit', label: 'ULP', options: sortUnits(uniq(r, x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
      { key: 'year', label: 'Tahun', options: uniq(r, x => x.year).sort(), default: this.state.year },
      { key: 'month', label: 'Bulan (Peremajaan)', options: MONTHS.map((m, i) => ({ value: i, text: m })) },
      { key: 'layanan', label: 'Layanan', options: ['Pascabayar', 'Prabayar', 'Lainnya'].filter(k => r.some(x => x.layanan === k)) },
      { key: 'sebab', label: 'Sebab Ganti Meter', options: topN(countBy(r, x => x.sebab), 40).map(x => x[0]) },
      { key: 'usiaBucket', label: 'Usia Meter Lama', options: this.AGE_ORDER.filter(k => r.some(x => x.usiaBucket === k)) }
    ], this.state, () => this.render());
  },

  filtered({ ignoreUnit = false, ignoreMonth = false } = {}) {
    const s = this.state;
    return this.rows.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) &&
      (!s.year || r.year == s.year) &&
      (ignoreMonth || s.month === '' || r.month == s.month) &&
      (!s.layanan || r.layanan === s.layanan) &&
      (!s.sebab || r.sebab === s.sebab) &&
      (!s.usiaBucket || r.usiaBucket === s.usiaBucket));
  },

  periodLabel() {
    const s = this.state;
    if (s.month !== '' && s.year) return `${MONTHS[s.month]} ${s.year}`;
    if (s.month !== '') return MONTHS[s.month];
    return s.year ? `tahun ${s.year}` : 'seluruh periode';
  },

  /** Hitung target per ULP sesuai bulan aktif (atau s/d bulan data terakhir bila bulan = Semua) */
  targetForUnit(u, activeMonths) {
    const arr = this.target.get(u);
    if (!arr) return { sdBln: 0, thn: 0 };
    const thn = arr.reduce((a, b) => a + b, 0);
    if (this.state.month !== '') return { sdBln: arr[+this.state.month] || 0, thn };
    let sd = 0;
    activeMonths.forEach(m => (sd += arr[m] || 0));
    return { sdBln: sd || thn, thn };
  },

  activeMonthsFor(rows) {
    const set = new Set();
    rows.forEach(r => set.add(r.month));
    if (!set.size) return [];
    const maxM = Math.max(...set);
    // Kumulatif Jan s/d bulan terbaru yg ada datanya (mis. Jan–Nov)
    return Array.from({ length: maxM + 1 }, (_, i) => i);
  },

  pickUnit(u) {
    this.state.unit = !u || this.state.unit === u ? '' : u;
    const sel = $('#gm-filters select[data-k="unit"]');
    if (sel) sel.value = this.state.unit;
    this.render();
  },

  openDrill(title, list, fn = 'ganti-meter-rincian') {
    Drill.open({ title, filename: fn, columns: this.columns(), rows: list.slice().sort((a, b) => +b.date - +a.date) });
  },

  render() {
    const rows = this.filtered();
    const n = rows.length;
    let pasca = 0, pra = 0, usiaSum = 0, usiaCnt = 0, tua15 = 0;
    for (const r of rows) {
      if (r.layanan === 'Pascabayar') pasca++;
      else if (r.layanan === 'Prabayar') pra++;
      if (r.usia != null) { usiaSum += r.usia; usiaCnt++; if (r.usia > 15) tua15++; }
    }
    const avgUsia = usiaCnt ? usiaSum / usiaCnt : 0;
    const activeMonths = this.activeMonthsFor(this.filtered({ ignoreUnit: true }));
    const unitsScope = this.state.unit ? [this.state.unit] : sortUnits([...new Set([...UNIT_ORDER, ...this.target.keys()])]);
    const totTargetSd = unitsScope.reduce((a, u) => a + this.targetForUnit(u, activeMonths).sdBln, 0);
    const totTargetThn = unitsScope.reduce((a, u) => a + this.targetForUnit(u, activeMonths).thn, 0);
    const capaiPct = pct(n, totTargetSd);
    const topSebab = topN(countBy(rows, r => r.sebab), 1)[0];

    renderKpis($('#gm-kpis'), [
      { icon: 'check', label: 'Total Realisasi Ganti Meter', value: fmt(n), sub: `${this.periodLabel()} (berdasarkan tgl peremajaan)`, tone: 'indigo' },
      { icon: 'trend', label: this.state.month !== '' ? 'Target Bulan Ini' : `Target s/d ${MON3[activeMonths[activeMonths.length - 1] ?? 11]}`, value: `${fmt1(capaiPct)}%`, sub: `${fmt(n)} dari target ${fmt(totTargetSd)} (1 thn: ${fmt(totTargetThn)})`, tone: capaiPct >= 100 ? 'green' : capaiPct >= 80 ? 'amber' : 'rose', bar: capaiPct },
      { icon: 'plug', label: 'Pascabayar', value: fmt(pasca), sub: `${fmt1(pct(pasca, n))}% dari realisasi`, tone: 'cyan' },
      { icon: 'bolt', label: 'Prabayar', value: fmt(pra), sub: `${fmt1(pct(pra, n))}% dari realisasi`, tone: 'amber' },
      { icon: 'clock', label: 'Rata-rata Usia Meter Diganti', value: `${fmt1(avgUsia)} th`, sub: `${fmt(tua15)} meter berusia > 15 th (${fmt1(pct(tua15, usiaCnt))}%)`, tone: 'violet' },
      { icon: 'wrench', label: 'Sebab Terbanyak', value: topSebab ? esc(topSebab[0]) : '-', sub: topSebab ? `${fmt(topSebab[1])} meter (${fmt1(pct(topSebab[1], n))}%)` : '', tone: 'rose' }
    ]);
    $$('#gm-kpis .kpi-value').forEach((e, i) => { if (i === 5) e.classList.add('txt'); });

    const topU = topN(countBy(rows, r => r.unit), 1)[0];
    $('#gm-insight').innerHTML = n
      ? `Pada <b>${esc(this.periodLabel())}</b> terealisasi <b>${fmt(n)}</b> penggantian meter (<b class="${capaiPct >= 100 ? 'ok' : 'warn'}">${fmt1(capaiPct)}%</b> terhadap target <b>${fmt(totTargetSd)}</b>): <b>${fmt(pasca)}</b> Pascabayar dan <b>${fmt(pra)}</b> Prabayar. Rata-rata usia meter yang diganti <b>${fmt1(avgUsia)} tahun</b>.${topU ? ` Realisasi terbanyak: <b>${esc(Data.shortUnit(topU[0]))}</b> (${fmt(topU[1])}).` : ''}${topSebab ? ` Sebab utama: <b>${esc(topSebab[0])}</b> (${fmt(topSebab[1])}).` : ''}`
      : '<b>Tidak ada data</b> untuk kombinasi filter ini.';

    this.renderRekapUlp(activeMonths);
    this.renderRekapUsia();
    this.renderSebab(rows);
    this.charts(rows, activeMonths);
    this.tblAll.set(rows.slice().sort((a, b) => +b.date - +a.date));
  },

  renderRekapUlp(activeMonths) {
    const el = $('#gm-rekap-ulp');
    const scoped = this.filtered({ ignoreUnit: true, ignoreMonth: true });
    const units = sortUnits([...new Set([...UNIT_ORDER, ...uniq(scoped, r => r.unit)])]);
    const byUnit = new Map();
    for (const r of scoped) {
      let arr = byUnit.get(r.unit);
      if (!arr) { arr = []; byUnit.set(r.unit, arr); }
      arr.push(r);
    }
    const rows = units.map(u => {
      const list = byUnit.get(u) || [];
      const m = new Array(12).fill(0);
      let pasca = 0, pra = 0, realActive = 0;
      for (const r of list) {
        m[r.month]++;
        if (this.state.month === '' || r.month == this.state.month) {
          realActive++;
          if (r.layanan === 'Pascabayar') pasca++;
          else if (r.layanan === 'Prabayar') pra++;
        }
      }
      const tg = this.targetForUnit(u, activeMonths);
      return { unit: u, kode: UNIT_KODE[u] || '', m, real: realActive, tgSd: tg.sdBln, tgThn: tg.thn, pct: pct(realActive, tg.sdBln), pasca, pra };
    });

    const tot = { unit: '', m: new Array(12).fill(0), real: 0, tgSd: 0, tgThn: 0, pasca: 0, pra: 0 };
    for (const r of rows) {
      for (let i = 0; i < 12; i++) tot.m[i] += r.m[i];
      for (const k of ['real', 'tgSd', 'tgThn', 'pasca', 'pra']) tot[k] += r[k];
    }
    tot.pct = pct(tot.real, tot.tgSd);

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted ${cls}" data-col="${col}">-</td>`);
    const renderRow = (r, isTot) => {
      const tone = r.pct >= 100 ? 'ok' : r.pct >= 80 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && this.state.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${r.kode} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        ${r.m.map((v, i) => dash(v, 'm' + i, i === 0 ? 'sep' : '')).join('')}
        <td class="num sep" data-col="real"><b>${r.real ? fmt(r.real) : '-'}</b></td>
        <td class="num">${fmt(r.tgSd)}</td>
        <td class="num">${fmt(r.tgThn)}</td>
        <td class="num" data-col="real">${r.tgSd ? `<span class="badge ${tone}">${fmt1(r.pct)}%</span>` : '<span class="muted">-</span>'}</td>
        ${dash(r.pasca, 'pasca', 'sep')}${dash(r.pra, 'pra')}
      </tr>`;
    };

    const tgLabel = this.state.month !== '' ? `TARGET ${MON3[+this.state.month].toUpperCase()}` : `TARGET s/d ${MON3[activeMonths[activeMonths.length - 1] ?? 11].toUpperCase()}`;
    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr>
          <th rowspan="2">ULP</th>
          <th colspan="12" class="grp sep">REALISASI PER BULAN (TGL PEREMAJAAN)</th>
          <th colspan="4" class="grp sep">PENCAPAIAN TARGET</th>
          <th colspan="2" class="grp sep">LAYANAN</th>
        </tr>
        <tr>
          ${MON3.map((m, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${m.toUpperCase()}</th>`).join('')}
          <th class="num sep">REALISASI</th><th class="num">${tgLabel}</th><th class="num">TARGET 1 THN</th><th class="num">% CAPAI</th>
          <th class="num sep">PASCABAYAR</th><th class="num">PRABAYAR</th>
        </tr>
      </thead>
      <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
    </table></div>`;

    bindRekapEvents(el, u => this.pickUnit(u), (u, col) => {
      const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const byU = scoped.filter(r => !u || r.unit === u);
      if (col.startsWith('m')) {
        const mo = +col.slice(1);
        this.openDrill(`Realisasi ${MONTHS[mo]} — ${uLabel}`, byU.filter(r => r.month === mo), `gm-${MON3[mo].toLowerCase()}`);
      } else {
        const act = byU.filter(r => this.state.month === '' || r.month == this.state.month);
        if (col === 'pasca') this.openDrill(`Realisasi Pascabayar — ${uLabel}`, act.filter(r => r.layanan === 'Pascabayar'), 'gm-pascabayar');
        else if (col === 'pra') this.openDrill(`Realisasi Prabayar — ${uLabel}`, act.filter(r => r.layanan === 'Prabayar'), 'gm-prabayar');
        else this.openDrill(`Semua Realisasi — ${uLabel}`, act, 'gm-realisasi');
      }
    });
  },

  renderRekapUsia() {
    const el = $('#gm-rekap-usia');
    const scoped = this.filtered({ ignoreUnit: true });
    const units = sortUnits([...new Set([...UNIT_ORDER, ...uniq(scoped, r => r.unit)])]);
    const byUnit = new Map();
    for (const r of scoped) {
      let arr = byUnit.get(r.unit);
      if (!arr) { arr = []; byUnit.set(r.unit, arr); }
      arr.push(r);
    }
    const rows = units.map(u => {
      const list = byUnit.get(u) || [];
      const b = new Array(this.AGE_ORDER.length).fill(0);
      let uSum = 0, uCnt = 0;
      for (const r of list) {
        const ix = this.AGE_ORDER.indexOf(r.usiaBucket);
        if (ix >= 0) b[ix]++;
        if (r.usia != null) { uSum += r.usia; uCnt++; }
      }
      return { unit: u, kode: UNIT_KODE[u] || '', b, tot: list.length, avg: uCnt ? uSum / uCnt : 0, uSum, uCnt };
    });

    const tot = { b: new Array(this.AGE_ORDER.length).fill(0), tot: 0, uSum: 0, uCnt: 0 };
    for (const r of rows) {
      for (let i = 0; i < r.b.length; i++) tot.b[i] += r.b[i];
      tot.tot += r.tot; tot.uSum += r.uSum; tot.uCnt += r.uCnt;
    }
    tot.avg = tot.uCnt ? tot.uSum / tot.uCnt : 0;

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted ${cls}" data-col="${col}">-</td>`);
    const renderRow = (r, isTot) => `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && this.state.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
      <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${r.kode} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
      ${r.b.map((v, i) => dash(v, 'a' + i, i === 0 ? 'sep' : '')).join('')}
      <td class="num sep" data-col="tot"><b>${r.tot ? fmt(r.tot) : '-'}</b></td>
      <td class="num">${r.uCnt ? fmt1(r.avg) + ' th' : '-'}</td>
    </tr>`;

    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr><th rowspan="2">ULP</th><th colspan="7" class="grp sep">KELOMPOK USIA METER YANG DIGANTI</th><th colspan="2" class="grp sep">RINGKASAN</th></tr>
        <tr>${this.AGE_ORDER.map((a, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${esc(a.toUpperCase())}</th>`).join('')}<th class="num sep">TOTAL</th><th class="num">RATA² USIA</th></tr>
      </thead>
      <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
    </table></div>`;

    bindRekapEvents(el, u => this.pickUnit(u), (u, col) => {
      const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const byU = scoped.filter(r => !u || r.unit === u);
      if (col.startsWith('a')) {
        const bLabel = this.AGE_ORDER[+col.slice(1)];
        this.openDrill(`Usia ${bLabel} — ${uLabel}`, byU.filter(r => r.usiaBucket === bLabel), 'gm-usia');
      } else {
        this.openDrill(`Semua Usia Meter — ${uLabel}`, byU, 'gm-usia-all');
      }
    });
  },

  renderSebab(rows) {
    const mode = this.sebabMode;
    const activeRows = mode === 'both' ? rows : rows.filter(r => r.layanan === (mode === 'pasca' ? 'Pascabayar' : 'Prabayar'));
    const map = new Map();
    for (const r of activeRows) {
      let s = map.get(r.sebab);
      if (!s) { s = { sebab: r.sebab, pasca: 0, pra: 0, lain: 0, tot: 0 }; map.set(r.sebab, s); }
      s.tot++;
      if (r.layanan === 'Pascabayar') s.pasca++;
      else if (r.layanan === 'Prabayar') s.pra++;
      else s.lain++;
    }
    const list = [...map.values()].sort((a, b) => b.tot - a.tot);
    const grand = list.reduce((a, x) => a + x.tot, 0);

    // Grafik Sebab Ganti Meter (Top 10)
    const top10 = list.slice(0, 10);
    const ds = mode === 'both'
      ? [
          { label: 'Pascabayar', color: COLOR.cyan, data: top10.map(x => x.pasca) },
          { label: 'Prabayar', color: COLOR.warn, data: top10.map(x => x.pra) }
        ]
      : [{ label: mode === 'pasca' ? 'Pascabayar' : 'Prabayar', color: mode === 'pasca' ? COLOR.cyan : COLOR.warn, data: top10.map(x => x.tot) }];
    Charts.draw('c-gm-sebab', barCfg({ labels: top10.map(x => x.sebab), horizontal: true, stacked: mode === 'both', datasets: ds }), !top10.length, (idx, dsIdx) => {
      const sb = top10[idx].sebab;
      const lay = mode === 'both' ? (dsIdx === 0 ? 'Pascabayar' : 'Prabayar') : (mode === 'pasca' ? 'Pascabayar' : 'Prabayar');
      this.openDrill(`${sb} (${lay})`, activeRows.filter(r => r.sebab === sb && r.layanan === lay), 'gm-sebab');
    });

    // Tabel Rekap Sebab Ganti Meter
    const el = $('#gm-rekap-sebab');
    const dash = (n, col) => (n ? `<td class="num" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted" data-col="${col}">-</td>`);
    const rowHtml = (r, isTot) => `<tr class="${isTot ? 'tot' : ''}" data-sb="${isTot ? '' : esc(r.sebab)}">
      <th>${isTot ? 'TOTAL' : esc(r.sebab)}</th>
      ${mode !== 'pra' ? dash(r.pasca, 'pasca') : ''}
      ${mode !== 'pasca' ? dash(r.pra, 'pra') : ''}
      <td class="num sep" data-col="tot"><b>${fmt(r.tot)}</b></td>
      <td class="num">${fmt1(pct(r.tot, grand))}%</td>
    </tr>`;
    const tot = list.reduce((a, r) => ({ pasca: a.pasca + r.pasca, pra: a.pra + r.pra, tot: a.tot + r.tot }), { pasca: 0, pra: 0, tot: 0 });
    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead><tr>
        <th>SEBAB GANTI METER</th>
        ${mode !== 'pra' ? '<th class="num">PASCABAYAR</th>' : ''}
        ${mode !== 'pasca' ? '<th class="num">PRABAYAR</th>' : ''}
        <th class="num sep">TOTAL</th><th class="num">%</th>
      </tr></thead>
      <tbody>${list.map(r => rowHtml(r, false)).join('')}${rowHtml(tot, true)}</tbody>
    </table></div>`;
    el.ondblclick = e => {
      const td = e.target.closest('td[data-col]'); if (!td) return;
      const tr = td.closest('tr[data-sb]'); if (!tr) return;
      const sb = tr.dataset.sb, col = td.dataset.col;
      const lay = col === 'pasca' ? 'Pascabayar' : col === 'pra' ? 'Prabayar' : '';
      const res = activeRows.filter(r => (!sb || r.sebab === sb) && (!lay || r.layanan === lay));
      this.openDrill(`${sb || 'Semua Sebab'}${lay ? ' — ' + lay : ''}`, res, 'gm-sebab-detail');
    };
  },

  charts(rows, activeMonths) {
    // Agregasi satu lintasan agar cepat untuk 27 ribu+ baris
    const mTrend = new Map(), mUnit = new Map(), mAge = new Map(), mMerk = new Map();
    let pasca = 0, pra = 0, lain = 0;
    for (const r of rows) {
      const km = r.year * 12 + r.month;
      const t = mTrend.get(km) || { pasca: 0, pra: 0 };
      if (r.layanan === 'Pascabayar') { pasca++; t.pasca++; }
      else if (r.layanan === 'Prabayar') { pra++; t.pra++; }
      else lain++;
      mTrend.set(km, t);
      mUnit.set(r.unit, (mUnit.get(r.unit) || 0) + 1);
      mAge.set(r.usiaBucket, (mAge.get(r.usiaBucket) || 0) + 1);
      if (r.merkLama) mMerk.set(r.merkLama, (mMerk.get(r.merkLama) || 0) + 1);
    }

    // 1) Tren bulanan (Pascabayar vs Prabayar)
    const keys = [...mTrend.keys()].sort((a, b) => a - b);
    const labels = keys.map(k => `${MON3[k % 12]} ${String(Math.floor(k / 12)).slice(2)}`);
    Charts.draw('c-gm-trend', barCfg({
      labels, stacked: true,
      datasets: [
        { label: 'Pascabayar', color: COLOR.cyan, data: keys.map(k => mTrend.get(k).pasca) },
        { label: 'Prabayar', color: COLOR.warn, data: keys.map(k => mTrend.get(k).pra) }
      ]
    }), !rows.length, (idx, dsIdx) => {
      const k = keys[idx], lay = dsIdx === 0 ? 'Pascabayar' : 'Prabayar';
      this.openDrill(`${lay} (${labels[idx]})`, rows.filter(r => r.layanan === lay && r.year * 12 + r.month === k), 'gm-tren');
    });

    // 2) Target vs Realisasi per ULP
    const units = sortUnits([...new Set([...UNIT_ORDER, ...mUnit.keys()])]).filter(u => mUnit.has(u) || this.target.has(u));
    Charts.draw('c-gm-ulp', barCfg({
      labels: units.map(Data.shortUnit), horizontal: true,
      datasets: [
        { label: 'Realisasi', color: COLOR.ok, data: units.map(u => mUnit.get(u) || 0) },
        { label: 'Target', color: COLOR.info, data: units.map(u => this.targetForUnit(u, activeMonths).sdBln) }
      ]
    }), !units.length, idx => {
      const u = units[idx];
      this.openDrill(`Realisasi ${Data.shortUnit(u)}`, rows.filter(r => r.unit === u), 'gm-ulp');
    });

    // 3) Usia Meter yang Diganti
    const ageCounts = this.AGE_ORDER.map(a => mAge.get(a) || 0);
    Charts.draw('c-gm-usia', barCfg({
      labels: this.AGE_ORDER,
      datasets: [{ label: 'Meter Diganti', backgroundColor: this.AGE_COLORS, data: ageCounts }]
    }), !rows.length, idx => {
      const a = this.AGE_ORDER[idx];
      this.openDrill(`Usia Meter Lama: ${a}`, rows.filter(r => r.usiaBucket === a), 'gm-usia');
    });

    // 4) Proporsi Pascabayar vs Prabayar
    const lLabels = ['Pascabayar', 'Prabayar'], lVals = [pasca, pra], lCols = [COLOR.cyan, COLOR.warn];
    if (lain) { lLabels.push('Lainnya'); lVals.push(lain); lCols.push(COLOR.mute); }
    Charts.draw('c-gm-layanan', doughnutCfg(lLabels, lVals, lCols), !rows.length, idx => {
      const lay = lLabels[idx];
      this.openDrill(`Layanan: ${lay}`, rows.filter(r => r.layanan === lay), 'gm-layanan');
    });

    // 5) Merk Meter Lama yang Diganti
    const mk = topN(mMerk, 10);
    Charts.draw('c-gm-merk', barCfg({
      labels: mk.map(x => x[0]), horizontal: true,
      datasets: [{ label: 'Meter Diganti', color: COLOR.info, data: mk.map(x => x[1]) }]
    }), !mk.length, idx => {
      const m = mk[idx][0];
      this.openDrill(`Merk Meter Lama: ${m}`, rows.filter(r => r.merkLama === m), 'gm-merk');
    });
  }
};
