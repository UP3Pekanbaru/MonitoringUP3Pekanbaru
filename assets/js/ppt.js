/* =====================================================================
   LAPORAN PRESENTASI POWERPOINT (.pptx) — FORMAT RESMI PLN UP3 PEKANBARU
   Sesuai template Danantara Indonesia x PT PLN (Persero) 16:9 widescreen,
   dilengkapi grafik native PowerPoint, rekap per ULP, dan narasi otomatis.
   ===================================================================== */
const PptReport = {
  state: {
    unit: '',
    year: '',
    tone: 'exec',
    title: 'LAPORAN PROGRES PEKERJAAN MONITORING TERPADU',
    note: '',
    mods: { kwh: true, amr: true, kwhtua: true, lbkb: true, gmkpi: true, hargardu: true }
  },
  libPromise: null,
  assetsPromise: null,
  assets: null,

  PLN: {
    teal: '00A0B8',
    deepTeal: '0C5971',
    navy: '0F172A',
    blue: '2563EB',
    sky: '0284C7',
    red: 'DC2626',
    amber: 'D97706',
    green: '059669',
    violet: '7C3AED',
    slate: '475569',
    mute: '64748B',
    border: 'E2E8F0',
    bgSoft: 'F8FAFC',
    bgTeal: 'F0FDFA',
    bgWarn: 'FFF7ED',
    bgBlue: 'EFF6FF'
  },

  init() {
    const dlg = $('#ppt-modal');
    const btn = $('#btn-ppt');
    if (!dlg || !btn) return;

    btn.onclick = () => this.open();
    dlg.addEventListener('click', e => {
      if (e.target.id === 'ppt-modal' || e.target.closest('[data-close]')) dlg.close();
    });

    $('#ppt-unit').onchange = e => { this.state.unit = e.target.value; this.renderPreview(); };
    $('#ppt-year').onchange = e => { this.state.year = e.target.value; this.renderPreview(); };
    $('#ppt-tone').onchange = e => { this.state.tone = e.target.value; this.renderPreview(); };
    $('#ppt-title').oninput = e => { this.state.title = e.target.value; this.renderPreview(); };
    $('#ppt-note').oninput = e => { this.state.note = e.target.value; this.renderPreview(); };
    $$('#ppt-mods input[type="checkbox"]').forEach(cb => {
      cb.onchange = () => {
        this.state.mods[cb.value] = cb.checked;
        this.renderPreview();
      };
    });

    $('#ppt-copy-nar').onclick = () => this.copyNarrative();
    $('#ppt-do-save').onclick = () => this.downloadPpt();
  },

  async open() {
    const dlg = $('#ppt-modal');
    this.syncControls();
    dlg.showModal();
    this.renderPreview();
    await this.ensureAllLoaded();
    this.syncControls();
    this.renderPreview();
  },

  syncControls() {
    const uSel = $('#ppt-unit'), ySel = $('#ppt-year');
    const prevU = this.state.unit;
    uSel.innerHTML = '<option value="">UP3 Pekanbaru (Semua ULP)</option>' +
      UNIT_ORDER.map(u => `<option value="${esc(u)}" ${prevU === u ? 'selected' : ''}>${esc(Data.shortUnit(u))}</option>`).join('');

    const yrs = new Set();
    [Kwh.rows, Amr.rows, Lbkb.rows, GmKpi.rows, HarGardu.hg, HarGardu.val].forEach(arr => {
      if (arr) arr.forEach(r => { if (r.year) yrs.add(String(r.year)); });
    });
    const sortedYrs = [...yrs].sort((a, b) => b - a);
    if (!this.state.year && sortedYrs.length) this.state.year = sortedYrs[0];
    ySel.innerHTML = '<option value="">Semua Tahun</option>' +
      sortedYrs.map(y => `<option value="${esc(y)}" ${this.state.year === y ? 'selected' : ''}>Tahun ${esc(y)}</option>`).join('');
    uSel.value = this.state.unit;
    ySel.value = this.state.year;
    $('#ppt-tone').value = this.state.tone;
    if (!$('#ppt-title').value) $('#ppt-title').value = this.state.title;
  },

  async ensureAllLoaded() {
    const st = $('#ppt-load-status');
    const keys = Object.keys(App.MODS);
    const pending = keys.filter(k => !App.MODS[k].mod().loaded);
    if (!pending.length) {
      st.textContent = '✓ 6 / 6 monitoring siap';
      st.className = 'chip ok';
      return;
    }
    st.textContent = `Memuat ${pending.length} monitoring…`;
    st.className = 'chip loading';
    await Promise.all(pending.map(k => App.loadTab(k, true)));
    const ready = keys.filter(k => App.MODS[k].mod().loaded).length;
    st.textContent = ready === keys.length ? '✓ 6 / 6 monitoring siap' : `✓ ${ready}/${keys.length} monitoring siap`;
    st.className = ready === keys.length ? 'chip ok' : 'chip warn';
  },

  loadLib() {
    if (window.PptxGenJS) return Promise.resolve(true);
    if (this.libPromise) return this.libPromise;
    this.libPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'assets/vendor/pptxgen.bundle.js?v=20261229c';
      s.onload = () => res(true);
      s.onerror = () => { this.libPromise = null; rej(new Error('Gagal memuat library PowerPoint')); };
      document.head.appendChild(s);
    });
    return this.libPromise;
  },

  async loadAssets() {
    if (this.assets) return this.assets;
    if (this.assetsPromise) return this.assetsPromise;
    const files = {
      coverBg: 'assets/img/ppt/cover-bg.jpg',
      closingBg: 'assets/img/ppt/closing-bg.jpg',
      danantara: 'assets/img/ppt/danantara-logo.png',
      plnLogo: 'assets/img/ppt/pln-logo.png',
      plnLogoWhite: 'assets/img/ppt/pln-logo-white.png',
      footerBar: 'assets/img/ppt/pln-footer-bar.png',
      plnMobile: 'assets/img/ppt/pln-mobile.png',
      tagline: 'assets/img/ppt/pln-tagline.png',
      urlWhite: 'assets/img/ppt/pln-url-white.png'
    };
    const toDataUrl = async url => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Gagal memuat aset ${url}`);
      const blob = await r.blob();
      return await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(new Error(`Gagal membaca aset ${url}`));
        fr.readAsDataURL(blob);
      });
    };
    this.assetsPromise = Promise.all(
      Object.entries(files).map(async ([k, u]) => [k, await toDataUrl(u)])
    ).then(entries => {
      this.assets = Object.fromEntries(entries);
      return this.assets;
    }).catch(e => { this.assetsPromise = null; throw e; });
    return this.assetsPromise;
  },

  hex(c) { return String(c || '').replace('#', ''); },

  shortLabel(u) {
    return Data.shortUnit(u).replace(/^PANGKALAN\s+/i, 'PKL. ');
  },

  monthlySeries(rows, yrFilter, dateGetter = r => r.year * 12 + r.month, hasDate = r => r.year && r.month != null) {
    const list = rows.filter(r => hasDate(r) && (!yrFilter || r.year == yrFilter));
    const map = new Map();
    for (const r of list) {
      const k = dateGetter(r);
      map.set(k, (map.get(k) || 0) + 1);
    }
    return [...map.keys()].sort((a, b) => a - b).map(k => ({ key: k, label: MON3[k % 12], val: map.get(k) || 0 }));
  },

  /* ---------- Agregasi Seluruh Data untuk Slide & Narasi ---------- */
  computeData() {
    const u = this.state.unit, y = this.state.year;
    const uMatch = r => !u || r.unit === u;
    const yMatch = r => !y || r.year == y;
    const unitScope = u ? [u] : UNIT_ORDER;
    const data = {
      unit: u,
      unitLabel: u ? `PLN ${Data.shortUnit(u)}` : 'PLN UP3 Pekanbaru',
      unitShort: u ? Data.shortUnit(u) : 'UP3 Pekanbaru',
      year: y,
      periodLabel: y ? `Tahun ${y}` : 'Seluruh Periode',
      modules: {}
    };

    // 1. kWh & MCB Gangguan
    if (Kwh.loaded) {
      const rows = Kwh.rows.filter(r => uMatch(r) && yMatch(r));
      const pend = rows.filter(r => !r.done), done = rows.length - pend.length;
      const over7 = pend.filter(r => r.umur != null && r.umur > 7).length;
      const oldest = pend.reduce((m, r) => (r.umur != null ? Math.max(m, r.umur) : m), 0);
      const dummyStok = u ? (Kwh.mon.units.find(x => x.unit === u)?.jumlah || 0) : (Kwh.mon.units.reduce((a, x) => a + x.jumlah, 0) || Kwh.mon.total?.jumlah || 0);
      const dummyPasang = Kwh.rows.filter(r => uMatch(r) && !r.done && r.tindak === 'PASANG DUMMY').length;
      const dummySisa = dummyStok - dummyPasang;
      const kwhPend = pend.filter(r => /KWH/.test(r.kelompok));
      const mcbPend = pend.filter(r => /MCB/.test(r.kelompok));
      let n1 = 0, n38 = 0, n31 = 0, nUnk = 0;
      for (const r of kwhPend) {
        const nt = Kwh.needType(r);
        if (nt === '1p') n1++; else if (nt === '3_80') n38++; else if (nt === '3_10') n31++; else nUnk++;
      }
      const needSum = n1 + n38 + n31;
      const sambung = rows.filter(r => r.tindak === 'SAMBUNG LANGSUNG').length;
      const byUlp = unitScope.map(unit => {
        const ur = Kwh.rows.filter(r => r.unit === unit && yMatch(r));
        const up = ur.filter(r => !r.done);
        const ud = ur.length - up.length;
        const uo7 = up.filter(r => r.umur != null && r.umur > 7).length;
        return { unit, label: this.shortLabel(unit), total: ur.length, done: ud, pend: up.length, over7: uo7, pct: pct(ud, ur.length) };
      });
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      data.modules.kwh = {
        total: rows.length, done, pend: pend.length, pctDone: pct(done, rows.length),
        over7, oldest, dummyStok, dummyPasang, dummySisa,
        kwhPend: kwhPend.length, mcbPend: mcbPend.length,
        n1, n38, n31, nUnk, needSum, sambung,
        lastDate: lastDt.getTime() ? fmtDate(lastDt) : '-',
        series: this.monthlySeries(rows, y, r => r.year * 12 + r.month, r => r.date && r.year && r.month != null),
        byUlp
      };
    }

    // 2. AMRisasi
    if (Amr.loaded) {
      const rows = Amr.rows.filter(r => uMatch(r) && yMatch(r));
      const kend = Amr.kendala.filter(uMatch);
      const am = rows.filter(r => r.kerja === 'AMRISASI').length, pm = rows.length - am;
      const topKend = topN(countBy(kend, r => r.kendala), 4);
      const topMerk = topN(countBy(rows.filter(r => r.merk), r => r.merk), 3);
      const topPerb = topN(countBy(rows.filter(r => r.perbaikan), r => r.perbaikan), 3);
      const byUlp = unitScope.map(unit => {
        const ur = Amr.rows.filter(r => r.unit === unit && yMatch(r));
        const uk = Amr.kendala.filter(r => r.unit === unit).length;
        const uam = ur.filter(r => r.kerja === 'AMRISASI').length;
        return { unit, label: this.shortLabel(unit), total: ur.length, am: uam, pm: ur.length - uam, kend: uk };
      });
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      data.modules.amr = {
        total: rows.length, am, pm, pctAm: pct(am, rows.length),
        kend: kend.length, topKend, topMerk, topPerb,
        lastDate: lastDt.getTime() ? fmtDate(lastDt) : '-',
        series: this.monthlySeries(rows, y),
        byUlp
      };
    }

    // 3. kWh Tua
    if (KwhTua.loaded) {
      const ods = KwhTua.ods.filter(uMatch);
      const val = KwhTua.valid.filter(uMatch);
      const odsDoneAll = ods.filter(r => r.done).length;
      const odsDonePeriod = ods.filter(r => r.done && (!y || !r.year || r.year == y)).length;
      const odsSisa = ods.length - odsDoneAll;
      const valDone = val.filter(r => r.done).length, valSisa = val.length - valDone;
      const over26Sisa = ods.filter(r => !r.done && /(26|30)/.test(r.range)).length;
      const over30Sisa = ods.filter(r => !r.done && /30/.test(r.range)).length;
      const byRange = KwhTua.RANGE_ORDER.map(rng => {
        const rr = ods.filter(r => r.range === rng);
        const rd = rr.filter(r => r.done).length;
        return { range: rng.replace('Lebih dari 30 th', '> 30 th'), target: rr.length, done: rd, sisa: rr.length - rd };
      });
      const byUlp = unitScope.map(unit => {
        const uo = KwhTua.ods.filter(r => r.unit === unit);
        const ud = uo.filter(r => r.done).length;
        const uv = KwhTua.valid.filter(r => r.unit === unit);
        const uvd = uv.filter(r => r.done).length;
        return { unit, label: this.shortLabel(unit), target: uo.length, done: ud, sisa: uo.length - ud, pct: pct(ud, uo.length), valTarget: uv.length, valDone: uvd };
      });
      const series = this.monthlySeries(ods.filter(r => r.done && (!y || !r.year || r.year == y)), '', r => (r.year || new Date().getFullYear()) * 12 + r.month, r => r.month != null);
      data.modules.kwhtua = {
        odsTarget: ods.length, odsDone: odsDonePeriod, odsDoneAll, odsSisa, pctOds: pct(odsDoneAll, ods.length),
        over26Sisa, over30Sisa,
        valTarget: val.length, valDone, valSisa, pctVal: pct(valDone, val.length),
        byRange, series, byUlp
      };
    }

    // 4. LBKB
    if (Lbkb.loaded) {
      const rows = Lbkb.rows.filter(r => uMatch(r) && yMatch(r));
      const sudah = rows.filter(r => r.done).length, belum = rows.length - sudah;
      const byId = new Map();
      rows.forEach(r => {
        if (!byId.has(r.idpel)) byId.set(r.idpel, new Set());
        byId.get(r.idpel).add(r.blth);
      });
      const rep2 = [...byId.values()].filter(s => s.size >= 2).length;
      const rep3 = [...byId.values()].filter(s => s.size >= 3).length;
      const sebabList = topN(countBy(rows, r => r.sebab), 5);
      const lastBlth = rows.reduce((m, r) => (r.blth > m ? r.blth : m), '');
      const byUlp = unitScope.map(unit => {
        const ur = Lbkb.rows.filter(r => r.unit === unit && yMatch(r));
        const us = ur.filter(r => r.done).length;
        const m = new Map();
        ur.forEach(r => { if (!m.has(r.idpel)) m.set(r.idpel, new Set()); m.get(r.idpel).add(r.blth); });
        const ur2 = [...m.values()].filter(s => s.size >= 2).length;
        return { unit, label: this.shortLabel(unit), total: ur.length, sudah: us, belum: ur.length - us, pctSudah: pct(us, ur.length), rep2: ur2 };
      });
      data.modules.lbkb = {
        total: rows.length, sudah, belum, pctSudah: pct(sudah, rows.length),
        uniqPel: byId.size, rep2, rep3, sebabList,
        lastBlth: lastBlth ? `${MON3[+lastBlth.slice(4, 6) - 1]} ${lastBlth.slice(0, 4)}` : '-',
        series: this.monthlySeries(rows, y),
        byUlp
      };
    }

    // 5. Ganti Meter KPI
    if (GmKpi.loaded) {
      const rows = GmKpi.rows.filter(r => uMatch(r) && yMatch(r));
      const activeMos = GmKpi.activeMonthsFor(rows);
      const maxMo = activeMos.length ? activeMos[activeMos.length - 1] : new Date().getMonth();
      const calcTg = unit => {
        const arr = GmKpi.target.get(unit);
        if (!arr) return { sdBln: 0, thn: 0 };
        const thn = arr.reduce((a, b) => a + b, 0);
        let sd = 0; activeMos.forEach(m => (sd += arr[m] || 0));
        return { sdBln: sd || thn, thn };
      };
      const tg = u ? calcTg(u) : [...GmKpi.target.keys()].reduce((a, k) => {
        const t = calcTg(k);
        a.sdBln += t.sdBln; a.thn += t.thn; return a;
      }, { sdBln: 0, thn: 0 });
      const pasca = rows.filter(r => r.layanan === 'Pascabayar').length;
      const pra = rows.filter(r => r.layanan === 'Prabayar').length;
      const aged = rows.filter(r => r.usia != null);
      const avgAge = aged.length ? aged.reduce((a, r) => a + r.usia, 0) / aged.length : 0;
      const over15 = aged.filter(r => r.usia > 15).length;
      const topSebab = topN(countBy(rows, r => r.sebab), 5);
      const byUlp = unitScope.map(unit => {
        const ur = GmKpi.rows.filter(r => r.unit === unit && yMatch(r));
        const ut = calcTg(unit);
        return { unit, label: this.shortLabel(unit), real: ur.length, tgSd: ut.sdBln, tgThn: ut.thn, pct: pct(ur.length, ut.sdBln), gap: Math.max(0, ut.sdBln - ur.length) };
      });
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      data.modules.gmkpi = {
        real: rows.length, tgSd: tg.sdBln, tgThn: tg.thn,
        pctCapai: pct(rows.length, tg.sdBln), pctThn: pct(rows.length, tg.thn),
        maxMoLabel: MON3[maxMo], pasca, pra, avgAge, over15, topSebab,
        lastDate: lastDt.getTime() ? fmtDate(lastDt) : '-',
        series: this.monthlySeries(rows, y),
        byUlp
      };
    }

    // 6. HarGardu & Validasi
    if (HarGardu.loaded) {
      const mRows = (HarGardu.masterEnriched || []).filter(uMatch);
      const hgRows = HarGardu.hg.filter(r => uMatch(r) && yMatch(r));
      const valRows = HarGardu.val.filter(r => r.done && uMatch(r) && yMatch(r));
      const hgIds = new Set(hgRows.map(r => r.idpel)), valIds = new Set(valRows.map(r => r.idpel));
      const sudahHg = y ? mRows.filter(m => hgIds.has(m.idpel)).length : mRows.filter(m => m.hgCount > 0).length;
      const belumHg = mRows.filter(m => m.hgCount === 0).length;
      const sudahVal = y ? mRows.filter(m => valIds.has(m.idpel)).length : mRows.filter(m => m.valCount > 0).length;
      const belumVal = mRows.filter(m => m.valCount === 0).length;
      const anom = valRows.filter(r => r.statusKet === 'Anomali / Temuan').length;
      const normal = valRows.filter(r => r.statusKet === 'Normal').length;
      const geo = HarGardu.allGeoCustomers.filter(uMatch).length;
      const byUlp = unitScope.map(unit => {
        const um = (HarGardu.masterEnriched || []).filter(m => m.unit === unit);
        const uhg = HarGardu.hg.filter(r => r.unit === unit && yMatch(r));
        const uval = HarGardu.val.filter(r => r.done && r.unit === unit && yMatch(r));
        const uhgIds = new Set(uhg.map(r => r.idpel)), uvalIds = new Set(uval.map(r => r.idpel));
        const shg = y ? um.filter(m => uhgIds.has(m.idpel)).length : um.filter(m => m.hgCount > 0).length;
        const sval = y ? um.filter(m => uvalIds.has(m.idpel)).length : um.filter(m => m.valCount > 0).length;
        return {
          unit, label: this.shortLabel(unit), master: um.length,
          hgDone: shg, hgBel: um.filter(m => m.hgCount === 0).length, pctHg: pct(shg, um.length), hgReal: uhg.length,
          valDone: sval, valBel: um.filter(m => m.valCount === 0).length, pctVal: pct(sval, um.length), valReal: uval.length,
          anom: uval.filter(r => r.statusKet === 'Anomali / Temuan').length
        };
      });
      data.modules.hargardu = {
        master: mRows.length, hgReal: hgRows.length, valReal: valRows.length,
        sudahHg, belumHg, pctHg: pct(sudahHg, mRows.length),
        sudahVal, belumVal, pctVal: pct(sudahVal, mRows.length),
        anom, normal, geo,
        series: this.monthlySeries([...hgRows, ...valRows], y),
        byUlp
      };
    }

    return data;
  },

  /* ---------- Generator Narasi Profesional Berbasis Data Live ---------- */
  buildNarratives(data) {
    const m = data.modules;
    const execTone = this.state.tone === 'exec';
    const isAll = !data.unit;
    const nar = { execHighlights: [], execActions: [], perMod: {} };

    // kWh & MCB
    if (m.kwh) {
      const k = m.kwh;
      const topPend = [...k.byUlp].sort((a, b) => b.pend - a.pend)[0];
      const topO7 = [...k.byUlp].sort((a, b) => b.over7 - a.over7)[0];
      const ulpTxt = isAll && topPend?.pend ? ` Tunggakan tertinggi berada di ${Data.shortUnit(topPend.unit)} (${fmt(topPend.pend)} laporan${topO7?.over7 ? `, dengan ${fmt(topO7.over7)} kasus >7 hari di ${Data.shortUnit(topO7.unit)}` : ''}).` : '';
      const insight = execTone
        ? `Dari total ${fmt(k.total)} laporan gangguan (${data.periodLabel}), tingkat penyelesaian telah mencapai ${fmt1(k.pctDone)}% (${fmt(k.done)} selesai), menyisakan ${fmt(k.pend)} laporan belum diganti (kWh ${fmt(k.kwhPend)}, MCB/MCCB ${fmt(k.mcbPend)}) dengan ${fmt(k.over7)} kasus melewati SLA 7 hari (terlama ${fmt(k.oldest)} hari).${ulpTxt}`
        : `Total ${fmt(k.total)} laporan; ${fmt(k.done)} (${fmt1(k.pctDone)}%) selesai, sisa ${fmt(k.pend)} belum diganti (${fmt(k.over7)} kasus >7 hari).`;
      const matTxt = `Kebutuhan material kWh belum terganti tercatat ${fmt(k.needSum)} unit (1 Fasa: ${fmt(k.n1)}, 3P 5/80A: ${fmt(k.n38)}, 3P 5/10A: ${fmt(k.n31)}${k.nUnk ? `, daya belum terpetakan: ${fmt(k.nUnk)}` : ''}).`;
      const dummyTxt = k.dummySisa < 0
        ? `Stok meter dummy defisit ${fmt(Math.abs(k.dummySisa))} unit (${fmt(k.dummyPasang)} terpasang dari stok ${fmt(k.dummyStok)}) sehingga perlu relokasi/penambahan segera.`
        : `Saldo stok meter dummy tersisa ${fmt(k.dummySisa)} dari ${fmt(k.dummyStok)} unit (${fmt(k.dummyPasang)} sedang terpasang).`;
      const action = `${matTxt} ${dummyTxt} Prioritaskan normalisasi pelanggan sambung langsung (${fmt(k.sambung)} kasus) dan penyelesaian tunggakan >7 hari.`;
      nar.perMod.kwh = { insight, action };
      nar.execHighlights.push(`kWh & MCB Gangguan: ${fmt1(k.pctDone)}% terselesaikan (${fmt(k.done)} dari ${fmt(k.total)} laporan), menyisakan ${fmt(k.pend)} tunggakan aktif.`);
      if (k.over7 > 0) nar.execActions.push(`Tuntaskan ${fmt(k.over7)} gangguan kWh/MCB >7 hari & siapkan ${fmt(k.needSum)} unit material kWh (${fmt(k.n1)} unit 1 Fasa, ${fmt(k.n38 + k.n31)} unit 3 Fasa).`);
    }

    // AMRisasi
    if (m.amr) {
      const a = m.amr;
      const topUlp = [...a.byUlp].sort((x, y) => y.total - x.total)[0];
      const topK = a.topKend[0];
      const topM = a.topMerk[0];
      const topP = a.topPerb[0];
      const insight = execTone
        ? `Realisasi pekerjaan AMRisasi tercatat sebanyak ${fmt(a.total)} pekerjaan, terdiri atas ${fmt(a.am)} pemasangan AMR baru (${fmt1(a.pctAm)}%) dan ${fmt(a.pm)} pemeliharaan.${isAll && topUlp?.total ? ` Kontribusi tertinggi berasal dari ${Data.shortUnit(topUlp.unit)} (${fmt(topUlp.total)} pekerjaan).` : ''}${topM ? ` Populasi merek meter terbanyak adalah ${topM[0]} (${fmt(topM[1])} unit).` : ''}`
        : `Total ${fmt(a.total)} pekerjaan AMR (${fmt(a.am)} baru, ${fmt(a.pm)} pemeliharaan); ${fmt(a.kend)} kendala meter.`;
      const action = a.kend
        ? `Terdapat ${fmt(a.kend)} kendala meter yang memerlukan kunjungan ulang, didominasi oleh "${topK ? topK[0] : 'Lainnya'}" (${topK ? fmt(topK[1]) : 0} kasus). Tindakan pemeliharaan terbanyak adalah ${topP ? `${topP[0]} (${fmt(topP[1])}×)` : '-'}; disarankan penjadwalan tim Pemeliharaan (HAR) AMR khusus beserta kelengkapan modem/SIM pengganti.`
        : `Seluruh pekerjaan AMR berjalan lancar tanpa tunggakan kendala meter; pertahankan kualitas komisioning di lapangan.`;
      nar.perMod.amr = { insight, action };
      nar.execHighlights.push(`AMRisasi & Pemeliharaan: ${fmt(a.total)} pekerjaan tuntas (${fmt(a.am)} AMR baru & ${fmt(a.pm)} pemeliharaan) dengan ${fmt(a.kend)} catatan kendala meter.`);
      if (a.kend > 0) nar.execActions.push(`Jadwalkan kunjungan ulang ${fmt(a.kend)} kendala AMR (dominan: ${topK ? topK[0] : '-'}) untuk menjaga tingkat keberhasilan baca otomatis.`);
    }

    // kWh Tua
    if (m.kwhtua) {
      const kt = m.kwhtua;
      const topUlp = [...kt.byUlp].sort((x, y) => y.pct - x.pct)[0];
      const lowUlp = [...kt.byUlp].filter(x => x.target > 0).sort((x, y) => x.pct - y.pct)[0];
      const insight = execTone
        ? `Dari target ${fmt(kt.odsTarget)} meter tua ODS, telah terealisasi ${fmt(kt.odsDoneAll)} meter (${fmt1(kt.pctOds)}%) dengan sisa ${fmt(kt.odsSisa)} meter — mencakup ${fmt(kt.over30Sisa)} meter berusia >30 tahun.${isAll && topUlp ? ` Progres tertinggi di ${Data.shortUnit(topUlp.unit)} (${fmt1(topUlp.pct)}%)` : ''}${isAll && lowUlp && lowUlp.unit !== topUlp?.unit ? ` dan terendah di ${Data.shortUnit(lowUlp.unit)} (${fmt1(lowUlp.pct)}%).` : '.'}`
        : `Realisasi ODS ${fmt(kt.odsDoneAll)}/${fmt(kt.odsTarget)} (${fmt1(kt.pctOds)}%), sisa ${fmt(kt.odsSisa)}; kWh Valid ${fmt(kt.valDone)}/${fmt(kt.valTarget)} (${fmt1(kt.pctVal)}%).`;
      const action = `Sementara untuk kWh Valid (tahun meter tidak valid), baru terselesaikan ${fmt(kt.valDone)} dari ${fmt(kt.valTarget)} meter (${fmt1(kt.pctVal)}%). Prioritaskan penggantian ${fmt(kt.over26Sisa)} meter rentang usia 26–30 tahun & >30 tahun untuk menekan risiko kWh error/macet serta menjaga akurasi aset APP.`;
      nar.perMod.kwhtua = { insight, action };
      nar.execHighlights.push(`Peremajaan kWh Tua: Realisasi ODS mencapai ${fmt1(kt.pctOds)}% (${fmt(kt.odsDoneAll)}/${fmt(kt.odsTarget)}) dan kWh Valid ${fmt1(kt.pctVal)}% (${fmt(kt.valDone)}/${fmt(kt.valTarget)}).`);
      if (kt.over30Sisa > 0 || kt.pctOds < 50) nar.execActions.push(`Akselerasi penggantian kWh Tua ODS (khususnya ${fmt(kt.over30Sisa)} meter usia >30 tahun) serta percepat verifikasi ${fmt(kt.valSisa)} kWh Valid.`);
    }

    // LBKB
    if (m.lbkb) {
      const lb = m.lbkb;
      const topS = lb.sebabList[0];
      const topRep = [...lb.byUlp].sort((x, y) => y.rep2 - x.rep2)[0];
      const insight = execTone
        ? `Tercatat ${fmt(lb.total)} kasus Kelainan Baca Meter (LBKB) pada ${fmt(lb.uniqPel)} pelanggan unik (s.d. ${lb.lastBlth}), dengan ${fmt(lb.sudah)} kasus (${fmt1(lb.pctSudah)}%) telah diganti/diselesaikan dan ${fmt(lb.belum)} belum selesai. Penyebab utama adalah "${topS ? topS[0] : '-'}" (${topS ? fmt(topS[1]) : 0} kasus).`
        : `Total ${fmt(lb.total)} kasus LBKB; ${fmt1(lb.pctSudah)}% selesai, ${fmt(lb.rep2)} IDPEL berulang ≥2× (${fmt(lb.rep3)} ≥3×).`;
      const action = lb.rep2
        ? `Perlu perhatian khusus terhadap ${fmt(lb.rep2)} IDPEL berulang ≥2× (${fmt(lb.rep3)} di antaranya ≥3×)${isAll && topRep?.rep2 ? `, tertinggi di ${Data.shortUnit(topRep.unit)} (${fmt(topRep.rep2)} IDPEL)` : ''}. Eksekusi penggantian fisik meter macet/buram berulang untuk mencegah taksasi rekening berkelanjutan.`
        : `Tidak terdapat IDPEL berulang ≥2× pada periode ini; pertahankan pengawasan akurasi pembacaan meter dan tindak lanjut kasus belum selesai (${fmt(lb.belum)} kasus).`;
      nar.perMod.lbkb = { insight, action };
      nar.execHighlights.push(`Pengendalian LBKB: ${fmt1(lb.pctSudah)}% dari ${fmt(lb.total)} kasus tertangani, dengan ${fmt(lb.rep2)} IDPEL tercatat berulang ≥2 kali.`);
      if (lb.rep2 > 0) nar.execActions.push(`Tertibkan ${fmt(lb.rep2)} pelanggan LBKB berulang ≥2× (dominan: ${topS ? topS[0] : '-'}) agar kelainan tidak terulang pada periode BLTH berikutnya.`);
    }

    // Ganti Meter KPI
    if (m.gmkpi) {
      const gm = m.gmkpi;
      const topU = [...gm.byUlp].filter(x => x.tgSd > 0).sort((x, y) => y.pct - x.pct)[0];
      const gapU = [...gm.byUlp].filter(x => x.gap > 0).sort((x, y) => y.gap - x.gap)[0];
      const topS = gm.topSebab[0];
      const insight = execTone
        ? `Realisasi peremajaan Ganti Meter KPI (berdasarkan tanggal peremajaan) mencapai ${fmt(gm.real)} meter atau ${fmt1(gm.pctCapai)}% terhadap target kumulatif s.d. ${gm.maxMoLabel} (${fmt(gm.tgSd)} meter) dan ${fmt1(gm.pctThn)}% dari target tahunan (${fmt(gm.tgThn)}). Layanan terdiri dari ${fmt(gm.pasca)} Pascabayar dan ${fmt(gm.pra)} Prabayar dengan rata-rata usia meter lama ${fmt1(gm.avgAge)} tahun.`
        : `Realisasi ${fmt(gm.real)} / ${fmt(gm.tgSd)} target s.d. ${gm.maxMoLabel} (${fmt1(gm.pctCapai)}%), rata-rata usia meter ${fmt1(gm.avgAge)} tahun.`;
      const rem = Math.max(0, gm.tgSd - gm.real);
      const action = `${topS ? `Sebab penggantian dominan adalah "${topS[0]}" (${fmt(topS[1])} meter). ` : ''}${isAll && topU ? `Capaian terbaik di ${Data.shortUnit(topU.unit)} (${fmt1(topU.pct)}%). ` : ''}${rem > 0 ? `Masih terdapat selisih ${fmt(rem)} meter dari target kumulatif${isAll && gapU ? ` (selisih terbesar di ${Data.shortUnit(gapU.unit)}: ${fmt(gapU.gap)} meter)` : ''}; dorong sinkronisasi entri PDL peremajaan dan realisasi WO lapangan.` : 'Target kumulatif KPI telah tercapai (>100%); pertahankan akselerasi menuju target tahunan penuh.'}`;
      nar.perMod.gmkpi = { insight, action };
      nar.execHighlights.push(`Ganti Meter KPI: Tercapai ${fmt1(gm.pctCapai)}% (${fmt(gm.real)} dari ${fmt(gm.tgSd)} target s.d. ${gm.maxMoLabel}; ${fmt1(gm.pctThn)}% target setahun).`);
      if (gm.pctCapai < 95) nar.execActions.push(`Akselerasi pemenuhan kekurangan ${fmt(rem)} penggantian meter KPI s.d. ${gm.maxMoLabel}${isAll && gapU ? `, terutama di ${Data.shortUnit(gapU.unit)}` : ''}.`);
    }

    // HarGardu & Validasi
    if (m.hargardu) {
      const hg = m.hargardu;
      const worstVal = [...hg.byUlp].filter(x => x.valBel > 0).sort((x, y) => y.valBel - x.valBel)[0];
      const insight = execTone
        ? `Dari total ${fmt(hg.master)} pelanggan potensial pada Master Pelanggan, cakupan HarGardu mencapai ${fmt1(hg.pctHg)}% (${fmt(hg.sudahHg)} pelanggan · ${fmt(hg.hgReal)} realisasi) dan Validasi Potensial mencapai ${fmt1(hg.pctVal)}% (${fmt(hg.sudahVal)} pelanggan · ${fmt(hg.valReal)} realisasi). Data koordinat GPS sudah terpetakan pada ${fmt(hg.geo)} titik.`
        : `Master ${fmt(hg.master)} pelanggan: HarGardu ${fmt1(hg.pctHg)}% (belum ${fmt(hg.belumHg)}), Validasi ${fmt1(hg.pctVal)}% (belum ${fmt(hg.belumVal)}), anomali ${fmt(hg.anom)}.`;
      const action = `Masih terdapat ${fmt(hg.belumHg)} pelanggan belum pernah HarGardu dan ${fmt(hg.belumVal)} pelanggan belum Validasi Potensial${isAll && worstVal ? ` (terbanyak di ${Data.shortUnit(worstVal.unit)}: ${fmt(worstVal.valBel)} pelanggan)` : ''}. Ditemukan ${fmt(hg.anom)} temuan/anomali validasi yang wajib ditindaklanjuti untuk pengamanan pendapatan (P2TL & HAR gardu).`;
      nar.perMod.hargardu = { insight, action };
      nar.execHighlights.push(`HarGardu & Validasi: Cakupan HarGardu ${fmt1(hg.pctHg)}% & Validasi ${fmt1(hg.pctVal)}% dari ${fmt(hg.master)} pelanggan potensial (${fmt(hg.geo)} titik GPS).`);
      if (hg.belumVal > 0 || hg.anom > 0) nar.execActions.push(`Tuntaskan ${fmt(hg.belumVal)} pelanggan belum validasi & tindak lanjuti ${fmt(hg.anom)} temuan/anomali validasi potensial.`);
    }

    if (this.state.note.trim()) {
      nar.execActions.push(`Catatan Pimpinan: ${this.state.note.trim()}`);
    }
    return nar;
  },

  /* ---------- Preview HTML di Modal ---------- */
  renderPreview() {
    const box = $('#ppt-preview');
    if (!box) return;
    const data = this.computeData();
    const nar = this.buildNarratives(data);
    const activeMods = Object.entries(this.state.mods).filter(([, v]) => v).map(([k]) => k);
    const modTitles = {
      kwh: 'Progres kWh & MCB Gangguan',
      amr: 'Progres AMRisasi & Pemeliharaan',
      kwhtua: 'Progres kWh Tua (ODS & Valid)',
      lbkb: 'Pengendalian LBKB',
      gmkpi: 'Capaian Ganti Meter KPI',
      hargardu: 'HarGardu & Validasi Potensial'
    };
    const slidePlan = [
      'Slide 1 · Halaman Sampul Resmi (PLN × Danantara)',
      'Slide 2 · Ringkasan Eksekutif & Narasi Terpadu',
      ...activeMods.filter(k => data.modules[k]).map((k, i) => `Slide ${i + 3} · ${modTitles[k]} (Grafik + Narasi)`),
      ...(activeMods.length ? [`Slide ${activeMods.filter(k => data.modules[k]).length + 3} · Matriks Kinerja ULP & Rencana Aksi`] : []),
      `Slide ${(activeMods.filter(k => data.modules[k]).length || 0) + (activeMods.length ? 4 : 3)} · Penutup (Terima Kasih)`
    ];

    box.innerHTML = `
      <div class="ppt-prev-head">
        <div>
          <span class="ppt-badge">FORMAT 16:9 · PLN × DANANTARA</span>
          <h4>${esc(this.state.title || 'LAPORAN PROGRES PEKERJAAN MONITORING TERPADU')}</h4>
          <p class="muted">${esc(data.unitLabel)} · ${esc(data.periodLabel)} · Total ${slidePlan.length} slide siap ekspor (.pptx)</p>
        </div>
      </div>
      <div class="ppt-prev-grid">
        <div class="ppt-prev-card ok">
          <b>Narasi Capaian Utama (Highlights)</b>
          <ul>${nar.execHighlights.length ? nar.execHighlights.map(x => `<li>${esc(x)}</li>`).join('') : '<li class="muted">Memuat data monitoring…</li>'}</ul>
        </div>
        <div class="ppt-prev-card warn">
          <b>Fokus Perhatian & Rekomendasi Strategis</b>
          <ul>${nar.execActions.length ? nar.execActions.map(x => `<li>${esc(x)}</li>`).join('') : '<li class="muted">Semua indikator dalam kondisi terkendali.</li>'}</ul>
        </div>
      </div>
      <div class="ppt-slides-list">
        ${slidePlan.map(s => `<span>${esc(s)}</span>`).join('')}
      </div>`;
  },

  copyNarrative() {
    const data = this.computeData();
    const nar = this.buildNarratives(data);
    const lines = [
      `${this.state.title || 'LAPORAN PROGRES PEKERJAAN MONITORING TERPADU'}`,
      `${data.unitLabel} — ${data.periodLabel}`,
      '',
      'CAPAIAN UTAMA:',
      ...nar.execHighlights.map(h => `• ${h}`),
      '',
      'FOKUS PERHATIAN & REKOMENDASI:',
      ...nar.execActions.map(a => `• ${a}`),
      '',
      'RINCIAN NARASI PER MODUL:'
    ];
    for (const [k, v] of Object.entries(nar.perMod)) {
      if (!this.state.mods[k]) continue;
      lines.push(`\n[${k.toUpperCase()}]\nAnalisis: ${v.insight}\nRekomendasi: ${v.action}`);
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      const st = $('#ppt-load-status');
      st.textContent = '✓ Narasi disalin ke clipboard';
      st.className = 'chip ok';
    });
  },

  /* ---------- Helper Desain Slide Template PLN (13.333 × 7.5 in) ---------- */
  addTemplateChrome(pres, slide, title, subtitle, pageNum, assets) {
    slide.background = { color: 'FFFFFF' };
    // Judul kiri atas + garis aksen teal (#00A0B8) persis slideLayout3
    slide.addText(title, {
      x: 0.72, y: 0.40, w: 9.40, h: 0.50,
      fontFace: 'Calibri', fontSize: 22, bold: true, color: this.PLN.navy, margin: 0, valign: 'middle'
    });
    slide.addShape(pres.ShapeType.rect, {
      x: 0.72, y: 0.94, w: 1.26, h: 0.055,
      fill: { color: this.PLN.teal }, line: { color: this.PLN.teal, width: 0 }
    });
    slide.addText(subtitle, {
      x: 2.10, y: 0.87, w: 8.20, h: 0.24,
      fontFace: 'Calibri', fontSize: 10.5, color: this.PLN.slate, margin: 0, valign: 'middle'
    });
    // Logo PLN kanan atas
    slide.addImage({ data: assets.plnLogo, x: 10.83, y: 0.36, w: 2.05, h: 0.72 });
    // Ribbon footer kiri bawah + www.pln.co.id | 0X kanan bawah
    slide.addImage({ data: assets.footerBar, x: 0, y: 6.64, w: 9.88, h: 0.86 });
    slide.addText('www.pln.co.id   |', {
      x: 10.45, y: 6.95, w: 1.95, h: 0.32,
      fontFace: 'Calibri', fontSize: 11, color: this.PLN.deepTeal, align: 'right', margin: 0
    });
    slide.addText(String(pageNum).padStart(2, '0'), {
      x: 12.43, y: 6.95, w: 0.55, h: 0.32,
      fontFace: 'Calibri', fontSize: 11, bold: true, color: this.PLN.deepTeal, align: 'left', margin: 0
    });
  },

  addKpiCards(pres, slide, items, y = 1.26) {
    const gap = 0.20, startX = 0.72, totalW = 11.89;
    const w = (totalW - gap * (items.length - 1)) / items.length;
    items.forEach((it, idx) => {
      const x = startX + idx * (w + gap);
      const col = this.hex(it.color || this.PLN.teal);
      slide.addShape(pres.ShapeType.roundRect, {
        x, y, w, h: 1.05, rectRadius: 0.06,
        fill: { color: this.PLN.bgSoft },
        line: { color: this.PLN.border, width: 1 }
      });
      slide.addShape(pres.ShapeType.rect, {
        x, y, w, h: 0.06,
        fill: { color: col }, line: { color: col, width: 0 }
      });
      slide.addText(it.label.toUpperCase(), {
        x: x + 0.14, y: y + 0.13, w: w - 0.28, h: 0.22,
        fontFace: 'Calibri', fontSize: 8.5, bold: true, color: this.PLN.mute, margin: 0
      });
      slide.addText(String(it.val), {
        x: x + 0.14, y: y + 0.36, w: w - 0.28, h: 0.38,
        fontFace: 'Calibri', fontSize: 20, bold: true, color: col, margin: 0
      });
      slide.addText(String(it.sub || ''), {
        x: x + 0.14, y: y + 0.75, w: w - 0.28, h: 0.24,
        fontFace: 'Calibri', fontSize: 8.5, color: this.PLN.slate, margin: 0
      });
    });
  },

  addNarrativeBox(pres, slide, box, insight, action, extras = [], accent = '00A0B8') {
    const { x, y, w, h } = box;
    const ac = this.hex(accent);
    slide.addShape(pres.ShapeType.roundRect, {
      x, y, w, h, rectRadius: 0.06,
      fill: { color: 'FFFFFF' }, line: { color: this.PLN.border, width: 1 }
    });
    slide.addShape(pres.ShapeType.rect, {
      x, y, w: 0.08, h,
      fill: { color: ac }, line: { color: ac, width: 0 }
    });
    // Bagian Analisis
    slide.addText('NARASI ANALISIS PROGRES', {
      x: x + 0.22, y: y + 0.14, w: w - 0.36, h: 0.24,
      fontFace: 'Calibri', fontSize: 9.5, bold: true, color: ac, margin: 0
    });
    slide.addText(insight, {
      x: x + 0.22, y: y + 0.40, w: w - 0.36, h: 1.38,
      fontFace: 'Calibri', fontSize: 10.5, color: this.PLN.navy, margin: 0, valign: 'top', lineSpacingMultiple: 1.15
    });
    // Garis pemisah tipis
    slide.addShape(pres.ShapeType.rect, {
      x: x + 0.22, y: y + 1.84, w: w - 0.40, h: 0.015,
      fill: { color: this.PLN.border }, line: { color: this.PLN.border, width: 0 }
    });
    // Bagian Rekomendasi / Tindak Lanjut
    slide.addText('ARAHAN & TINDAK LANJUT', {
      x: x + 0.22, y: y + 1.94, w: w - 0.36, h: 0.24,
      fontFace: 'Calibri', fontSize: 9.5, bold: true, color: this.PLN.amber, margin: 0
    });
    slide.addText(action, {
      x: x + 0.22, y: y + 2.20, w: w - 0.36, h: extras.length ? 1.05 : 1.55,
      fontFace: 'Calibri', fontSize: 10.2, color: this.PLN.slate, margin: 0, valign: 'top', lineSpacingMultiple: 1.15
    });
    // Ringkasan info tambahan di bawah (jika ada)
    if (extras.length) {
      slide.addShape(pres.ShapeType.roundRect, {
        x: x + 0.20, y: y + h - 0.72, w: w - 0.36, h: 0.56, rectRadius: 0.04,
        fill: { color: this.PLN.bgSoft }, line: { color: this.PLN.border, width: 0.75 }
      });
      slide.addText(extras.join('   ·   '), {
        x: x + 0.32, y: y + h - 0.67, w: w - 0.58, h: 0.46,
        fontFace: 'Calibri', fontSize: 9, bold: true, color: this.PLN.deepTeal, margin: 0, valign: 'middle'
      });
    }
    slide.addNotes(`NARASI ANALISIS:\n${insight}\n\nARAHAN & TINDAK LANJUT:\n${action}`);
  },

  addChartCard(pres, slide, box, title, chartType, series, opts = {}) {
    const { x, y, w, h } = box;
    slide.addShape(pres.ShapeType.roundRect, {
      x, y, w, h, rectRadius: 0.06,
      fill: { color: 'FFFFFF' }, line: { color: this.PLN.border, width: 1 }
    });
    slide.addText(title, {
      x: x + 0.20, y: y + 0.12, w: w - 0.40, h: 0.28,
      fontFace: 'Calibri', fontSize: 11.5, bold: true, color: this.PLN.deepTeal, margin: 0
    });
    if (!series || !series.length || !series[0].labels?.length) {
      slide.addText('Belum ada data pada filter ini', {
        x: x + 0.2, y: y + h / 2 - 0.2, w: w - 0.4, h: 0.4,
        fontFace: 'Calibri', fontSize: 11, color: this.PLN.mute, align: 'center'
      });
      return;
    }
    const baseOpts = {
      x: x + 0.14, y: y + 0.44, w: w - 0.28, h: h - 0.54,
      showLegend: series.length > 1 || chartType === pres.ChartType.doughnut,
      legendPos: chartType === pres.ChartType.doughnut ? 'b' : 't',
      legendFontSize: 8.5,
      showValue: true,
      dataLabelFontSize: 8,
      dataLabelColor: '1E293B',
      catAxisLabelFontSize: 8,
      valAxisLabelFontSize: 8,
      catAxisLabelColor: '475569',
      valAxisLabelColor: '64748B',
      valGridLine: { color: 'E2E8F0', size: 0.5 },
      catGridLine: { style: 'none' },
      chartColors: opts.colors || [this.PLN.teal, this.PLN.red, this.PLN.blue, this.PLN.amber, this.PLN.green],
      ...opts
    };
    slide.addChart(chartType, series, baseOpts);
  },

  /* ---------- Builders per Slide ---------- */
  buildCoverSlide(pres, data, assets) {
    const s = pres.addSlide();
    s.addImage({ data: assets.coverBg, x: 0, y: 0, w: 13.3333, h: 7.5 });
    s.addImage({ data: assets.danantara, x: 0.32, y: 0.22, w: 1.93, h: 0.51 });
    s.addImage({ data: assets.plnLogo, x: 11.55, y: 0.20, w: 1.48, h: 0.55 });
    s.addImage({ data: assets.plnMobile, x: 0.20, y: 6.73, w: 0.58, h: 0.58 });
    s.addImage({ data: assets.urlWhite, x: 12.10, y: 7.12, w: 1.03, h: 0.17 });

    const titleTxt = (this.state.title || 'LAPORAN PROGRES PEKERJAAN MONITORING TERPADU').toUpperCase();
    s.addText(titleTxt, {
      x: 0.56, y: 1.45, w: 10.6, h: 0.85,
      fontFace: 'Arial', fontSize: 23, bold: true, color: '2B6CB0', margin: 0, valign: 'bottom'
    });
    s.addText(data.unitLabel.toUpperCase(), {
      x: 0.56, y: 2.34, w: 10.6, h: 0.62,
      fontFace: 'Arial', fontSize: 32, bold: true, color: 'E11D48', margin: 0, valign: 'top'
    });
    s.addText('kWh & MCB Gangguan  |  AMRisasi  |  kWh Tua  |  LBKB  |  Ganti Meter KPI  |  HarGardu & Validasi', {
      x: 0.56, y: 3.00, w: 9.8, h: 0.32,
      fontFace: 'Calibri', fontSize: 12.5, bold: true, color: '0C5971', margin: 0
    });

    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const now = new Date();
    const periodTxt = data.year ? `Periode ${data.periodLabel}` : 'Seluruh Periode';
    const dateLine = `${days[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}  ·  ${periodTxt}`;
    s.addText(`${dateLine}\nPT PLN (Persero)`, {
      x: 0.56, y: 3.45, w: 6.8, h: 0.72,
      fontFace: 'Calibri', fontSize: 14, bold: true, color: '275E6D', margin: 0, lineSpacingMultiple: 1.25
    });
  },

  buildExecSummarySlide(pres, data, nar, pageNum, assets) {
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Ringkasan Eksekutif & Progres Kinerja Terpadu', `${data.unitLabel} · ${data.periodLabel}`, pageNum, assets);

    const m = data.modules;
    const snapCards = [
      m.kwh && { t: 'kWh & MCB Gangguan', v: `${fmt1(m.kwh.pctDone)}%`, sub: `${fmt(m.kwh.done)} selesai · ${fmt(m.kwh.pend)} belum (${fmt(m.kwh.over7)} >7 hr)`, c: m.kwh.over7 ? this.PLN.red : this.PLN.green },
      m.amr && { t: 'AMRisasi & Pemeliharaan', v: fmt(m.amr.total), sub: `${fmt(m.amr.am)} AMR baru · ${fmt(m.amr.kend)} kendala meter`, c: this.PLN.sky },
      m.kwhtua && { t: 'kWh Tua (ODS)', v: `${fmt1(m.kwhtua.pctOds)}%`, sub: `${fmt(m.kwhtua.odsDoneAll)}/${fmt(m.kwhtua.odsTarget)} ODS · Valid ${fmt1(m.kwhtua.pctVal)}%`, c: this.PLN.violet },
      m.lbkb && { t: 'Kelainan Baca (LBKB)', v: fmt(m.lbkb.total), sub: `${fmt1(m.lbkb.pctSudah)}% selesai · ${fmt(m.lbkb.rep2)} IDPEL ≥2×`, c: this.PLN.blue },
      m.gmkpi && { t: 'Ganti Meter KPI', v: `${fmt1(m.gmkpi.pctCapai)}%`, sub: `${fmt(m.gmkpi.real)}/${fmt(m.gmkpi.tgSd)} target s.d. ${m.gmkpi.maxMoLabel}`, c: m.gmkpi.pctCapai >= 95 ? this.PLN.green : this.PLN.amber },
      m.hargardu && { t: 'HarGardu & Validasi', v: `${fmt1(m.hargardu.pctVal)}%`, sub: `Validasi ${fmt(m.hargardu.sudahVal)}/${fmt(m.hargardu.master)} · HarGardu ${fmt1(m.hargardu.pctHg)}% · ${fmt(m.hargardu.anom)} anomali`, c: this.PLN.teal }
    ].filter(Boolean);

    const cols = Math.min(3, Math.max(1, snapCards.length));
    const cardW = (11.89 - 0.18 * (cols - 1)) / cols;
    snapCards.forEach((c, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      const x = 0.72 + col * (cardW + 0.18), y = 1.22 + row * 0.94;
      s.addShape(pres.ShapeType.roundRect, { x, y, w: cardW, h: 0.84, rectRadius: 0.05, fill: { color: this.PLN.bgSoft }, line: { color: this.PLN.border, width: 1 } });
      s.addShape(pres.ShapeType.rect, { x, y, w: 0.07, h: 0.84, fill: { color: c.c }, line: { color: c.c, width: 0 } });
      s.addText(c.t.toUpperCase(), { x: x + 0.16, y: y + 0.08, w: cardW - 1.35, h: 0.22, fontFace: 'Calibri', fontSize: 8.5, bold: true, color: this.PLN.slate, margin: 0 });
      s.addText(c.v, { x: x + cardW - 1.25, y: y + 0.06, w: 1.12, h: 0.34, fontFace: 'Calibri', fontSize: 16, bold: true, color: c.c, align: 'right', margin: 0 });
      s.addText(c.sub, { x: x + 0.16, y: y + 0.42, w: cardW - 0.26, h: 0.34, fontFace: 'Calibri', fontSize: 8.8, color: this.PLN.navy, margin: 0 });
    });

    const narY = snapCards.length > 3 ? 3.16 : 2.24;
    const narH = 6.46 - narY;
    // Kartu Narasi Kiri (Highlights)
    s.addShape(pres.ShapeType.roundRect, { x: 0.72, y: narY, w: 5.84, h: narH, rectRadius: 0.06, fill: { color: this.PLN.bgTeal }, line: { color: '99F6E4', width: 1 } });
    s.addText('CAPAIAN UTAMA KINERJA', { x: 0.90, y: narY + 0.12, w: 5.48, h: 0.26, fontFace: 'Calibri', fontSize: 10.5, bold: true, color: this.PLN.deepTeal, margin: 0 });
    const hlRuns = (nar.execHighlights.length ? nar.execHighlights : ['Data belum tersedia']).map(t => ({ text: t, options: { bullet: true, breakLine: true } }));
    s.addText(hlRuns, { x: 0.90, y: narY + 0.42, w: 5.48, h: narH - 0.52, fontFace: 'Calibri', fontSize: 9.8, color: this.PLN.navy, valign: 'top', lineSpacingMultiple: 1.15 });

    // Kartu Narasi Kanan (Rekomendasi Strategis)
    s.addShape(pres.ShapeType.roundRect, { x: 6.76, y: narY, w: 5.85, h: narH, rectRadius: 0.06, fill: { color: this.PLN.bgWarn }, line: { color: 'FED7AA', width: 1 } });
    s.addText('FOKUS PERHATIAN & REKOMENDASI STRATEGIS', { x: 6.94, y: narY + 0.12, w: 5.49, h: 0.26, fontFace: 'Calibri', fontSize: 10.5, bold: true, color: 'C2410C', margin: 0 });
    const acRuns = (nar.execActions.length ? nar.execActions : ['Seluruh target dan backlog dalam kondisi terkendali.']).map(t => ({ text: t, options: { bullet: true, breakLine: true } }));
    s.addText(acRuns, { x: 6.94, y: narY + 0.42, w: 5.49, h: narH - 0.52, fontFace: 'Calibri', fontSize: 9.8, color: this.PLN.navy, valign: 'top', lineSpacingMultiple: 1.15 });
    s.addNotes(`HIGHLIGHTS:\n- ${nar.execHighlights.join('\n- ')}\n\nREKOMENDASI:\n- ${nar.execActions.join('\n- ')}`);
  },

  buildKwhSlide(pres, data, nar, pageNum, assets) {
    const k = data.modules.kwh;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Progres Penanganan Gangguan kWh & MCB/MCCB', `${data.unitLabel} · ${data.periodLabel} · Data s.d. ${k.lastDate}`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: 'Total Laporan', val: fmt(k.total), sub: `${fmt(k.done)} selesai (${fmt1(k.pctDone)}%)`, color: this.PLN.teal },
      { label: 'Belum Diganti', val: fmt(k.pend), sub: `kWh ${fmt(k.kwhPend)} · MCB/MCCB ${fmt(k.mcbPend)}`, color: k.pend ? this.PLN.amber : this.PLN.green },
      { label: 'Lewat 7 Hari (>7 Hr)', val: fmt(k.over7), sub: `Umur terlama: ${fmt(k.oldest)} hari`, color: k.over7 ? this.PLN.red : this.PLN.green },
      { label: 'Kebutuhan kWh & Dummy', val: `${fmt(k.needSum)} unit`, sub: `1P ${fmt(k.n1)} · 3P ${fmt(k.n38 + k.n31)} · Sisa dummy ${fmt(k.dummySisa)}`, color: k.dummySisa < 0 ? this.PLN.red : this.PLN.blue }
    ]);

    const useMonthly = Boolean(data.unit) && k.series.length > 0;
    const chartTitle = useMonthly ? 'Tren Laporan Gangguan per Bulan' : 'Rekap Penyelesaian Gangguan per ULP';
    const chartSeries = useMonthly
      ? [{ name: 'Laporan Gangguan', labels: k.series.map(x => x.label), values: k.series.map(x => x.val) }]
      : [
          { name: 'Sudah Diganti', labels: k.byUlp.map(x => x.label), values: k.byUlp.map(x => x.done) },
          { name: 'Belum Diganti', labels: k.byUlp.map(x => x.label), values: k.byUlp.map(x => x.pend) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, chartTitle, pres.ChartType.bar, chartSeries, {
      barDir: 'col',
      barGrouping: useMonthly ? 'clustered' : 'stacked',
      colors: [this.PLN.teal, this.PLN.red]
    });

    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.kwh.insight, nar.perMod.kwh.action, [
      `1 Fasa: ${fmt(k.n1)}`, `3P 5/80A: ${fmt(k.n38)}`, `3P 5/10A: ${fmt(k.n31)}`, `Sambung Langsung: ${fmt(k.sambung)}`
    ], this.PLN.teal);
  },

  buildAmrSlide(pres, data, nar, pageNum, assets) {
    const a = data.modules.amr;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Progres AMRisasi & Pemeliharaan Modem AMR', `${data.unitLabel} · ${data.periodLabel} · Data s.d. ${a.lastDate}`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: 'Total Pekerjaan AMR', val: fmt(a.total), sub: `Porsi AMRisasi baru ${fmt1(a.pctAm)}%`, color: this.PLN.sky },
      { label: 'AMRisasi Baru', val: fmt(a.am), sub: 'Pemasangan modem baru', color: this.PLN.teal },
      { label: 'Pemeliharaan', val: fmt(a.pm), sub: a.topPerb[0] ? `Terbanyak: ${a.topPerb[0][0]}` : '-', color: this.PLN.blue },
      { label: 'Kendala Meter', val: fmt(a.kend), sub: a.topKend[0] ? `${a.topKend[0][0]} (${fmt(a.topKend[0][1])})` : 'Tidak ada kendala', color: a.kend ? this.PLN.red : this.PLN.green }
    ]);

    const useMonthly = Boolean(data.unit) && a.series.length > 0;
    const chartSeries = useMonthly
      ? [{ name: 'Pekerjaan AMR', labels: a.series.map(x => x.label), values: a.series.map(x => x.val) }]
      : [
          { name: 'AMRisasi Baru', labels: a.byUlp.map(x => x.label), values: a.byUlp.map(x => x.am) },
          { name: 'Pemeliharaan', labels: a.byUlp.map(x => x.label), values: a.byUlp.map(x => x.pm) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, useMonthly ? 'Tren Realisasi AMR per Bulan' : 'Realisasi AMRisasi vs Pemeliharaan per ULP', pres.ChartType.bar, chartSeries, {
      barDir: 'col',
      barGrouping: useMonthly ? 'clustered' : 'stacked',
      colors: [this.PLN.sky, this.PLN.amber]
    });

    const merkTxt = a.topMerk.length ? `Merek terbanyak: ${a.topMerk.map(x => `${x[0]} (${fmt(x[1])})`).slice(0, 2).join(', ')}` : 'Merek meter lengkap';
    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.amr.insight, nar.perMod.amr.action, [
      merkTxt, `Kunjungan ulang kendala: ${fmt(a.kend)}`
    ], this.PLN.sky);
  },

  buildKwhTuaSlide(pres, data, nar, pageNum, assets) {
    const kt = data.modules.kwhtua;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Progres Penggantian kWh Tua (ODS) & kWh Valid', `${data.unitLabel} · Target ODS ${fmt(kt.odsTarget)} & kWh Valid ${fmt(kt.valTarget)}`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: 'Target kWh Tua ODS', val: fmt(kt.odsTarget), sub: `Realisasi: ${fmt(kt.odsDoneAll)} (${fmt1(kt.pctOds)}%)`, color: this.PLN.violet },
      { label: 'Sisa Target ODS', val: fmt(kt.odsSisa), sub: `Usia >30 tahun tersisa: ${fmt(kt.over30Sisa)}`, color: kt.odsSisa ? this.PLN.amber : this.PLN.green },
      { label: 'Target kWh Valid', val: fmt(kt.valTarget), sub: `Selesai: ${fmt(kt.valDone)} (${fmt1(kt.pctVal)}%)`, color: this.PLN.blue },
      { label: 'Sisa kWh Valid', val: fmt(kt.valSisa), sub: 'Status tahun meter tidak valid', color: kt.valSisa ? this.PLN.red : this.PLN.green }
    ]);

    const useRange = Boolean(data.unit);
    const chartSeries = useRange
      ? [
          { name: 'Sudah Ganti', labels: kt.byRange.map(x => x.range), values: kt.byRange.map(x => x.done) },
          { name: 'Sisa Target', labels: kt.byRange.map(x => x.range), values: kt.byRange.map(x => x.sisa) }
        ]
      : [
          { name: 'Realisasi (%)', labels: kt.byUlp.map(x => x.label), values: kt.byUlp.map(x => Number(x.pct.toFixed(1))) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, useRange ? 'Sebaran kWh Tua ODS per Range Usia' : 'Persentase Realisasi kWh Tua ODS per ULP (%)', pres.ChartType.bar, chartSeries, {
      barDir: 'col',
      barGrouping: useRange ? 'stacked' : 'clustered',
      colors: [this.PLN.violet, this.PLN.amber]
    });

    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.kwhtua.insight, nar.perMod.kwhtua.action, [
      `Sisa usia 26–30 & >30 tahun: ${fmt(kt.over26Sisa)}`, `kWh Valid selesai: ${fmt(kt.valDone)}`
    ], this.PLN.violet);
  },

  buildLbkbSlide(pres, data, nar, pageNum, assets) {
    const lb = data.modules.lbkb;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Progres Pengendalian LBKB (Kelainan Baca Meter)', `${data.unitLabel} · ${data.periodLabel} · BLTH s.d. ${lb.lastBlth}`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: 'Total Kasus LBKB', val: fmt(lb.total), sub: `${fmt(lb.uniqPel)} pelanggan unik`, color: this.PLN.blue },
      { label: 'Sudah Diganti / Verifikasi', val: fmt(lb.sudah), sub: `${fmt1(lb.pctSudah)}% tertangani`, color: this.PLN.green },
      { label: 'Belum Ditindaklanjuti', val: fmt(lb.belum), sub: 'Menunggu verifikasi / penggantian', color: lb.belum ? this.PLN.amber : this.PLN.green },
      { label: 'IDPEL Berulang ≥2×', val: fmt(lb.rep2), sub: `${fmt(lb.rep3)} pelanggan berulang ≥3×`, color: lb.rep2 ? this.PLN.red : this.PLN.green }
    ]);

    const useSebab = Boolean(data.unit) || lb.sebabList.length > 0;
    const chartType = useSebab && Boolean(data.unit) ? pres.ChartType.doughnut : pres.ChartType.bar;
    const chartSeries = Boolean(data.unit)
      ? [{ name: 'Penyebab LBKB', labels: lb.sebabList.map(x => x[0]), values: lb.sebabList.map(x => x[1]) }]
      : [
          { name: 'Sudah Selesai', labels: lb.byUlp.map(x => x.label), values: lb.byUlp.map(x => x.sudah) },
          { name: 'Belum Selesai', labels: lb.byUlp.map(x => x.label), values: lb.byUlp.map(x => x.belum) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, Boolean(data.unit) ? 'Komposisi Penyebab LBKB' : 'Rekap Kasus LBKB per ULP (Sudah vs Belum)', chartType, chartSeries, {
      barDir: 'col',
      barGrouping: 'stacked',
      colors: [this.PLN.green, this.PLN.red, this.PLN.amber, this.PLN.blue, this.PLN.violet]
    });

    const topS = lb.sebabList[0];
    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.lbkb.insight, nar.perMod.lbkb.action, [
      `Penyebab utama: ${topS ? `${topS[0]} (${fmt(topS[1])})` : '-'}`, `Berulang ≥3×: ${fmt(lb.rep3)} IDPEL`
    ], this.PLN.blue);
  },

  buildGmKpiSlide(pres, data, nar, pageNum, assets) {
    const gm = data.modules.gmkpi;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Pencapaian Ganti Meter KPI (Realisasi vs Target)', `${data.unitLabel} · ${data.periodLabel} · Data s.d. ${gm.lastDate}`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: `Target s.d. ${gm.maxMoLabel}`, val: fmt(gm.tgSd), sub: `Target 1 tahun: ${fmt(gm.tgThn)}`, color: this.PLN.blue },
      { label: 'Realisasi (Tgl. Peremajaan)', val: fmt(gm.real), sub: `Capaian setahun: ${fmt1(gm.pctThn)}%`, color: this.PLN.teal },
      { label: `% Capaian s.d. ${gm.maxMoLabel}`, val: `${fmt1(gm.pctCapai)}%`, sub: gm.pctCapai >= 95 ? 'Sesuai / melampaui target' : `Sisa target: ${fmt(Math.max(0, gm.tgSd - gm.real))}`, color: gm.pctCapai >= 95 ? this.PLN.green : gm.pctCapai >= 75 ? this.PLN.amber : this.PLN.red },
      { label: 'Rata-rata Usia Meter', val: `${fmt1(gm.avgAge)} th`, sub: `Pasca ${fmt(gm.pasca)} · Pra ${fmt(gm.pra)}`, color: this.PLN.violet }
    ]);

    const useMonthly = Boolean(data.unit) && gm.series.length > 0;
    const chartSeries = useMonthly
      ? [{ name: 'Realisasi Bulanan', labels: gm.series.map(x => x.label), values: gm.series.map(x => x.val) }]
      : [
          { name: `Target s.d. ${gm.maxMoLabel}`, labels: gm.byUlp.map(x => x.label), values: gm.byUlp.map(x => x.tgSd) },
          { name: 'Realisasi', labels: gm.byUlp.map(x => x.label), values: gm.byUlp.map(x => x.real) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, useMonthly ? 'Tren Realisasi Ganti Meter per Bulan' : `Target vs Realisasi Ganti Meter KPI per ULP (s.d. ${gm.maxMoLabel})`, pres.ChartType.bar, chartSeries, {
      barDir: 'col',
      barGrouping: 'clustered',
      colors: [this.PLN.mute, this.PLN.green]
    });

    const topS = gm.topSebab[0];
    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.gmkpi.insight, nar.perMod.gmkpi.action, [
      `Usia >15 tahun: ${fmt(gm.over15)} meter`, `Sebab utama: ${topS ? topS[0] : '-'}`
    ], this.PLN.green);
  },

  buildHarGarduSlide(pres, data, nar, pageNum, assets) {
    const hg = data.modules.hargardu;
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Cakupan HarGardu & Validasi Pelanggan Potensial', `${data.unitLabel} · ${data.periodLabel} · Master ${fmt(hg.master)} Pelanggan`, pageNum, assets);

    this.addKpiCards(pres, s, [
      { label: 'Master Pelanggan', val: fmt(hg.master), sub: `Titik GPS terpetakan: ${fmt(hg.geo)}`, color: this.PLN.blue },
      { label: 'Cakupan HarGardu', val: `${fmt1(hg.pctHg)}%`, sub: `${fmt(hg.sudahHg)} sudah · ${fmt(hg.belumHg)} belum pernah`, color: hg.pctHg >= 80 ? this.PLN.green : this.PLN.amber },
      { label: 'Cakupan Validasi', val: `${fmt1(hg.pctVal)}%`, sub: `${fmt(hg.sudahVal)} sudah · ${fmt(hg.belumVal)} belum validasi`, color: hg.pctVal >= 80 ? this.PLN.teal : this.PLN.red },
      { label: 'Temuan / Anomali', val: fmt(hg.anom), sub: `Normal: ${fmt(hg.normal)} dari ${fmt(hg.valReal)} validasi`, color: hg.anom ? this.PLN.red : this.PLN.green }
    ]);

    const useSummaryBars = Boolean(data.unit);
    const chartSeries = useSummaryBars
      ? [{ name: 'Pelanggan Master', labels: ['Sudah HarGardu', 'Belum HarGardu', 'Sudah Validasi', 'Belum Validasi'], values: [hg.sudahHg, hg.belumHg, hg.sudahVal, hg.belumVal] }]
      : [
          { name: 'Cakupan HarGardu (%)', labels: hg.byUlp.map(x => x.label), values: hg.byUlp.map(x => Number(x.pctHg.toFixed(1))) },
          { name: 'Cakupan Validasi (%)', labels: hg.byUlp.map(x => x.label), values: hg.byUlp.map(x => Number(x.pctVal.toFixed(1))) }
        ];
    this.addChartCard(pres, s, { x: 0.72, y: 2.50, w: 6.30, h: 3.94 }, useSummaryBars ? 'Status Cakupan HarGardu & Validasi' : 'Persentase Cakupan HarGardu vs Validasi per ULP (%)', pres.ChartType.bar, chartSeries, {
      barDir: 'col',
      barGrouping: 'clustered',
      colors: [this.PLN.amber, this.PLN.teal]
    });

    this.addNarrativeBox(pres, s, { x: 7.20, y: 2.50, w: 5.41, h: 3.94 }, nar.perMod.hargardu.insight, nar.perMod.hargardu.action, [
      `Realisasi HarGardu: ${fmt(hg.hgReal)}×`, `Realisasi Validasi: ${fmt(hg.valReal)}×`, `GPS: ${fmt(hg.geo)} titik`
    ], this.PLN.red);
  },

  buildMatrixSlide(pres, data, pageNum, assets) {
    const s = pres.addSlide();
    this.addTemplateChrome(pres, s, 'Matriks Rekap Kinerja Seluruh ULP & Rencana Aksi', `${data.unitLabel} · ${data.periodLabel}`, pageNum, assets);

    const m = data.modules;
    const units = data.unit ? [data.unit] : UNIT_ORDER;
    const hdr = (txt, align = 'center') => ({ text: txt, options: { bold: true, fill: { color: this.PLN.deepTeal }, color: 'FFFFFF', fontSize: 8.5, align, valign: 'middle' } });
    const headers = [hdr('ULP', 'left')];
    if (this.state.mods.kwh && m.kwh) headers.push(hdr('kWh/MCB %'), hdr('Tunggakan >7 hr'));
    if (this.state.mods.amr && m.amr) headers.push(hdr('AMR (Kendala)'));
    if (this.state.mods.kwhtua && m.kwhtua) headers.push(hdr('kWh Tua %'));
    if (this.state.mods.lbkb && m.lbkb) headers.push(hdr('LBKB (≥2×)'));
    if (this.state.mods.gmkpi && m.gmkpi) headers.push(hdr('GM KPI %'));
    if (this.state.mods.hargardu && m.hargardu) headers.push(hdr('HarGardu %'), hdr('Validasi %'));

    const rows = [headers];
    const findU = (arr, u) => arr.find(x => x.unit === u) || {};
    const cCell = (txt, bg = 'FFFFFF', clr = '0F172A', bold = false, align = 'center') => ({
      text: String(txt), options: { fontSize: 8.5, fill: { color: bg }, color: clr, bold, align, valign: 'middle' }
    });

    units.forEach((u, idx) => {
      const bg = idx % 2 ? 'F8FAFC' : 'FFFFFF';
      const r = [cCell(Data.shortUnit(u).replace(/^ULP\s+/i, ''), bg, this.PLN.navy, true, 'left')];
      if (this.state.mods.kwh && m.kwh) {
        const x = findU(m.kwh.byUlp, u);
        r.push(cCell(`${fmt1(x.pct || 0)}%`, bg, (x.pct || 0) >= 95 ? this.PLN.green : this.PLN.amber, true));
        r.push(cCell(fmt(x.over7 || 0), bg, (x.over7 || 0) > 0 ? this.PLN.red : this.PLN.green, (x.over7 || 0) > 0));
      }
      if (this.state.mods.amr && m.amr) {
        const x = findU(m.amr.byUlp, u);
        r.push(cCell(`${fmt(x.total || 0)} (${fmt(x.kend || 0)})`, bg));
      }
      if (this.state.mods.kwhtua && m.kwhtua) {
        const x = findU(m.kwhtua.byUlp, u);
        r.push(cCell(`${fmt1(x.pct || 0)}%`, bg, (x.pct || 0) >= 50 ? this.PLN.green : this.PLN.slate, true));
      }
      if (this.state.mods.lbkb && m.lbkb) {
        const x = findU(m.lbkb.byUlp, u);
        r.push(cCell(`${fmt(x.total || 0)} (${fmt(x.rep2 || 0)})`, bg, (x.rep2 || 0) > 0 ? this.PLN.amber : this.PLN.slate));
      }
      if (this.state.mods.gmkpi && m.gmkpi) {
        const x = findU(m.gmkpi.byUlp, u);
        r.push(cCell(`${fmt1(x.pct || 0)}%`, bg, (x.pct || 0) >= 95 ? this.PLN.green : (x.pct || 0) >= 75 ? this.PLN.amber : this.PLN.red, true));
      }
      if (this.state.mods.hargardu && m.hargardu) {
        const x = findU(m.hargardu.byUlp, u);
        r.push(cCell(`${fmt1(x.pctHg || 0)}%`, bg));
        r.push(cCell(`${fmt1(x.pctVal || 0)}%`, bg, (x.pctVal || 0) >= 80 ? this.PLN.green : this.PLN.amber, true));
      }
      rows.push(r);
    });

    // Baris Total UP3
    const totRow = [cCell(data.unit ? Data.shortUnit(data.unit) : 'UP3 PEKANBARU', 'E0F2FE', this.PLN.deepTeal, true, 'left')];
    if (this.state.mods.kwh && m.kwh) totRow.push(cCell(`${fmt1(m.kwh.pctDone)}%`, 'E0F2FE', this.PLN.deepTeal, true), cCell(fmt(m.kwh.over7), 'E0F2FE', this.PLN.red, true));
    if (this.state.mods.amr && m.amr) totRow.push(cCell(`${fmt(m.amr.total)} (${fmt(m.amr.kend)})`, 'E0F2FE', this.PLN.deepTeal, true));
    if (this.state.mods.kwhtua && m.kwhtua) totRow.push(cCell(`${fmt1(m.kwhtua.pctOds)}%`, 'E0F2FE', this.PLN.deepTeal, true));
    if (this.state.mods.lbkb && m.lbkb) totRow.push(cCell(`${fmt(m.lbkb.total)} (${fmt(m.lbkb.rep2)})`, 'E0F2FE', this.PLN.deepTeal, true));
    if (this.state.mods.gmkpi && m.gmkpi) totRow.push(cCell(`${fmt1(m.gmkpi.pctCapai)}%`, 'E0F2FE', this.PLN.deepTeal, true));
    if (this.state.mods.hargardu && m.hargardu) totRow.push(cCell(`${fmt1(m.hargardu.pctHg)}%`, 'E0F2FE', this.PLN.deepTeal, true), cCell(`${fmt1(m.hargardu.pctVal)}%`, 'E0F2FE', this.PLN.deepTeal, true));
    rows.push(totRow);

    s.addTable(rows, {
      x: 0.72, y: 1.24, w: 11.89,
      rowH: 0.34,
      border: { pt: 0.5, color: this.PLN.border },
      fontFace: 'Calibri'
    });

    // 3 Pilar Rencana Aksi di bawah tabel
    const pillars = [
      {
        t: '1. PERCEPATAN TUNGGAKAN & MATERIAL',
        b: m.kwh ? `Tuntaskan ${fmt(m.kwh.over7)} gangguan >7 hari, penuhi ${fmt(m.kwh.needSum)} unit kWh meter (1 Fasa/3 Fasa), dan normalisasi ${fmt(m.kwh.sambung)} sambung langsung.` : 'Fokus penyelesaian tunggakan gangguan SLA >7 hari dan kecukupan material meter.',
        c: this.PLN.red
      },
      {
        t: '2. AKSELERASI KPI & kWh TUA',
        b: `Dorong realisasi Ganti Meter KPI${m.gmkpi ? ` (saat ini ${fmt1(m.gmkpi.pctCapai)}%)` : ''} serta prioritaskan peremajaan kWh Tua usia >30 tahun & penertiban kWh Valid.`,
        c: this.PLN.blue
      },
      {
        t: '3. PENGAMANAN PENDAPATAN & BACA METER',
        b: `Selesaikan ${m.lbkb ? fmt(m.lbkb.rep2) : 0} IDPEL LBKB berulang ≥2×, tuntaskan ${m.hargardu ? fmt(m.hargardu.belumVal) : 0} pelanggan potensial belum validasi & ${m.amr ? fmt(m.amr.kend) : 0} kendala AMR.`,
        c: this.PLN.teal
      }
    ];
    const py = 5.04, pw = (11.89 - 0.36) / 3;
    pillars.forEach((p, idx) => {
      const px = 0.72 + idx * (pw + 0.18);
      s.addShape(pres.ShapeType.roundRect, { x: px, y: py, w: pw, h: 1.38, rectRadius: 0.06, fill: { color: this.PLN.bgSoft }, line: { color: this.PLN.border, width: 1 } });
      s.addShape(pres.ShapeType.rect, { x: px, y: py, w: pw, h: 0.055, fill: { color: p.c }, line: { color: p.c, width: 0 } });
      s.addText(p.t, { x: px + 0.14, y: py + 0.12, w: pw - 0.28, h: 0.24, fontFace: 'Calibri', fontSize: 9, bold: true, color: p.c, margin: 0 });
      s.addText(p.b, { x: px + 0.14, y: py + 0.40, w: pw - 0.28, h: 0.88, fontFace: 'Calibri', fontSize: 9.2, color: this.PLN.navy, margin: 0, valign: 'top', lineSpacingMultiple: 1.15 });
    });
  },

  buildClosingSlide(pres, assets) {
    const s = pres.addSlide();
    s.addImage({ data: assets.closingBg, x: 0, y: 0, w: 13.3333, h: 7.5 });
    s.addImage({ data: assets.danantara, x: 0.45, y: 0.28, w: 2.00, h: 0.53 });
    s.addImage({ data: assets.plnLogoWhite, x: 11.40, y: 0.26, w: 1.50, h: 0.56 });

    s.addText('Terima Kasih', {
      x: 0.68, y: 2.05, w: 8.5, h: 1.10,
      fontFace: 'Tahoma', fontSize: 48, bold: true, color: 'FFFFFF', margin: 0
    });
    s.addImage({ data: assets.tagline, x: 0.68, y: 3.12, w: 5.20, h: 0.30 });
    s.addText('PT PLN (Persero) UP3 Pekanbaru · Monitoring Terpadu', {
      x: 0.68, y: 3.60, w: 6.5, h: 0.35,
      fontFace: 'Calibri', fontSize: 13, bold: true, color: 'E0F2FE', margin: 0
    });

    s.addImage({ data: assets.plnMobile, x: 0.22, y: 6.72, w: 0.58, h: 0.58 });
    s.addImage({ data: assets.urlWhite, x: 12.08, y: 7.12, w: 1.03, h: 0.17 });
  },

  /* ---------- Ekspor File .pptx Langsung ---------- */
  async downloadPpt() {
    const btn = $('#ppt-do-save'), st = $('#ppt-load-status');
    const orig = btn.textContent;
    btn.disabled = true;
    try {
      await this.ensureAllLoaded();
      this.renderPreview();
      btn.textContent = '⏳ Menyusun PPT…';
      st.textContent = 'Menyiapkan library & template PLN…';
      st.className = 'chip loading';

      await Promise.all([this.loadLib(), this.loadAssets()]);

      const data = this.computeData();
      const nar = this.buildNarratives(data);
      const pres = new window.PptxGenJS();
      pres.layout = 'LAYOUT_WIDE';
      pres.author = 'PLN UP3 Pekanbaru';
      pres.company = 'PT PLN (Persero)';
      pres.title = `${this.state.title || 'Laporan Progres Monitoring'} — ${data.unitLabel}`;

      let pg = 1;
      this.buildCoverSlide(pres, data, this.assets);
      pg++;
      this.buildExecSummarySlide(pres, data, nar, pg, this.assets);

      const builders = [
        ['kwh', () => this.buildKwhSlide(pres, data, nar, ++pg, this.assets)],
        ['amr', () => this.buildAmrSlide(pres, data, nar, ++pg, this.assets)],
        ['kwhtua', () => this.buildKwhTuaSlide(pres, data, nar, ++pg, this.assets)],
        ['lbkb', () => this.buildLbkbSlide(pres, data, nar, ++pg, this.assets)],
        ['gmkpi', () => this.buildGmKpiSlide(pres, data, nar, ++pg, this.assets)],
        ['hargardu', () => this.buildHarGarduSlide(pres, data, nar, ++pg, this.assets)]
      ];
      let hasMod = false;
      for (const [k, fn] of builders) {
        if (this.state.mods[k] && data.modules[k]) {
          hasMod = true;
          fn();
        }
      }
      if (hasMod) this.buildMatrixSlide(pres, data, ++pg, this.assets);
      this.buildClosingSlide(pres, this.assets);

      const unitSlug = (this.state.unit ? Data.shortUnit(this.state.unit) : 'UP3-Pekanbaru').replace(/[^a-z0-9]+/gi, '-');
      const yrSlug = this.state.year ? `-${this.state.year}` : '';
      const dtSlug = new Date().toISOString().slice(0, 10);
      const fileName = `Laporan-Progres-Monitoring-${unitSlug}${yrSlug}-${dtSlug}.pptx`;

      await pres.writeFile({ fileName });
      st.textContent = `✓ PPT tersimpan (${pg + 1} slide)`;
      st.className = 'chip ok';
    } catch (e) {
      console.error('PPT export error', e);
      st.textContent = 'Gagal membuat PPT';
      st.className = 'chip err';
      alert('Gagal membuat file PowerPoint: ' + (e.message || e));
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }
};
