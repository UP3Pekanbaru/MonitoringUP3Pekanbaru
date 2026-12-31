/* =====================================================================
   LAPORAN WHATSAPP: format ringkasan dari filter aktif untuk dikirim ke WA
   ===================================================================== */
const WaReport = {
  init() {
    const dlg = $('#wa-modal');
    if (!dlg) return;
    $('#btn-wa').onclick = async () => {
      dlg.showModal();
      $('#wa-text').value = 'Memuat data laporan…';
      const v = $('#wa-mode').value;
      await this.ensureLoaded(v);
      this.generate();
    };
    dlg.addEventListener('click', e => {
      if (e.target.id === 'wa-modal' || e.target.closest('[data-close]')) dlg.close();
    });
    $('#wa-mode').onchange = async () => {
      const v = $('#wa-mode').value;
      await this.ensureLoaded(v);
      this.generate();
    };
    $('#wa-detail-ulp').onchange = () => this.generate();
    $('#wa-detail-top').onchange = () => this.generate();
    $('#wa-copy').onclick = () => this.copy();
    $('#wa-open').onclick = () => {
      const txt = $('#wa-text').value;
      window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
    };
  },

  async ensureLoaded(v) {
    const tasks = [];
    if ((v === 'all' || v === 'kwh') && !Kwh.loaded) tasks.push(App.loadTab('kwh', true));
    if ((v === 'all' || v === 'amr') && !Amr.loaded) tasks.push(App.loadTab('amr', true));
    if (v === 'lbkb' && !Lbkb.loaded) tasks.push(App.loadTab('lbkb', true));
    if (v === 'kwhtua' && !KwhTua.loaded) tasks.push(App.loadTab('kwhtua', true));
    if (v === 'gmkpi' && !GmKpi.loaded) tasks.push(App.loadTab('gmkpi', true));
    if (v === 'hargardu' && !HarGardu.loaded) tasks.push(App.loadTab('hargardu', true));
    if (tasks.length) await Promise.all(tasks);
  },

  kwhBlock(withUlp, withTop) {
    if (!Kwh.loaded) return '⚡ *1. kWh & MCB GANGGUAN*\n• Data belum termuat.';
    const rows = Kwh.filtered(), pend = rows.filter(r => !r.done), done = rows.length - pend.length;
    const cnt = k => rows.filter(r => r.tindak === k).length;
    const mcb = rows.filter(r => /MCB/.test(r.kelompok)).length;
    const oldest = pend.reduce((m, r) => (r.umur != null ? Math.max(m, r.umur) : m), 0);
    const over7 = pend.filter(r => r.umur != null && r.umur > 7).length;
    const ak = Kwh.agingStats(pend.filter(r => /KWH/.test(r.kelompok)));
    const am = Kwh.agingStats(pend.filter(r => /MCB/.test(r.kelompok)));
    const dummy = Kwh.state.unit ? Kwh.mon.units.find(u => u.unit === Kwh.state.unit) : Kwh.mon.total;
    const scope = [Kwh.state.unit ? Data.shortUnit(Kwh.state.unit) : '', Kwh.periodLabel()].filter(Boolean).join(' · ');

    const maxDateOf = (list, unit) => {
      let mx = 0;
      for (const r of list) {
        if (r.unit === unit && r.date) {
          const t = +r.date;
          if (t > mx) mx = t;
        }
      }
      return mx ? new Date(mx) : null;
    };

    const lines = [
      `⚡ *kWh & MCB GANGGUAN* (${scope})`,
      `• Total laporan: *${fmt(rows.length)}*`,
      `• Sudah diganti: *${fmt(done)}* (${fmt1(pct(done, rows.length))}%)`,
      `• Belum diganti: *${fmt(pend.length)}*` + (pend.length ? ` (terlama *${fmt(oldest)} hari*, ${fmt(over7)} lewat 7 hari)` : ''),
      `• Umur kWh: ${ak.count ? `*${fmt(ak.count)}* belum (terlama *${fmt(ak.max)} hr*, rata-rata ${fmt1(ak.avg)} hr)` : '0 (aman)'}`,
      `• Umur MCB/MCCB: ${am.count ? `*${fmt(am.count)}* belum (terlama *${fmt(am.max)} hr*, rata-rata ${fmt1(am.avg)} hr)` : '0 (aman)'}`,
      `• Tindak lanjut: Dummy *${fmt(cnt('PASANG DUMMY'))}* | Sambung Langsung *${fmt(cnt('SAMBUNG LANGSUNG'))}* | MCB/MCCB *${fmt(mcb)}*`,
      `• Saldo meter dummy: *${fmt(dummy ? dummy.saldo : 0)} / ${fmt(dummy ? dummy.jumlah : 0)} unit*`
    ];

    if (Kwh.state.unit) {
      const sDt = maxDateOf(rows, Kwh.state.unit);
      const aDt = maxDateOf(Kwh.rows, Kwh.state.unit);
      lines.push(`• Input data terakhir: *${sDt ? fmtDate(sDt) : (aDt ? `${fmtDate(aDt)} (di luar filter)` : 'Belum ada data')}*`);
    }

    if (withUlp && !Kwh.state.unit) {
      const units = sortUnits(uniq(rows, r => r.unit));
      if (units.length > 1) {
        lines.push('_Per ULP:_');
        units.forEach(u => {
          const ur = rows.filter(r => r.unit === u), upend = ur.filter(r => !r.done).length;
          lines.push(`  - ${Data.shortUnit(u)}: ${fmt(ur.length)} (selesai ${fmt(ur.length - upend)}, belum ${fmt(upend)})`);
        });
      }
      const allUnits = [...UNIT_ORDER, ...sortUnits(uniq(Kwh.rows, r => r.unit)).filter(u => !UNIT_ORDER.includes(u))];
      lines.push('_Input data terakhir per ULP (tgl):_');
      allUnits.forEach(u => {
        const sDt = maxDateOf(rows, u);
        const aDt = maxDateOf(Kwh.rows, u);
        if (sDt) lines.push(`  - ${Data.shortUnit(u)}: *${fmtDate(sDt)}*`);
        else if (aDt) lines.push(`  - ${Data.shortUnit(u)}: _belum ada pada filter_ (terakhir *${fmtDate(aDt)}*)`);
        else lines.push(`  - ${Data.shortUnit(u)}: _belum ada data_`);
      });
    }

    if (withTop && pend.some(r => r.umur != null)) {
      const top5 = pend.filter(r => r.umur != null).sort((a, b) => b.umur - a.umur).slice(0, 5);
      lines.push('_Prioritas belum diganti terlama:_');
      top5.forEach((r, i) => {
        lines.push(`  ${i + 1}. ${r.idpel} - ${r.nama || '-'} (${Data.shortUnit(r.unit)}, ${fmt(r.umur)} hari)`);
      });
    }
    return lines.join('\n');
  },

  amrBlock(withUlp, withTop) {
    if (!Amr.loaded) return '📡 *MONITORING AMRISASI*\n• Data belum termuat.';
    const rows = Amr.filtered(), kend = Amr.filteredKendala();
    const am = rows.filter(r => r.kerja === 'AMRISASI').length, pm = rows.length - am;
    const pr = topN(countBy(rows.filter(r => r.perbaikan), r => r.perbaikan), 1)[0];
    const tk = topN(countBy(kend, r => r.kendala), 1)[0];
    const scope = [Amr.state.unit ? Data.shortUnit(Amr.state.unit) : '', Amr.periodLabel()].filter(Boolean).join(' · ');

    const lines = [
      `📡 *MONITORING AMRISASI* (${scope})`,
      `• Total pekerjaan: *${fmt(rows.length)}*`,
      `• AMRisasi (pasang baru): *${fmt(am)}* (${fmt1(pct(am, rows.length))}%)`,
      `• Pemeliharaan: *${fmt(pm)}* (${fmt1(pct(pm, rows.length))}%)` + (pr ? ` — terbanyak: ${pr[0]} (${fmt(pr[1])})` : ''),
      `• Meter masih bermasalah: *${fmt(kend.length)}*` + (tk ? ` (terbanyak: ${tk[0]})` : '')
    ];

    if (withUlp && !Amr.state.unit && rows.length) {
      const units = sortUnits(uniq(rows, r => r.unit));
      lines.push('_Realisasi per ULP:_');
      units.forEach(u => {
        const ur = rows.filter(r => r.unit === u), uam = ur.filter(r => r.kerja === 'AMRISASI').length;
        lines.push(`  - ${Data.shortUnit(u)}: *${fmt(ur.length)}* (AMR ${fmt(uam)} | Har ${fmt(ur.length - uam)})`);
      });
    }

    if (withTop && kend.length) {
      const topK = topN(countBy(kend, r => r.kendala), 4);
      lines.push('_Ringkasan kendala meter:_ ' + topK.map(x => `${x[0]} (${fmt(x[1])})`).join(', '));
    }
    return lines.join('\n');
  },

  kwhTuaBlock(withUlp) {
    if (!KwhTua.loaded) return '🕰️ *MONITORING KWH TUA*\n• Buka tab kWh Tua untuk memuat data.';
    const ods = KwhTua.filteredOds(), val = KwhTua.filteredValid();
    const oDone = ods.filter(r => r.done).length, vDone = val.filter(r => r.done).length;
    const lines = [
      `🕰️ *MONITORING KWH TUA*`,
      `• Target ODS: *${fmt(ods.length)}* | Realisasi: *${fmt(oDone)}* (${fmt1(pct(oDone, ods.length))}%) | Sisa: *${fmt(ods.length - oDone)}*`,
      `• kWh Valid (Thn Tdk Valid): *${fmt(val.length)}* | Realisasi: *${fmt(vDone)}* (${fmt1(pct(vDone, val.length))}%)`
    ];
    if (withUlp && !KwhTua.stateOds.unit && ods.length) {
      lines.push('_Realisasi ODS per ULP:_');
      UNIT_ORDER.forEach(u => {
        const ur = ods.filter(r => r.unit === u);
        if (!ur.length) return;
        const ud = ur.filter(r => r.done).length;
        lines.push(`  - ${Data.shortUnit(u)}: ${fmt(ud)} / ${fmt(ur.length)} (${fmt1(pct(ud, ur.length))}%)`);
      });
    }
    return lines.join('\n');
  },

  lbkbBlock(withUlp) {
    if (!Lbkb.loaded) return '📋 *MONITORING LBKB*\n• Data belum termuat.';
    const rows = Lbkb.filtered(), done = rows.filter(r => r.done).length;
    const rep = Lbkb.buildRepeats(Lbkb.filtered({ ignoreMonth: true }), 2);
    const topSb = topN(countBy(rows, r => r.sebab), 1)[0];
    const lines = [
      `📋 *MONITORING LBKB* (${Lbkb.periodLabel()})`,
      `• Total kelainan: *${fmt(rows.length)}* | Sudah diganti: *${fmt(done)}* (${fmt1(pct(done, rows.length))}%)`,
      `• IDPEL berulang (≥ 2×): *${fmt(rep.length)}* pelanggan` + (topSb ? ` | Penyebab terbanyak: ${topSb[0]} (${fmt(topSb[1])})` : '')
    ];
    if (withUlp && !Lbkb.state.unit && rows.length) {
      lines.push('_Per ULP:_');
      UNIT_ORDER.forEach(u => {
        const cnt = rows.filter(r => r.unit === u).length;
        if (cnt) lines.push(`  - ${Data.shortUnit(u)}: *${fmt(cnt)}*`);
      });
    }
    return lines.join('\n');
  },

  gmBlock(withUlp) {
    if (!GmKpi.loaded) return '🔄 *GANTI METER KPI*\n• Buka tab Ganti Meter KPI untuk memuat data.';
    const rows = GmKpi.filtered();
    const pasca = rows.filter(r => r.layanan === 'Pascabayar').length, pra = rows.filter(r => r.layanan === 'Prabayar').length;
    const am = GmKpi.activeMonthsFor(GmKpi.filtered({ ignoreUnit: true }));
    const unitsScope = GmKpi.state.unit ? [GmKpi.state.unit] : UNIT_ORDER;
    const tg = unitsScope.reduce((a, u) => a + GmKpi.targetForUnit(u, am).sdBln, 0);
    const lines = [
      `🔄 *GANTI METER KPI* (${GmKpi.periodLabel()})`,
      `• Realisasi: *${fmt(rows.length)}* (${fmt1(pct(rows.length, tg))}% dari target ${fmt(tg)})`,
      `• Layanan: Pascabayar *${fmt(pasca)}* | Prabayar *${fmt(pra)}*`
    ];
    if (withUlp && !GmKpi.state.unit && rows.length) {
      lines.push('_Per ULP:_');
      UNIT_ORDER.forEach(u => {
        const cnt = rows.filter(r => r.unit === u).length;
        const utg = GmKpi.targetForUnit(u, am).sdBln;
        if (cnt || utg) lines.push(`  - ${Data.shortUnit(u)}: *${fmt(cnt)}* / ${fmt(utg)} (${fmt1(pct(cnt, utg))}%)`);
      });
    }
    return lines.join('\n');
  },

  hargarduBlock(withUlp) {
    if (!HarGardu.loaded) return '🛡️ *HARGARDU & VALIDASI POTENSIAL*\n• Data belum termuat.';
    const s = HarGardu.state;
    const master = HarGardu.masterEnriched.filter(m => (!s.unit || m.unit === s.unit) && (!s.tarif || m.tarif === s.tarif));
    const pHg = master.filter(m => m.hgCount > 0).length;
    const bHg = master.length - pHg;
    const pVal = master.filter(m => m.valCount > 0).length;
    const bVal = master.length - pVal;
    const lines = [
      `🛡️ *HARGARDU & VALIDASI POTENSIAL* (${s.unit ? Data.shortUnit(s.unit) : 'UP3 Pekanbaru'})`,
      `• Master pelanggan: *${fmt(master.length)}*`,
      `• HarGardu (unik): *${fmt(pHg)}* (${fmt1(pct(pHg, master.length))}%) | Belum pernah: *${fmt(bHg)}*`,
      `• Validasi potensial (unik): *${fmt(pVal)}* (${fmt1(pct(pVal, master.length))}%) | Belum validasi: *${fmt(bVal)}*`
    ];
    if (withUlp && !s.unit && master.length) {
      lines.push('_Per ULP (Master | Blm HarGardu | Blm Validasi):_');
      UNIT_ORDER.forEach(u => {
        const ul = master.filter(m => m.unit === u);
        if (ul.length) lines.push(`  - ${Data.shortUnit(u)}: ${fmt(ul.length)} | Blm HG ${fmt(ul.filter(x => !x.hgCount).length)} | Blm Val ${fmt(ul.filter(x => !x.valCount).length)}`);
      });
    }
    return lines.join('\n');
  },

  generate() {
    const mode = $('#wa-mode').value;
    const withUlp = $('#wa-detail-ulp').checked;
    const withTop = $('#wa-detail-top').checked;
    const now = new Date();
    const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const siteUrl = /localhost|127\.0\.0\.1|^file:/.test(location.href)
      ? 'https://up3pekanbaru.github.io/MonitoringUP3Pekanbaru/'
      : location.origin + location.pathname;

    const parts = [
      `*LAPORAN MONITORING UP3 PEKANBARU*`,
      `_Update: ${fmtDate(now)} · ${jam} WIB_`
    ];
    if (mode === 'all' || mode === 'kwh') parts.push('', this.kwhBlock(withUlp, withTop));
    if (mode === 'all' || mode === 'amr') parts.push('', this.amrBlock(withUlp, withTop));
    if (mode === 'all' || mode === 'lbkb') parts.push('', this.lbkbBlock(withUlp));
    if (mode === 'kwhtua' || (mode === 'all' && KwhTua.loaded)) parts.push('', this.kwhTuaBlock(withUlp));
    if (mode === 'gmkpi' || (mode === 'all' && GmKpi.loaded)) parts.push('', this.gmBlock(withUlp));
    if (mode === 'hargardu' || (mode === 'all' && HarGardu.loaded)) parts.push('', this.hargarduBlock(withUlp));
    parts.push('', `🔗 Dashboard: ${siteUrl}`);

    $('#wa-text').value = parts.join('\n');
    $('#wa-copy-msg').textContent = '';
  },

  async copy() {
    const txt = $('#wa-text').value;
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      const ta = $('#wa-text');
      ta.select();
      document.execCommand('copy');
    }
    const msg = $('#wa-copy-msg');
    msg.textContent = '✓ Teks laporan tersalin — tinggal Ctrl+V di WhatsApp';
    clearTimeout(this._t);
    this._t = setTimeout(() => (msg.textContent = ''), 4000);
  }
};
