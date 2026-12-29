/* =====================================================================
   VIEW: Monitoring LBKB (Laporan Bulanan Kelainan Baca Meter)
   ===================================================================== */
const Lbkb = {
  rows: [], loaded: false, minRep: 2,
  state: { unit: '', year: '', month: '', sebab: '', status: '', tarif: '' },
  SEBAB_COLOR: { 'Meter Macet': '#ef4444', 'Cover Meter Buram': '#f59e0b', 'Kwh Meter Tidak Ada': '#6366f1' },

  columns() {
    return [
      { key: 'blth', label: 'BLTH', text: r => `${MON3[r.month]} ${r.year}`, sortVal: r => +r.blth },
      { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
      { key: 'idpel', label: 'ID Pelanggan' },
      { key: 'nama', label: 'Nama Pelanggan' },
      { key: 'alamat', label: 'Alamat' },
      { key: 'tarif', label: 'Tarif' },
      { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => fmt(r.daya), sortVal: r => +r.daya || 0 },
      { key: 'sebab', label: 'Penyebab (Kode Baca)' },
      { key: 'kddk', label: 'KDDK' },
      { key: 'ketRaw', label: 'Ket Ganti', text: r => (r.done ? 'Sudah Diganti' : r.ketRaw), html: r => badge(r.done ? 'Sudah Diganti' : r.ketRaw, r.done ? 'ok' : 'warn') },
      { key: 'tgl', label: 'Tgl Ganti', text: r => (r.tgl ? fmtDate(r.tgl) : r.tglRaw || '-'), sortVal: r => (r.tgl ? +r.tgl : 0) }
    ];
  },

  init() {
    this.tblAll = new DataTable($('#lbkb-tbl'), { filename: 'lbkb-semua', pageSize: 15, columns: this.columns() });
    this.tblRepeat = new DataTable($('#lbkb-repeat-tbl'), {
      filename: 'lbkb-idpel-berulang', pageSize: 15, empty: 'Tidak ada ID pelanggan berulang pada filter ini.',
      columns: [
        { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
        { key: 'idpel', label: 'ID Pelanggan' },
        { key: 'nama', label: 'Nama Pelanggan' },
        { key: 'alamat', label: 'Alamat' },
        { key: 'tarifDaya', label: 'Tarif / Daya', text: r => `${r.tarif || '-'} / ${fmt(r.daya)}` },
        { key: 'count', label: 'Jml', cls: 'num', sortVal: r => r.count, html: r => badge(`${r.count}×`, r.count >= 4 ? 'bad' : r.count === 3 ? 'warn' : 'info') },
        ...MON3.map((m, i) => ({
          key: 'm' + i, label: m, cls: 'num', search: false,
          text: r => (r.m[i] ? (r.m[i] > 1 ? `${r.m[i]}×` : '✓') : ''),
          sortVal: r => r.m[i],
          html: r => (r.m[i] ? `<span class="badge ok">${r.m[i] > 1 ? `${r.m[i]}×` : '✓'}</span>` : '<span class="muted">-</span>')
        })),
        { key: 'bulanText', label: 'Bulan Berulang' },
        { key: 'sebabText', label: 'Penyebab' }
      ]
    });
    $('#lbkb-repeat-tabs').onclick = e => {
      const b = e.target.closest('button[data-min]'); if (!b) return;
      this.minRep = +b.dataset.min;
      $$('#lbkb-repeat-tabs button').forEach(x => x.classList.toggle('active', x === b));
      this.renderRepeat();
    };
    $('#lbkb-repeat-tbl').ondblclick = e => {
      const tr = e.target.closest('tbody tr'); if (!tr) return;
      const idx = [...tr.parentNode.children].indexOf(tr);
      const row = this.tblRepeat.view().slice(this.tblRepeat.page * this.tblRepeat.pageSize)[idx];
      if (row) this.openRepeatDrill(`Riwayat LBKB: ${row.idpel} — ${row.nama}`, [row], `lbkb-${row.idpel}`);
    };
  },

  load(res) {
    this.rows = Data.parseLbkb(res.rows);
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
    buildFilters($('#lbkb-filters'), [
      { key: 'unit', label: 'ULP', options: sortUnits(uniq(r, x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
      { key: 'year', label: 'Tahun', options: uniq(r, x => x.year).sort(), default: this.state.year },
      { key: 'month', label: 'Bulan (BLTH)', options: MONTHS.map((m, i) => ({ value: i, text: m })) },
      { key: 'sebab', label: 'Penyebab', options: uniq(r, x => x.sebab).sort() },
      { key: 'status', label: 'Ket Ganti', options: [{ value: 'done', text: 'Sudah Diganti' }, { value: 'pending', text: 'Belum / Lainnya' }] },
      { key: 'tarif', label: 'Tarif', options: uniq(r, x => x.tarif).sort() }
    ], this.state, () => this.render());
  },

  filtered({ ignoreUnit = false, ignoreMonth = false } = {}) {
    const s = this.state;
    return this.rows.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) &&
      (!s.year || r.year == s.year) &&
      (ignoreMonth || s.month === '' || r.month == s.month) &&
      (!s.sebab || r.sebab === s.sebab) &&
      (!s.status || (s.status === 'done' ? r.done : !r.done)) &&
      (!s.tarif || r.tarif === s.tarif));
  },

  periodLabel() {
    const s = this.state;
    if (s.month !== '' && s.year) return `${MONTHS[s.month]} ${s.year}`;
    if (s.month !== '') return MONTHS[s.month];
    return s.year ? `tahun ${s.year}` : 'seluruh periode';
  },

  buildRepeats(rows, minCount = 2) {
    const byId = new Map();
    for (const r of rows) {
      let g = byId.get(r.idpel);
      if (!g) {
        g = { idpel: r.idpel, nama: r.nama, unit: r.unit, alamat: r.alamat, tarif: r.tarif, daya: r.daya, count: 0, m: new Array(12).fill(0), sebabs: new Set(), rows: [] };
        byId.set(r.idpel, g);
      }
      g.count++;
      g.m[r.month]++;
      g.sebabs.add(r.sebab);
      g.rows.push(r);
    }
    const list = [];
    for (const g of byId.values()) {
      if (g.count < minCount) continue;
      const bulanIdx = [];
      for (let i = 0; i < 12; i++) if (g.m[i]) bulanIdx.push(MON3[i]);
      g.bulanText = bulanIdx.join(', ');
      g.sebabText = [...g.sebabs].join(', ');
      list.push(g);
    }
    return list.sort((a, b) => b.count - a.count || a.idpel.localeCompare(b.idpel));
  },

  repeatDetailColumns() {
    return [
      ...this.columns(),
      { key: 'repCount', label: 'Jml Berulang', cls: 'num', sortVal: r => r.repCount, html: r => badge(`${r.repCount}×`, r.repCount >= 4 ? 'bad' : r.repCount === 3 ? 'warn' : 'info') },
      { key: 'bulanBerulang', label: 'Bulan Berulang (Jan–Des)' }
    ];
  },

  openRepeatDrill(title, groups, filename = 'lbkb-berulang') {
    const rows = groups.flatMap(g => g.rows.map(r => ({ ...r, repCount: g.count, bulanBerulang: g.bulanText })))
      .sort((a, b) => b.repCount - a.repCount || a.idpel.localeCompare(b.idpel) || +a.blth - +b.blth);
    Drill.open({ title, filename, columns: this.repeatDetailColumns(), rows, sub: `${fmt(groups.length)} IDPEL berulang (${fmt(rows.length)} kejadian) — klik "Unduh Excel (.xlsx)" untuk menyimpan` });
  },

  openDrill(title, list, filename = 'lbkb-rincian') {
    Drill.open({ title, filename, columns: this.columns(), rows: list.slice().sort((a, b) => +b.blth - +a.blth) });
  },

  pickUnit(u) {
    this.state.unit = !u || this.state.unit === u ? '' : u;
    const sel = $('#lbkb-filters select[data-k="unit"]');
    if (sel) sel.value = this.state.unit;
    this.render();
  },

  render() {
    const rows = this.filtered();
    const done = rows.filter(r => r.done).length, pend = rows.length - done;
    const uniqIds = new Set(rows.map(r => r.idpel)).size;
    // Hitung berulang lintas bulan (pakai periode tahun & filter non-bulan agar berulang antar bulan terlihat)
    const baseYearRows = this.filtered({ ignoreMonth: true });
    const rep2 = this.buildRepeats(baseYearRows, 2);
    const repEvents = rep2.reduce((a, g) => a + g.count, 0);
    const topSebab = topN(countBy(rows, r => r.sebab), 1)[0];

    renderKpis($('#lbkb-kpis'), [
      { icon: 'doc', label: 'Total Kelainan (LBKB)', value: fmt(rows.length), sub: this.periodLabel(), tone: 'indigo' },
      { icon: 'check', label: 'Sudah Diganti', value: fmt(done), sub: `${fmt1(pct(done, rows.length))}% tertangani`, tone: 'green', bar: pct(done, rows.length) },
      { icon: 'clock', label: 'Belum / Lainnya', value: fmt(pend), sub: pend ? 'Perlu tindak lanjut' : 'Semua sudah diganti', tone: pend ? 'amber' : 'green' },
      { icon: 'user', label: 'ID Pelanggan Unik', value: fmt(uniqIds), sub: `dari ${fmt(rows.length)} kejadian`, tone: 'cyan' },
      { icon: 'alert', label: 'IDPEL Berulang (≥ 2×)', value: fmt(rep2.length), sub: `${fmt(repEvents)} kejadian berulang`, tone: rep2.length ? 'rose' : 'green', hint: 'Pelanggan yang mengalami LBKB minimal 2 kali dalam tahun terpilih' },
      { icon: 'wrench', label: 'Penyebab Terbanyak', value: topSebab ? esc(topSebab[0]) : '-', sub: topSebab ? `${fmt(topSebab[1])} kasus (${fmt1(pct(topSebab[1], rows.length))}%)` : '', tone: 'violet' }
    ]);
    $$('#lbkb-kpis .kpi-value').forEach((e, i) => { if (i === 5) e.classList.add('txt'); });

    const topU = topN(countBy(rows, r => r.unit), 1)[0];
    $('#lbkb-insight').innerHTML = rows.length
      ? `Pada <b>${esc(this.periodLabel())}</b> tercatat <b>${fmt(rows.length)}</b> kasus LBKB pada <b>${fmt(uniqIds)}</b> pelanggan (<b class="ok">${fmt1(pct(done, rows.length))}%</b> sudah diganti). Penyebab terbanyak: <b>${esc(topSebab[0])}</b> (${fmt(topSebab[1])}).${topU ? ` ULP terbanyak: <b>${esc(Data.shortUnit(topU[0]))}</b> (${fmt(topU[1])}).` : ''} Terdapat <b class="warn">${fmt(rep2.length)}</b> ID pelanggan berulang ≥ 2 kali.`
      : '<b>Tidak ada data</b> untuk kombinasi filter ini.';

    this.rekapUlp();
    this.renderRepeat();
    this.charts(rows, baseYearRows, rep2);
    this.tblAll.set(rows.slice().sort((a, b) => +b.blth - +a.blth));
  },

  rekapUlp() {
    const el = $('#lbkb-rekap-ulp');
    const scoped = this.filtered({ ignoreUnit: true, ignoreMonth: true });
    const repByUnit = new Map();
    for (const g of this.buildRepeats(scoped, 2)) {
      let arr = repByUnit.get(g.unit);
      if (!arr) { arr = []; repByUnit.set(g.unit, arr); }
      arr.push(...g.rows);
    }
    const repCountByUnit = new Map();
    for (const g of this.buildRepeats(scoped, 2)) repCountByUnit.set(g.unit, (repCountByUnit.get(g.unit) || 0) + 1);

    const units = sortUnits([...new Set([...UNIT_ORDER, ...uniq(scoped, r => r.unit)])]);
    const rows = units.map(u => {
      const list = scoped.filter(r => r.unit === u);
      const m = new Array(12).fill(0);
      let sudah = 0, macet = 0, buram = 0, tdkAda = 0, lain = 0;
      for (const r of list) {
        m[r.month]++;
        if (r.done) sudah++;
        if (r.sebab === 'Meter Macet') macet++;
        else if (r.sebab === 'Cover Meter Buram') buram++;
        else if (r.sebab === 'Kwh Meter Tidak Ada') tdkAda++;
        else lain++;
      }
      return { unit: u, kode: UNIT_KODE[u] || '', m, tot: list.length, sudah, belum: list.length - sudah, pct: pct(sudah, list.length), macet, buram, tdkAda, lain, rep: repCountByUnit.get(u) || 0 };
    });

    const tot = { unit: '', kode: '', m: new Array(12).fill(0), tot: 0, sudah: 0, belum: 0, macet: 0, buram: 0, tdkAda: 0, lain: 0, rep: 0 };
    for (const r of rows) {
      for (let i = 0; i < 12; i++) tot.m[i] += r.m[i];
      for (const k of ['tot', 'sudah', 'belum', 'macet', 'buram', 'tdkAda', 'lain', 'rep']) tot[k] += r[k];
    }
    tot.pct = pct(tot.sudah, tot.tot);

    const dash = (n, col, cls = '') => (n ? `<td class="num ${cls}" data-col="${col}">${fmt(n)}</td>` : `<td class="num muted ${cls}" data-col="${col}">-</td>`);
    const renderRow = (r, isTot) => {
      const tone = r.pct >= 99.5 ? 'ok' : r.pct >= 80 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && this.state.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${r.kode ? `<span class="muted">${r.kode} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        ${r.m.map((v, i) => dash(v, 'm' + i, i === 0 ? 'sep' : '')).join('')}
        <td class="num sep" data-col="tot"><b>${r.tot ? fmt(r.tot) : '-'}</b></td>
        ${dash(r.sudah, 'sudah')}${dash(r.belum, 'belum', r.belum ? 'bad-txt' : '')}
        <td class="num" data-col="sudah">${r.tot ? `<span class="badge ${tone}">${fmt1(r.pct)}%</span>` : '<span class="muted">-</span>'}</td>
        ${dash(r.macet, 'macet', 'sep')}${dash(r.buram, 'buram')}${dash(r.tdkAda, 'tdkAda')}${dash(r.lain, 'lain')}
        ${dash(r.rep, 'rep', 'sep bad-txt')}
      </tr>`;
    };

    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr>
          <th rowspan="2">ULP</th>
          <th colspan="12" class="grp sep">BULAN (JAN – DES)</th>
          <th colspan="4" class="grp sep">TOTAL &amp; PENGGANTIAN</th>
          <th colspan="4" class="grp sep">PENYEBAB (KODE BACA)</th>
          <th rowspan="2" class="num sep">BERULANG ≥2×</th>
        </tr>
        <tr>
          ${MON3.map((m, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${m.toUpperCase()}</th>`).join('')}
          <th class="num sep">JUMLAH</th><th class="num">SUDAH</th><th class="num">BELUM</th><th class="num">%</th>
          <th class="num sep">MACET</th><th class="num">BURAM</th><th class="num">TDK ADA</th><th class="num">LAINNYA</th>
        </tr>
      </thead>
      <tbody>${rows.map(r => renderRow(r, false)).join('')}${renderRow(tot, true)}</tbody>
    </table></div>`;

    bindRekapEvents(el, u => this.pickUnit(u), (u, col) => {
      const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const byU = scoped.filter(r => !u || r.unit === u);
      if (col.startsWith('m')) {
        const mo = +col.slice(1);
        this.openDrill(`LBKB ${MONTHS[mo]} — ${uLabel}`, byU.filter(r => r.month === mo), `lbkb-${MON3[mo].toLowerCase()}`);
      } else if (col === 'sudah') this.openDrill(`Sudah Diganti — ${uLabel}`, byU.filter(r => r.done), 'lbkb-sudah');
      else if (col === 'belum') this.openDrill(`Belum Diganti — ${uLabel}`, byU.filter(r => !r.done), 'lbkb-belum');
      else if (col === 'macet') this.openDrill(`Meter Macet — ${uLabel}`, byU.filter(r => r.sebab === 'Meter Macet'), 'lbkb-macet');
      else if (col === 'buram') this.openDrill(`Cover Meter Buram — ${uLabel}`, byU.filter(r => r.sebab === 'Cover Meter Buram'), 'lbkb-buram');
      else if (col === 'tdkAda') this.openDrill(`kWh Meter Tidak Ada — ${uLabel}`, byU.filter(r => r.sebab === 'Kwh Meter Tidak Ada'), 'lbkb-tidak-ada');
      else if (col === 'lain') this.openDrill(`Penyebab Lainnya — ${uLabel}`, byU.filter(r => !['Meter Macet', 'Cover Meter Buram', 'Kwh Meter Tidak Ada'].includes(r.sebab)), 'lbkb-lainnya');
      else if (col === 'rep') {
        const groups = this.buildRepeats(scoped, 2).filter(g => !u || g.unit === u);
        this.openRepeatDrill(`IDPEL Berulang ≥ 2× — ${uLabel}`, groups, 'lbkb-berulang');
      } else {
        this.openDrill(`Semua LBKB — ${uLabel}`, byU, 'lbkb-ulp');
      }
    });
  },

  renderRepeat() {
    const base = this.filtered({ ignoreMonth: true });
    const all2 = this.buildRepeats(base, 2);
    const list = this.buildRepeats(base, this.minRep);
    $('#lbkb-rep-n').textContent = fmt(all2.length);
    this.tblRepeat.set(list);
  },

  charts(rows, baseYearRows, rep2) {
    const sebabs = uniq(rows, r => r.sebab).sort();
    const mTrend = new Map(), mUnit = new Map();
    for (const r of rows) {
      const tk = (r.year * 12 + r.month) + '|' + r.sebab; mTrend.set(tk, (mTrend.get(tk) || 0) + 1);
      const uk = r.unit + '|' + r.sebab; mUnit.set(uk, (mUnit.get(uk) || 0) + 1);
    }
    // 1) Tren bulanan bertumpuk per penyebab
    const keys = [...new Set(rows.map(r => r.year * 12 + r.month))].sort((a, b) => a - b);
    const labels = keys.map(k => `${MON3[k % 12]} ${String(Math.floor(k / 12)).slice(2)}`);
    Charts.draw('c-lbkb-trend', barCfg({
      labels, stacked: true,
      datasets: sebabs.map((sb, i) => ({ label: sb, color: this.SEBAB_COLOR[sb] || PALETTE[(i + 3) % PALETTE.length], data: keys.map(k => mTrend.get(k + '|' + sb) || 0) }))
    }), !rows.length, (idx, dsIdx) => {
      const k = keys[idx], sb = sebabs[dsIdx];
      this.openDrill(`${sb} (${labels[idx]})`, rows.filter(r => r.sebab === sb && r.year * 12 + r.month === k), 'lbkb-tren');
    });

    // 2) Penyebab (Kode Baca)
    const sbList = topN(countBy(rows, r => r.sebab), 10);
    Charts.draw('c-lbkb-sebab', doughnutCfg(sbList.map(x => x[0]), sbList.map(x => x[1]), sbList.map((x, i) => this.SEBAB_COLOR[x[0]] || PALETTE[i % PALETTE.length])), !rows.length, idx => {
      const sb = sbList[idx][0];
      this.openDrill(`Penyebab: ${sb}`, rows.filter(r => r.sebab === sb), 'lbkb-penyebab');
    });

    // 3) Per ULP bertumpuk per penyebab
    const units = sortUnits(uniq(rows, r => r.unit));
    Charts.draw('c-lbkb-unit', barCfg({
      labels: units.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: sebabs.map((sb, i) => ({ label: sb, color: this.SEBAB_COLOR[sb] || PALETTE[(i + 3) % PALETTE.length], data: units.map(u => mUnit.get(u + '|' + sb) || 0) }))
    }), !rows.length, (idx, dsIdx) => {
      const u = units[idx], sb = sebabs[dsIdx];
      this.openDrill(`${Data.shortUnit(u)} — ${sb}`, rows.filter(r => r.unit === u && r.sebab === sb), 'lbkb-ulp-sebab');
    });

    // 4) IDPEL Berulang per ULP
    const repMapU = countBy(rep2, g => g.unit);
    const repUnits = sortUnits([...repMapU.keys()]);
    Charts.draw('c-lbkb-repeat-ulp', barCfg({
      labels: repUnits.map(Data.shortUnit), horizontal: true,
      datasets: [{ label: 'IDPEL Berulang (≥ 2×)', color: COLOR.bad, data: repUnits.map(u => repMapU.get(u)) }]
    }), !repUnits.length, idx => {
      const u = repUnits[idx];
      this.openRepeatDrill(`IDPEL Berulang ≥ 2× — ${Data.shortUnit(u)}`, rep2.filter(g => g.unit === u), 'lbkb-berulang-ulp');
    });

    // 5) Status Penggantian
    const done = rows.filter(r => r.done).length, pend = rows.length - done;
    Charts.draw('c-lbkb-ket', doughnutCfg(['Sudah Diganti', 'Belum / Lainnya'], [done, pend], [COLOR.ok, COLOR.warn]), !rows.length, idx => {
      const d = idx === 0;
      this.openDrill(d ? 'Sudah Diganti' : 'Belum / Lainnya', rows.filter(r => r.done === d), 'lbkb-status');
    });

    // 6) Tarif Terbanyak
    const tf = topN(countBy(rows.filter(r => r.tarif), r => r.tarif), 10);
    Charts.draw('c-lbkb-tarif', barCfg({ labels: tf.map(x => x[0]), horizontal: true, datasets: [{ label: 'Kasus', color: COLOR.cyan, data: tf.map(x => x[1]) }] }), !tf.length, idx => {
      const t = tf[idx][0];
      this.openDrill(`Tarif ${t}`, rows.filter(r => r.tarif === t), 'lbkb-tarif');
    });

    // 7) Daya Terbanyak
    const dy = topN(countBy(rows.filter(r => r.daya), r => String(r.daya)), 8);
    Charts.draw('c-lbkb-daya', barCfg({ labels: dy.map(x => fmt(x[0]) + ' VA'), horizontal: true, datasets: [{ label: 'Kasus', color: COLOR.info, data: dy.map(x => x[1]) }] }), !dy.length, idx => {
      const d = dy[idx][0];
      this.openDrill(`Daya ${fmt(d)} VA`, rows.filter(r => String(r.daya) === d), 'lbkb-daya');
    });
  }
};
