/* =====================================================================
   VIEW: Monitoring kWh Tua (TARGET KWH TUA ODS & KWH VALID)
   Lazy-load saat tab dibuka agar pemuatan awal tetap cepat.
   ===================================================================== */
const KwhTua = {
  ods: [], valid: [], loaded: false, loading: false, sub: 'ods',
  stateOds: { unit: '', bln: '', range: '', fasa: '', layanan: '' },
  stateVal: { unit: '', bln: '', layanan: '', merk: '' },

  RANGE_ORDER: ['16 - 20 th', '21 - 25 th', '26 - 30 th', 'Lebih dari 30 th'],

  init() {
    this.tblOds = new DataTable($('#kt-ods-tbl'), {
      filename: 'kwh-tua-ods', pageSize: 15,
      columns: [
        { key: 'kode', label: 'Kode Unit' },
        { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
        { key: 'idpel', label: 'ID Pelanggan' },
        { key: 'range', label: 'Range Usia' },
        { key: 'fasa', label: 'Fasa' },
        { key: 'layanan', label: 'Layanan' },
        { key: 'tarif', label: 'Tarif' },
        { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => fmt(r.daya), sortVal: r => +r.daya || 0 },
        { key: 'tahunMeter', label: 'Thn Meter', cls: 'num' },
        { key: 'blnRaw', label: 'Realisasi', text: r => (r.done ? r.blnRaw : 'Belum'), html: r => badge(r.done ? r.blnRaw : 'Belum', r.done ? 'ok' : 'warn') }
      ]
    });
    this.tblVal = new DataTable($('#kt-val-tbl'), {
      filename: 'kwh-valid', pageSize: 15,
      columns: [
        { key: 'kode', label: 'Kode Unit' },
        { key: 'unit', label: 'ULP', text: r => Data.shortUnit(r.unit) },
        { key: 'idpel', label: 'ID Pelanggan' },
        { key: 'layanan', label: 'Layanan' },
        { key: 'daya', label: 'Daya (VA)', cls: 'num', text: r => fmt(r.daya), sortVal: r => +r.daya || 0 },
        { key: 'merk', label: 'Merk & Tipe', text: r => [r.merk, r.tipe].filter(Boolean).join(' ') },
        { key: 'nomet', label: 'No Meter' },
        { key: 'tahun', label: 'Tahun' },
        { key: 'blnRaw', label: 'Realisasi', text: r => (r.done ? r.blnRaw : 'Belum'), html: r => badge(r.done ? r.blnRaw : 'Belum', r.done ? 'ok' : 'warn') },
        { key: 'coord', label: 'Lokasi', search: false, text: r => (r.coord ? 'ada' : ''), html: r => mapLink(r.coord) }
      ]
    });
    $('#kt-subtabs').onclick = e => {
      const b = e.target.closest('button[data-t]'); if (!b) return;
      this.sub = b.dataset.t;
      $$('#kt-subtabs button').forEach(x => x.classList.toggle('active', x === b));
      $('#kt-ods').hidden = this.sub !== 'ods';
      $('#kt-valid').hidden = this.sub !== 'valid';
      this.paintFilters();
      requestAnimationFrame(() => (this.sub === 'ods' ? this.renderOds() : this.renderValid()));
    };
  },

  load(odsRes, validRes) {
    this.ods = Data.parseKwhTuaOds(odsRes.rows);
    this.valid = Data.parseKwhValid(validRes.rows);
    this.loaded = true;
    this.paintFilters();
    this.render();
  },

  blnMatch(r, bln) {
    if (!bln) return true;
    if (bln === 'done') return r.done;
    if (bln === 'pending') return !r.done;
    return r.done && String(r.month) === String(bln);
  },

  blnOptions() {
    return [
      { value: 'done', text: 'Sudah Realisasi' },
      { value: 'pending', text: 'Belum Realisasi' },
      ...MONTHS.map((m, i) => ({ value: String(i), text: m }))
    ];
  },

  paintFilters() {
    if (!this.loaded) return;
    if (this.sub === 'ods') {
      const r = this.ods;
      buildFilters($('#kt-filters'), [
        { key: 'unit', label: 'ULP', options: sortUnits(uniq(r, x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
        { key: 'bln', label: 'Realisasi', options: this.blnOptions() },
        { key: 'range', label: 'Range Usia', options: this.RANGE_ORDER.filter(k => r.some(x => x.range === k)) },
        { key: 'fasa', label: 'Jenis Daya', options: uniq(r, x => x.fasa).sort() },
        { key: 'layanan', label: 'Layanan', options: uniq(r, x => x.layanan).sort() }
      ], this.stateOds, () => this.renderOds());
    } else {
      const r = this.valid;
      buildFilters($('#kt-filters'), [
        { key: 'unit', label: 'ULP', options: sortUnits(uniq(r, x => x.unit)).map(u => ({ value: u, text: Data.shortUnit(u) })) },
        { key: 'bln', label: 'Realisasi', options: this.blnOptions() },
        { key: 'layanan', label: 'Layanan', options: uniq(r, x => x.layanan).sort() },
        { key: 'merk', label: 'Merk Meter', options: uniq(r, x => x.merk).sort() }
      ], this.stateVal, () => this.renderValid());
    }
  },

  pickUnit(isOds, u) {
    const st = isOds ? this.stateOds : this.stateVal;
    st.unit = !u || st.unit === u ? '' : u;
    const sel = $('#kt-filters select[data-k="unit"]');
    if (sel) sel.value = st.unit;
    isOds ? this.renderOds() : this.renderValid();
  },

  filteredOds(ignoreUnit = false, ignoreBln = false) {
    const s = this.stateOds;
    return this.ods.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) && (ignoreBln || this.blnMatch(r, s.bln)) &&
      (!s.range || r.range === s.range) && (!s.fasa || r.fasa === s.fasa) && (!s.layanan || r.layanan === s.layanan));
  },

  filteredValid(ignoreUnit = false, ignoreBln = false) {
    const s = this.stateVal;
    return this.valid.filter(r =>
      (ignoreUnit || !s.unit || r.unit === s.unit) && (ignoreBln || this.blnMatch(r, s.bln)) &&
      (!s.layanan || r.layanan === s.layanan) && (!s.merk || r.merk === s.merk));
  },

  renderMonthlyRekap(el, rows, unitOrder, activeUnit, isOds, onPick) {
    const map = new Map();
    for (const r of rows) {
      let u = map.get(r.unit);
      if (!u) { u = { unit: r.unit, target: 0, done: 0, m: new Array(12).fill(0) }; map.set(r.unit, u); }
      u.target++;
      if (r.done) {
        u.done++;
        if (r.month != null) u.m[r.month]++;
      }
    }
    const ordered = [...unitOrder.filter(u => map.has(u) || UNIT_ORDER.includes(u)), ...[...map.keys()].filter(u => !unitOrder.includes(u))];
    const list = ordered.map(u => map.get(u) || { unit: u, target: 0, done: 0, m: new Array(12).fill(0) });
    const tot = { unit: '', target: 0, done: 0, m: new Array(12).fill(0) };
    for (const r of list) {
      tot.target += r.target; tot.done += r.done;
      for (let i = 0; i < 12; i++) tot.m[i] += r.m[i];
    }

    const cell = (v, i) => (v ? `<td class="num ${i === 0 ? 'sep' : ''}" data-col="m${i}">${fmt(v)}</td>` : `<td class="num muted ${i === 0 ? 'sep' : ''}" data-col="m${i}">-</td>`);
    const rowHtml = (r, isTot) => {
      const p = pct(r.done, r.target);
      const tone = p >= 50 ? 'ok' : p >= 10 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && activeUnit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${UNIT_KODE[r.unit] ? `<span class="muted">${UNIT_KODE[r.unit]} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        ${r.m.map((v, i) => cell(v, i)).join('')}
        <td class="num sep" data-col="done"><b>${r.done ? fmt(r.done) : '-'}</b></td>
        <td class="num" data-col="target">${fmt(r.target)}</td>
        <td class="num" data-col="done">${r.target ? `<span class="badge ${tone}">${fmt1(p)}%</span>` : '<span class="muted">-</span>'}</td>
      </tr>`;
    };

    el.innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr><th rowspan="2">ULP</th><th colspan="12" class="grp sep">REALISASI PER BULAN</th><th colspan="3" class="grp sep">TOTAL</th></tr>
        <tr>${MON3.map((m, i) => `<th class="num ${i === 0 ? 'sep' : ''}">${m.toUpperCase()}</th>`).join('')}<th class="num sep">REALISASI</th><th class="num">TARGET</th><th class="num">%</th></tr>
      </thead>
      <tbody>${list.map(r => rowHtml(r, false)).join('')}${rowHtml(tot, true)}</tbody>
    </table></div>`;

    const cols = isOds ? this.tblOds.cols : this.tblVal.cols;
    bindRekapEvents(el, onPick, (u, col) => {
      const uLabel = u ? Data.shortUnit(u) : 'UP3 PEKANBARU';
      const byU = rows.filter(r => !u || r.unit === u);
      if (col.startsWith('m')) {
        const mo = +col.slice(1);
        Drill.open({ title: `Realisasi ${MONTHS[mo]} — ${uLabel}`, filename: `realisasi-${MON3[mo].toLowerCase()}`, columns: cols, rows: byU.filter(r => r.done && r.month === mo) });
      } else if (col === 'done') {
        Drill.open({ title: `Sudah Realisasi — ${uLabel}`, filename: 'sudah-realisasi', columns: cols, rows: byU.filter(r => r.done) });
      } else {
        Drill.open({ title: `Semua Target — ${uLabel}`, filename: 'semua-target', columns: cols, rows: byU });
      }
    });
  },

  render() {
    $('#kt-ods-n').textContent = fmt(this.ods.length);
    $('#kt-val-n').textContent = fmt(this.valid.length);
    this.renderOds();
    this.renderValid();
  },

  renderOds() {
    const rows = this.filteredOds();
    const n = rows.length;
    let done = 0, over25 = 0, f1 = 0, pasca = 0;
    const byMonth = new Array(12).fill(0);
    const byRange = new Map(this.RANGE_ORDER.map(k => [k, { tot: 0, done: 0 }]));
    const byTarif = new Map();
    const byUnit = new Map();

    // Agregasi satu lintasan agar cepat untuk 76 ribu baris
    for (const r of rows) {
      if (r.done) { done++; if (r.month != null) byMonth[r.month]++; }
      if (r.range === '26 - 30 th' || r.range === 'Lebih dari 30 th') over25++;
      if (/1/.test(r.fasa)) f1++;
      if (/pasca/i.test(r.layanan)) pasca++;
      const rg = byRange.get(r.range) || { tot: 0, done: 0 };
      rg.tot++; if (r.done) rg.done++;
      byRange.set(r.range, rg);
      if (r.tarif) byTarif.set(r.tarif, (byTarif.get(r.tarif) || 0) + 1);
      const un = byUnit.get(r.unit) || { tot: 0, done: 0 };
      un.tot++; if (r.done) un.done++;
      byUnit.set(r.unit, un);
    }
    const sisa = n - done;

    renderKpis($('#kt-ods-kpis'), [
      { icon: 'doc', label: 'Total Target ODS', value: fmt(n), sub: this.stateOds.unit ? Data.shortUnit(this.stateOds.unit) : 'UP3 Pekanbaru', tone: 'indigo' },
      { icon: 'check', label: 'Sudah Realisasi', value: fmt(done), sub: `${fmt1(pct(done, n))}% terganti`, tone: 'green', bar: pct(done, n) },
      { icon: 'clock', label: 'Sisa Target', value: fmt(sisa), sub: `${fmt1(pct(sisa, n))}% belum terganti`, tone: sisa ? 'amber' : 'green' },
      { icon: 'alert', label: 'Usia > 25 Tahun', value: fmt(over25), sub: `26–30 th & > 30 th (${fmt1(pct(over25, n))}%)`, tone: 'rose', hint: 'Prioritas meter paling tua' },
      { icon: 'bolt', label: '1 Fasa / 3 Fasa', value: `${fmt(f1)}`, sub: `1 Fasa · ${fmt(n - f1)} unit 3 Fasa`, tone: 'cyan' },
      { icon: 'plug', label: 'Pascabayar / Prabayar', value: `${fmt(pasca)}`, sub: `Pascabayar · ${fmt(n - pasca)} Prabayar`, tone: 'violet' }
    ]);

    const scopedAll = this.filteredOds(true);
    const unitMap = new Map();
    for (const r of scopedAll) {
      let u = unitMap.get(r.unit);
      if (!u) { u = { unit: r.unit, tot: 0, done: 0, r16: 0, r21: 0, r26: 0, r30: 0 }; unitMap.set(r.unit, u); }
      u.tot++; if (r.done) u.done++;
      if (r.range === '16 - 20 th') u.r16++;
      else if (r.range === '21 - 25 th') u.r21++;
      else if (r.range === '26 - 30 th') u.r26++;
      else u.r30++;
    }
    const orderedUnits = sortUnits([...new Set([...UNIT_ORDER, ...unitMap.keys()])]);
    const topTarget = [...unitMap.entries()].sort((a, b) => b[1].tot - a[1].tot)[0];
    const topReal = [...unitMap.entries()].sort((a, b) => b[1].done - a[1].done)[0];
    $('#kt-ods-insight').innerHTML = n
      ? `Dari total <b>${fmt(n)}</b> target kWh tua ODS, sebanyak <b class="ok">${fmt(done)}</b> (${fmt1(pct(done, n))}%) sudah direalisasikan dan <b class="warn">${fmt(sisa)}</b> masih tersisa. Sebanyak <b>${fmt(over25)}</b> meter berusia di atas 25 tahun.${topTarget ? ` Target terbanyak: <b>${esc(Data.shortUnit(topTarget[0]))}</b> (${fmt(topTarget[1].tot)}).` : ''}${topReal && topReal[1].done ? ` Realisasi terbanyak: <b>${esc(Data.shortUnit(topReal[0]))}</b> (${fmt(topReal[1].done)}).` : ''}`
      : '<b>Tidak ada data</b> untuk filter ini.';

    // Rekap per ULP
    const rekapRows = orderedUnits.filter(u => unitMap.has(u) || UNIT_ORDER.includes(u)).map(u => unitMap.get(u) || { unit: u, tot: 0, done: 0, r16: 0, r21: 0, r26: 0, r30: 0 });
    const totRow = rekapRows.reduce((a, r) => ({ tot: a.tot + r.tot, done: a.done + r.done, r16: a.r16 + r.r16, r21: a.r21 + r.r21, r26: a.r26 + r.r26, r30: a.r30 + r.r30 }), { tot: 0, done: 0, r16: 0, r21: 0, r26: 0, r30: 0 });
    const trHtml = (r, isTot) => {
      const p = pct(r.done, r.tot), s = r.tot - r.done;
      const tone = p >= 50 ? 'ok' : p >= 10 ? 'warn' : 'bad';
      return `<tr class="${isTot ? 'tot click' : 'click'} ${!isTot && this.stateOds.unit === r.unit ? 'sel' : ''}" data-u="${isTot ? '' : esc(r.unit)}">
        <th>${isTot ? 'UP3 PEKANBARU' : `${UNIT_KODE[r.unit] ? `<span class="muted">${UNIT_KODE[r.unit]} · </span>` : ''}${esc(Data.shortUnit(r.unit))}`}</th>
        <td class="num sep" data-col="tot"><b>${fmt(r.tot)}</b></td>
        <td class="num" data-col="done">${r.done ? fmt(r.done) : '<span class="muted">-</span>'}</td>
        <td class="num" data-col="sisa">${s ? fmt(s) : '<span class="muted">-</span>'}</td>
        <td class="num" data-col="done">${r.tot ? `<span class="badge ${tone}">${fmt1(p)}%</span>` : '<span class="muted">-</span>'}</td>
        <td class="num sep" data-col="r16">${fmt(r.r16)}</td><td class="num" data-col="r21">${fmt(r.r21)}</td><td class="num" data-col="r26">${fmt(r.r26)}</td><td class="num" data-col="r30">${fmt(r.r30)}</td>
      </tr>`;
    };
    $('#kt-ods-rekap').innerHTML = `<div class="tbl-wrap"><table class="rekap-tbl">
      <thead>
        <tr><th rowspan="2">ULP</th><th colspan="4" class="grp sep">TARGET &amp; REALISASI</th><th colspan="4" class="grp sep">RANGE USIA kWh METER</th></tr>
        <tr><th class="num sep">TARGET</th><th class="num">REALISASI</th><th class="num">SISA</th><th class="num">%</th><th class="num sep">16–20 TH</th><th class="num">21–25 TH</th><th class="num">26–30 TH</th><th class="num">&gt; 30 TH</th></tr>
      </thead>
      <tbody>${rekapRows.map(r => trHtml(r, false)).join('')}${trHtml(totRow, true)}</tbody>
    </table></div>`;
    const ODS_COL = {
      tot: { name: 'Target ODS', fn: () => true },
      done: { name: 'Sudah Realisasi', fn: r => r.done },
      sisa: { name: 'Sisa Target', fn: r => !r.done },
      r16: { name: 'Usia 16 - 20 th', fn: r => r.range === '16 - 20 th' },
      r21: { name: 'Usia 21 - 25 th', fn: r => r.range === '21 - 25 th' },
      r26: { name: 'Usia 26 - 30 th', fn: r => r.range === '26 - 30 th' },
      r30: { name: 'Usia > 30 th', fn: r => r.range !== '16 - 20 th' && r.range !== '21 - 25 th' && r.range !== '26 - 30 th' }
    };
    bindRekapEvents($('#kt-ods-rekap'), u => this.pickUnit(true, u), (u, col) => {
      const spec = ODS_COL[col]; if (!spec) return;
      Drill.open({ title: `${spec.name} — ${u ? Data.shortUnit(u) : 'UP3 PEKANBARU'}`, filename: `ods-${col}`, columns: this.tblOds.cols, rows: scopedAll.filter(r => (!u || r.unit === u) && spec.fn(r)) });
    });

    this.renderMonthlyRekap($('#kt-ods-monthly'), this.filteredOds(true, true), UNIT_ORDER, this.stateOds.unit, true, u => this.pickUnit(true, u));

    // Charts
    const openOds = (title, list, fn = 'ods-rincian') => Drill.open({ title, filename: fn, columns: this.tblOds.cols, rows: list });
    Charts.draw('c-kt-ods-trend', barCfg({ labels: MON3, datasets: [{ label: 'Realisasi', color: COLOR.ok, data: byMonth }] }), !done, idx => {
      openOds(`Realisasi ODS — ${MONTHS[idx]}`, rows.filter(r => r.done && r.month === idx), 'ods-bulan');
    });

    const units = orderedUnits.filter(u => byUnit.has(u));
    Charts.draw('c-kt-ods-unit', barCfg({
      labels: units.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: [
        { label: 'Sudah Realisasi', color: COLOR.ok, data: units.map(u => byUnit.get(u).done) },
        { label: 'Sisa Target', color: COLOR.info, data: units.map(u => byUnit.get(u).tot - byUnit.get(u).done) }
      ]
    }), !n, (idx, dsIdx) => {
      const u = units[idx], d = dsIdx === 0;
      openOds(`${Data.shortUnit(u)} — ${d ? 'Sudah Realisasi' : 'Sisa Target'}`, rows.filter(r => r.unit === u && r.done === d), 'ods-ulp');
    });

    const rKeys = [...byRange.keys()];
    Charts.draw('c-kt-ods-range', barCfg({
      labels: rKeys, stacked: true,
      datasets: [
        { label: 'Sudah Realisasi', color: COLOR.ok, data: rKeys.map(k => byRange.get(k).done) },
        { label: 'Sisa Target', color: COLOR.warn, data: rKeys.map(k => byRange.get(k).tot - byRange.get(k).done) }
      ]
    }), !n, (idx, dsIdx) => {
      const rk = rKeys[idx], d = dsIdx === 0;
      openOds(`${rk} — ${d ? 'Sudah Realisasi' : 'Sisa Target'}`, rows.filter(r => r.range === rk && r.done === d), 'ods-usia');
    });

    const tt = topN(byTarif, 10);
    Charts.draw('c-kt-ods-tarif', barCfg({ labels: tt.map(x => x[0]), horizontal: true, datasets: [{ label: 'Pelanggan', color: COLOR.cyan, data: tt.map(x => x[1]) }] }), !tt.length, idx => {
      const t = tt[idx][0];
      openOds(`Tarif ${t}`, rows.filter(r => r.tarif === t), 'ods-tarif');
    });

    this.tblOds.set(rows);
  },

  renderValid() {
    const rows = this.filteredValid();
    const n = rows.length;
    let done = 0;
    const byMonth = new Array(12).fill(0);
    const byUnit = new Map(), byMerk = new Map(), byDaya = new Map();
    for (const r of rows) {
      if (r.done) { done++; if (r.month != null) byMonth[r.month]++; }
      const un = byUnit.get(r.unit) || { tot: 0, done: 0 };
      un.tot++; if (r.done) un.done++;
      byUnit.set(r.unit, un);
      if (r.merk) byMerk.set(r.merk, (byMerk.get(r.merk) || 0) + 1);
      if (r.daya) byDaya.set(String(r.daya), (byDaya.get(String(r.daya)) || 0) + 1);
    }
    const sisa = n - done;
    const topMerk = topN(byMerk, 1)[0];

    renderKpis($('#kt-val-kpis'), [
      { icon: 'alert', label: 'Total kWh Valid (Thn Tidak Valid)', value: fmt(n), sub: this.stateVal.unit ? Data.shortUnit(this.stateVal.unit) : 'UP3 Pekanbaru', tone: 'indigo' },
      { icon: 'check', label: 'Sudah Realisasi (BLN)', value: fmt(done), sub: `${fmt1(pct(done, n))}% tertangani`, tone: 'green', bar: pct(done, n) },
      { icon: 'clock', label: 'Belum Realisasi', value: fmt(sisa), sub: `${fmt1(pct(sisa, n))}% menunggu`, tone: sisa ? 'amber' : 'green' },
      { icon: 'box', label: 'Merk Terbanyak', value: topMerk ? esc(topMerk[0]) : '-', sub: topMerk ? `${fmt(topMerk[1])} meter (${fmt1(pct(topMerk[1], n))}%)` : '', tone: 'cyan' }
    ]);
    $$('#kt-val-kpis .kpi-value').forEach((e, i) => { if (i === 3) e.classList.add('txt'); });

    const topU = [...byUnit.entries()].sort((a, b) => b[1].tot - a[1].tot)[0];
    $('#kt-val-insight').innerHTML = n
      ? `Terdapat <b>${fmt(n)}</b> meter dengan status <i>Tahun Tidak Valid</i>; <b class="ok">${fmt(done)}</b> (${fmt1(pct(done, n))}%) sudah terisi bulan realisasi dan <b class="warn">${fmt(sisa)}</b> belum.${topU ? ` Terbanyak di <b>${esc(Data.shortUnit(topU[0]))}</b> (${fmt(topU[1].tot)} meter).` : ''}${topMerk ? ` Merk terbanyak: <b>${esc(topMerk[0])}</b> (${fmt(topMerk[1])}).` : ''}`
      : '<b>Tidak ada data</b> untuk filter ini.';

    const units = sortUnits([...byUnit.keys()]);
    this.renderMonthlyRekap($('#kt-val-monthly'), this.filteredValid(true, true), units, this.stateVal.unit, false, u => this.pickUnit(false, u));
    const openVal = (title, list, fn = 'kwh-valid-rincian') => Drill.open({ title, filename: fn, columns: this.tblVal.cols, rows: list });
    Charts.draw('c-kt-val-trend', barCfg({ labels: MON3, datasets: [{ label: 'Realisasi', color: COLOR.ok, data: byMonth }] }), !done, idx => {
      openVal(`kWh Valid Realisasi — ${MONTHS[idx]}`, rows.filter(r => r.done && r.month === idx), 'kwh-valid-bulan');
    });
    Charts.draw('c-kt-val-unit', barCfg({
      labels: units.map(Data.shortUnit), horizontal: true, stacked: true,
      datasets: [
        { label: 'Sudah Realisasi', color: COLOR.ok, data: units.map(u => byUnit.get(u).done) },
        { label: 'Belum', color: COLOR.warn, data: units.map(u => byUnit.get(u).tot - byUnit.get(u).done) }
      ]
    }), !n, (idx, dsIdx) => {
      const u = units[idx], d = dsIdx === 0;
      openVal(`${Data.shortUnit(u)} — ${d ? 'Sudah Realisasi' : 'Belum'}`, rows.filter(r => r.unit === u && r.done === d), 'kwh-valid-ulp');
    });

    const mk = topN(byMerk, 7);
    Charts.draw('c-kt-val-merk', doughnutCfg(mk.map(x => x[0]), mk.map(x => x[1])), !mk.length, idx => {
      const m = mk[idx][0];
      openVal(`Merk Meter: ${m}`, rows.filter(r => r.merk === m), 'kwh-valid-merk');
    });
    const dy = topN(byDaya, 8);
    Charts.draw('c-kt-val-daya', barCfg({ labels: dy.map(x => fmt(x[0]) + ' VA'), horizontal: true, datasets: [{ label: 'Meter', color: COLOR.info, data: dy.map(x => x[1]) }] }), !dy.length, idx => {
      const d = dy[idx][0];
      openVal(`Daya ${fmt(d)} VA`, rows.filter(r => String(r.daya) === d), 'kwh-valid-daya');
    });

    this.tblVal.set(rows);
  }
};
