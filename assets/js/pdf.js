/* =====================================================================
   RINGKASAN KINERJA PDF: rangkum seluruh 6 monitoring dalam 1 halaman A4
   Mirip executive report PLN: header navy, strip ringkasan, 6 kartu
   (4 indikator + mini grafik tren bulanan HTML/CSS) + langsung simpan PDF.
   ===================================================================== */
const PdfReport = {
  state: { unit: '', year: '' },
  libPromise: null,

  init() {
    const dlg = $('#pdf-modal');
    if (!dlg) return;
    $('#btn-print').onclick = () => this.open();
    dlg.addEventListener('click', e => {
      if (e.target.id === 'pdf-modal' || e.target.closest('[data-close]')) dlg.close();
    });
    $('#pdf-unit').onchange = e => { this.state.unit = e.target.value; this.render(); };
    $('#pdf-year').onchange = e => { this.state.year = e.target.value; this.render(); };
    $('#pdf-do-save').onclick = () => this.downloadPdf();
    $('#pdf-do-print').onclick = () => window.print();
  },

  async open() {
    const dlg = $('#pdf-modal');
    this.syncControls();
    dlg.showModal();
    this.render();
    await this.ensureAllLoaded();
    this.syncControls();
    this.render();
  },

  syncControls() {
    const uSel = $('#pdf-unit'), ySel = $('#pdf-year');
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
  },

  async ensureAllLoaded() {
    const st = $('#pdf-load-status');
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

  loadPdfLibs() {
    if (window.html2canvas && window.jspdf?.jsPDF) return Promise.resolve(true);
    if (this.libPromise) return this.libPromise;
    const loadScript = src => new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error('Gagal memuat ' + src));
      document.head.appendChild(s);
    });
    this.libPromise = Promise.all([
      window.html2canvas ? Promise.resolve() : loadScript('assets/vendor/html2canvas.min.js'),
      window.jspdf?.jsPDF ? Promise.resolve() : loadScript('assets/vendor/jspdf.umd.min.js')
    ]).then(() => true).catch(err => { this.libPromise = null; throw err; });
    return this.libPromise;
  },

  async downloadPdf() {
    const btn = $('#pdf-do-save'), st = $('#pdf-load-status');
    const orig = btn.textContent;
    btn.disabled = true;
    try {
      await this.ensureAllLoaded();
      this.render();
      btn.textContent = '⏳ Membuat PDF…';
      st.textContent = 'Menyiapkan file PDF…';
      st.className = 'chip loading';
      await this.loadPdfLibs();

      // Render klon sheet pada lebar tetap A4 (940px) agar hasil dari HP & laptop selalu rapi 1 lembar 3 kolom
      const src = $('#pdf-sheet');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-99999px;top:0;width:940px;background:#ffffff;z-index:-1;';
      const clone = src.cloneNode(true);
      clone.classList.add('pdf-capture');
      host.appendChild(clone);
      document.body.appendChild(host);

      let canvas;
      try {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        canvas = await window.html2canvas(clone, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          width: 940,
          windowWidth: 940
        });
      } finally {
        host.remove();
      }

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
      const pageW = 210, pageH = 297, margin = 6;
      const maxW = pageW - margin * 2, maxH = pageH - margin * 2;
      let drawW = maxW;
      let drawH = (canvas.height * drawW) / canvas.width;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = (canvas.width * drawH) / canvas.height;
      }
      const x = (pageW - drawW) / 2;
      const y = margin;
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(imgData, 'PNG', x, y, drawW, drawH, undefined, 'FAST');

      const unitSlug = (this.state.unit ? Data.shortUnit(this.state.unit) : 'UP3-Pekanbaru').replace(/[^a-z0-9]+/gi, '-');
      const yrSlug = this.state.year ? `-${this.state.year}` : '';
      const dtSlug = new Date().toISOString().slice(0, 10);
      pdf.save(`Ringkasan-Kinerja-${unitSlug}${yrSlug}-${dtSlug}.pdf`);

      st.textContent = '✓ File PDF tersimpan';
      st.className = 'chip ok';
    } catch (e) {
      console.error('PDF export error', e);
      st.textContent = 'Gagal membuat PDF';
      st.className = 'chip err';
      alert('Gagal membuat file PDF: ' + (e.message || e));
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  },

  miniBarsHtml(series, color) {
    const slice = series.slice(-6);
    if (!slice.length) return '<div class="pdf-empty-bars">Belum ada tren bulanan</div>';
    const max = Math.max(1, ...slice.map(s => s.val));
    return `<div class="pdf-bars">${slice.map((s, i) => {
      const h = s.val ? Math.max(4, Math.round((s.val / max) * 32)) : 3;
      const op = i === slice.length - 1 ? 1 : 0.78;
      return `<div class="pdf-bcol"><div class="pdf-b" style="height:${h}px;background:${color};opacity:${op}"></div><span>${esc(s.label)}</span></div>`;
    }).join('')}</div>`;
  },

  monthlySeries(rows, yrFilter, dateGetter = r => r.year * 12 + r.month, hasDate = r => r.year && r.month != null) {
    const list = rows.filter(r => hasDate(r) && (!yrFilter || r.year == yrFilter));
    const map = new Map();
    for (const r of list) {
      const k = dateGetter(r);
      map.set(k, (map.get(k) || 0) + 1);
    }
    const keys = [...map.keys()].sort((a, b) => a - b);
    return keys.map(k => ({ key: k, label: MON3[k % 12], val: map.get(k) || 0 }));
  },

  /** Urutkan indikator merah & jingga di awal (maks 4) seperti layout contoh */
  orderStats(stats) {
    const rank = { bad: 0, warn: 1, ok: 2, neutral: 3 };
    return [...stats].sort((a, b) => (rank[a.tone] ?? 3) - (rank[b.tone] ?? 3)).slice(0, 4);
  },

  buildCards() {
    const u = this.state.unit, y = this.state.year;
    const uMatch = r => !u || r.unit === u;
    const yMatch = r => !y || r.year == y;
    const cards = [];

    // 1) kWh & MCB Gangguan
    if (Kwh.loaded) {
      const rows = Kwh.rows.filter(r => uMatch(r) && yMatch(r));
      const pend = rows.filter(r => !r.done), done = rows.length - pend.length;
      const over7 = pend.filter(r => r.umur != null && r.umur > 7).length;
      const oldest = pend.reduce((m, r) => (r.umur != null ? Math.max(m, r.umur) : m), 0);
      const dummyStok = u ? (Kwh.mon.units.find(x => x.unit === u)?.jumlah || 0) : (Kwh.mon.units.reduce((a, x) => a + x.jumlah, 0) || Kwh.mon.total?.jumlah || 0);
      const dummyPasang = Kwh.rows.filter(r => uMatch(r) && !r.done && r.tindak === 'PASANG DUMMY').length;
      const dummySisa = dummyStok - dummyPasang;
      const kwhPend = pend.filter(r => /KWH/.test(r.kelompok));
      let n1 = 0, n38 = 0, n31 = 0;
      for (const r of kwhPend) {
        const nt = Kwh.needType(r);
        if (nt === '1p') n1++; else if (nt === '3_80') n38++; else if (nt === '3_10') n31++;
      }
      const needSum = n1 + n38 + n31;
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      const ser = this.monthlySeries(rows, y, r => r.year * 12 + r.month, r => r.date && r.year && r.month != null);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'kWh & MCB Gangguan',
        sub: `Data s.d. ${lastDt.getTime() ? fmtDate(lastDt) : '-'} · UP3PKU & KOTIM`,
        accent: '#0d9488',
        stats: this.orderStats([
          { label: 'Belum diganti', val: fmt(pend.length), sub: pend.length ? `${fmt(over7)} lewat 7 hr · max ${fmt(oldest)} hr` : 'Tidak ada tunggakan', tone: over7 ? 'bad' : pend.length ? 'warn' : 'ok' },
          { label: 'Dummy terpasang', val: `${fmt(dummyPasang)} unit`, sub: `Sisa ${fmt(dummySisa)} dari ${fmt(dummyStok)} stok`, tone: dummySisa < 0 ? 'bad' : dummyPasang ? 'warn' : 'ok' },
          { label: 'Total laporan', val: fmt(rows.length), sub: `${fmt(done)} sudah diganti (${fmt1(pct(done, rows.length))}%)`, tone: 'ok' },
          { label: 'Kebutuhan kWh', val: `${fmt(needSum)} unit`, sub: `1P ${fmt(n1)} · 3P 5/80 ${fmt(n38)} · 5/10 ${fmt(n31)}`, tone: 'neutral' }
        ]),
        trendTitle: 'Gangguan per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `kWh blm: ${fmt(kwhPend.length)} · MCB/MCCB blm: ${fmt(pend.filter(r => /MCB/.test(r.kelompok)).length)} · Sambung langsung: ${fmt(rows.filter(r => r.tindak === 'SAMBUNG LANGSUNG').length)}`
      });
    }

    // 2) AMRisasi
    if (Amr.loaded) {
      const rows = Amr.rows.filter(r => uMatch(r) && yMatch(r));
      const kend = Amr.kendala.filter(uMatch);
      const am = rows.filter(r => r.kerja === 'AMRISASI').length, pm = rows.length - am;
      const topKend = topN(countBy(kend, r => r.kendala), 1)[0];
      const topMerk = topN(countBy(rows.filter(r => r.merk), r => r.merk), 1)[0];
      const topPerb = topN(countBy(rows.filter(r => r.perbaikan), r => r.perbaikan), 1)[0];
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      const ser = this.monthlySeries(rows, y);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'Monitoring AMRisasi',
        sub: `Data s.d. ${lastDt.getTime() ? fmtDate(lastDt) : '-'} · REKAP & Kendala`,
        accent: '#0284c7',
        stats: this.orderStats([
          { label: 'Kendala meter', val: fmt(kend.length), sub: topKend ? `Terbanyak: ${topKend[0]}` : 'Tidak ada kendala', tone: kend.length > 20 ? 'bad' : kend.length ? 'warn' : 'ok' },
          { label: 'Total pekerjaan', val: fmt(rows.length), sub: `${fmt(am)} AMRisasi · ${fmt(pm)} pemeliharaan`, tone: 'ok' },
          { label: 'AMRisasi baru', val: fmt(am), sub: `${fmt1(pct(am, rows.length))}% dari total pekerjaan`, tone: 'neutral' },
          { label: 'Merk terbanyak', val: topMerk ? topMerk[0] : '-', sub: topMerk ? `${fmt(topMerk[1])} meter terpasang` : '-', tone: 'neutral' }
        ]),
        trendTitle: 'Realisasi per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `Pemeliharaan terbanyak: ${topPerb ? `${topPerb[0]} (${fmt(topPerb[1])})` : '-'} · Kunjungan ulang kendala: ${fmt(kend.length)}`
      });
    }

    // 3) kWh Tua
    if (KwhTua.loaded) {
      const ods = KwhTua.ods.filter(uMatch);
      const val = KwhTua.valid.filter(uMatch);
      const odsDone = ods.filter(r => r.done && (!y || !r.year || r.year == y)).length;
      const odsSisa = ods.length - ods.filter(r => r.done).length;
      const valDone = val.filter(r => r.done).length;
      const valSisa = val.length - valDone;
      const pOds = pct(ods.filter(r => r.done).length, ods.length);
      const ser = this.monthlySeries(ods.filter(r => r.done && (!y || !r.year || r.year == y)), '', r => (r.year || new Date().getFullYear()) * 12 + r.month, r => r.month != null);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'Monitoring kWh Tua',
        sub: `Target ODS ${fmt(ods.length)} · kWh Valid ${fmt(val.length)}`,
        accent: '#7c3aed',
        stats: this.orderStats([
          { label: 'Realisasi ODS', val: `${fmt1(pOds)}%`, sub: `${fmt(odsDone)} realisasi · target ${fmt(ods.length)}`, tone: pOds >= 80 ? 'ok' : pOds >= 50 ? 'warn' : 'bad' },
          { label: 'Sisa target ODS', val: fmt(odsSisa), sub: `Usia >30 th: ${fmt(ods.filter(r => !r.done && /30/.test(r.range)).length)} sisa`, tone: odsSisa ? 'warn' : 'ok' },
          { label: 'Sisa kWh Valid', val: fmt(valSisa), sub: 'Tahun meter tidak valid', tone: valSisa ? 'warn' : 'ok' },
          { label: 'kWh Valid selesai', val: fmt(valDone), sub: `${fmt1(pct(valDone, val.length))}% dari ${fmt(val.length)} meter`, tone: 'ok' }
        ]),
        trendTitle: 'Realisasi ODS per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `Range 26–30 th & >30 th belum ganti: ${fmt(ods.filter(r => !r.done && /(26|30)/.test(r.range)).length)} meter · kWh Valid total: ${fmt(val.length)}`
      });
    }

    // 4) LBKB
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
      const topSebab = topN(countBy(rows, r => r.sebab), 1)[0];
      const lastBlth = rows.reduce((m, r) => (r.blth > m ? r.blth : m), '');
      const ser = this.monthlySeries(rows, y);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'Monitoring LBKB',
        sub: `BLTH s.d. ${lastBlth ? `${MON3[+lastBlth.slice(4, 6) - 1]} ${lastBlth.slice(0, 4)}` : '-'} · Kelainan Baca`,
        accent: '#2563eb',
        stats: this.orderStats([
          { label: 'IDPEL Berulang ≥2×', val: fmt(rep2), sub: `${fmt(rep3)} pelanggan berulang ≥3×`, tone: rep2 ? 'bad' : 'ok' },
          { label: 'Belum ganti/verif', val: fmt(belum), sub: `${fmt(sudah)} sudah (${fmt1(pct(sudah, rows.length))}%)`, tone: belum ? 'warn' : 'ok' },
          { label: 'Total kasus LBKB', val: fmt(rows.length), sub: `${fmt(byId.size)} pelanggan unik`, tone: 'neutral' },
          { label: 'Penyebab utama', val: topSebab ? topSebab[0] : '-', sub: topSebab ? `${fmt(topSebab[1])} kasus (${fmt1(pct(topSebab[1], rows.length))}%)` : '-', tone: 'neutral' }
        ]),
        trendTitle: 'Kasus LBKB per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `Prioritas berulang ≥2 bulan: ${fmt(rep2)} IDPEL · Macet: ${fmt(rows.filter(r => /MACET/i.test(r.sebab)).length)}`
      });
    }

    // 5) Ganti Meter KPI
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
      const pCapai = pct(rows.length, tg.sdBln);
      const pasca = rows.filter(r => r.layanan === 'Pascabayar').length;
      const pra = rows.filter(r => r.layanan === 'Prabayar').length;
      const aged = rows.filter(r => r.usia != null);
      const avgAge = aged.length ? aged.reduce((a, r) => a + r.usia, 0) / aged.length : 0;
      const topSebab = topN(countBy(rows, r => r.sebab), 1)[0];
      const lastDt = rows.reduce((m, r) => (r.date && r.date > m ? r.date : m), new Date(0));
      const ser = this.monthlySeries(rows, y);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'Ganti Meter KPI',
        sub: `Data s.d. ${lastDt.getTime() ? fmtDate(lastDt) : '-'} · tglremaja`,
        accent: '#059669',
        stats: this.orderStats([
          { label: 'Capaian target', val: `${fmt1(pCapai)}%`, sub: `${fmt(rows.length)} / ${fmt(tg.sdBln)} target s.d. ${MON3[maxMo]}`, tone: pCapai >= 95 ? 'ok' : pCapai >= 75 ? 'warn' : 'bad' },
          { label: 'Target 1 tahun', val: fmt(tg.thn), sub: `Realisasi ${fmt1(pct(rows.length, tg.thn))}% setahun`, tone: 'neutral' },
          { label: 'Pasca / Prabayar', val: `${fmt(pasca)} / ${fmt(pra)}`, sub: `Pasca ${fmt1(pct(pasca, rows.length))}% · Pra ${fmt1(pct(pra, rows.length))}%`, tone: 'neutral' },
          { label: 'Rata-rata usia', val: aged.length ? `${fmt1(avgAge)} th` : '-', sub: `Usia >15 th: ${fmt(aged.filter(r => r.usia > 15).length)} meter`, tone: 'neutral' }
        ]),
        trendTitle: 'Realisasi per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `Sebab terbanyak: ${topSebab ? `${topSebab[0]} (${fmt(topSebab[1])})` : '-'} · Sisa target: ${fmt(Math.max(0, tg.sdBln - rows.length))}`
      });
    }

    // 6) HarGardu & Validasi Potensial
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
      const geo = HarGardu.allGeoCustomers.filter(uMatch).length;
      const pHg = pct(sudahHg, mRows.length), pVal = pct(sudahVal, mRows.length);
      const ser = this.monthlySeries([...hgRows, ...valRows], y);
      const lastMo = ser[ser.length - 1];
      cards.push({
        title: 'HarGardu & Validasi',
        sub: `Master ${fmt(mRows.length)} plg · GPS ${fmt(geo)} titik`,
        accent: '#dc2626',
        stats: this.orderStats([
          { label: 'Belum Validasi', val: fmt(belumVal), sub: `${fmt(sudahVal)} sudah (${fmt1(pVal)}% Master)`, tone: belumVal ? 'bad' : 'ok' },
          { label: 'Belum HarGardu', val: fmt(belumHg), sub: `${fmt(sudahHg)} sudah (${fmt1(pHg)}% Master)`, tone: belumHg ? 'warn' : 'ok' },
          { label: 'Realisasi Validasi', val: fmt(valRows.length), sub: `Anomali: ${fmt(anom)} · Normal: ${fmt(valRows.filter(r => r.statusKet === 'Normal').length)}`, tone: anom ? 'warn' : 'ok' },
          { label: 'Realisasi HarGardu', val: fmt(hgRows.length), sub: `Unik ${fmt(hgIds.size)} plg (${y || 'semua th'})`, tone: 'neutral' }
        ]),
        trendTitle: 'Kegiatan per bulan',
        trendHighlight: lastMo ? `${lastMo.label} ${fmt(lastMo.val)}` : '-',
        series: ser,
        foot: `Master belum HarGardu: ${fmt(belumHg)} · Belum validasi: ${fmt(belumVal)} · GPS terpetakan: ${fmt(geo)}`
      });
    }

    return cards;
  },

  render() {
    const sheet = $('#pdf-sheet');
    if (!sheet) return;
    const cards = this.buildCards();
    const totalInd = cards.reduce((a, c) => a + c.stats.length, 0);
    const attnInd = cards.reduce((a, c) => a + c.stats.filter(s => s.tone === 'bad' || s.tone === 'warn').length, 0);

    const unitTitle = this.state.unit ? `PLN ${this.state.unit}` : 'PLN UP3 Pekanbaru';
    const scopeTxt = this.state.year ? `Tahun ${this.state.year}` : 'Seluruh Periode';
    const now = new Date();
    const jam = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    const stampTxt = `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()} pukul ${jam} WIB`;

    sheet.innerHTML = `
      <div class="pdf-banner">
        <div class="pdf-banner-l">
          <div class="pdf-bar"></div>
          <div>
            <div class="pdf-org">${esc(unitTitle)} · ${esc(scopeTxt)}</div>
            <h2>Ringkasan Kinerja</h2>
          </div>
        </div>
        <div class="pdf-banner-r">
          <div class="pdf-cap">DATA RINGKASAN</div>
          <div class="pdf-ts">${esc(stampTxt)}</div>
        </div>
      </div>

      <div class="pdf-strip">
        <div><b>${cards.length} / 6</b><span>Monitoring dengan data</span></div>
        <div><b>${totalInd}</b><span>Total indikator</span></div>
        <div><b class="${attnInd ? 'warn-c' : ''}">${attnInd}</b><span>Indikator perlu perhatian</span></div>
      </div>

      <div class="pdf-grid">
        ${cards.map(c => `
          <section class="pdf-card">
            <div class="pdf-card-h">
              <div class="pdf-c-bar" style="background:${c.accent}"></div>
              <div>
                <h4 style="color:${c.accent}">${esc(c.title)}</h4>
                <small>${esc(c.sub)}</small>
              </div>
            </div>
            <div class="pdf-stats">
              ${c.stats.map(st => `
                <div class="pdf-stat">
                  <div class="pdf-slbl">${esc(st.label)}</div>
                  <div class="pdf-sval ${st.tone}">${esc(st.val)}</div>
                  <div class="pdf-ssub">${esc(st.sub)}</div>
                </div>`).join('')}
            </div>
            <div class="pdf-trend">
              <div class="pdf-trend-l">
                <div class="pdf-tlbl">${esc(c.trendTitle)}</div>
                <div class="pdf-tval">${esc(c.trendHighlight)}</div>
              </div>
              ${this.miniBarsHtml(c.series, c.accent)}
            </div>
            <div class="pdf-cfoot">${esc(c.foot)}</div>
          </section>`).join('')}
      </div>

      <div class="pdf-foot">
        <span>Maksimal 4 indikator per monitoring. Indikator merah dan jingga ditampilkan lebih dulu.</span>
        <span>1 / 1</span>
      </div>`;
  }
};
