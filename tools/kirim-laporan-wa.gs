/**
 * ============================================================================
 * KIRIM LAPORAN MONITORING HARIAN KE WHATSAPP (OTOMATIS JAM 07.00 WIB)
 * ----------------------------------------------------------------------------
 * Cara pasang di Google Apps Script (https://script.google.com):
 * 1. Buka salah satu project Apps Script Anda (atau buat project baru),
 *    tempel seluruh kode ini ke file baru (mis. `LaporanWA.gs`).
 * 2. Isi `WA_CFG.token` dan `WA_CFG.target` (nomor WA atau ID Grup WA) dari
 *    layanan WA Gateway Anda (mis. Fonnte / Wablas).
 * 3. Pilih fungsi `ujiCetakLaporan` lalu klik Run untuk melihat pratinjau pesan.
 * 4. Pilih fungsi `pasangJadwalJam7Pagi` lalu klik Run sekali saja (izinkan
 *    akses saat diminta Google) untuk menjadwalkan pengiriman setiap hari
 *    pukul ~07.00 WIB.
 * ============================================================================
 */

const WA_CFG = {
  // Pilihan provider: 'fonnte' | 'wablas' | 'webhook'
  provider: 'fonnte',
  token: 'ISI_TOKEN_WA_GATEWAY_DI_SINI',
  target: 'ISI_NOMOR_WA_ATAU_ID_GRUP_DI_SINI', // contoh: '6281234567890' atau '1203630xxxx@g.us'
  webhookUrl: '', // dipakai hanya jika provider === 'webhook'

  dashboardUrl: 'https://up3pekanbaru.github.io/MonitoringUP3Pekanbaru/',

  kwh: {
    sheetId: '1xIE0wTQ9AVBvSG9go0KQMnTmaQdwSStiXor8dP5bOMw',
    gidGangguan: 813745269, // UP3PKU
    gidMon: 1596185172      // MON
  },
  amr: {
    sheetId: '1poP7ZVY7qVui-YYJycY4qNK0Fk2M3jnWuf0UQ_erOSI',
    gidRekap: 1969155187,   // REKAP
    gidKendala: 362863773   // REKAP KENDALA
  }
};

/** Jalankan fungsi ini di editor Apps Script untuk cek isi pesan tanpa mengirim. */
function ujiCetakLaporan() {
  Logger.log(buatTeksLaporan());
}

/** Jalankan sekali untuk memasang jadwal harian pukul 07.00 WIB. */
function pasangJadwalJam7Pagi() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'kirimLaporanHarian') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('kirimLaporanHarian')
    .timeBased()
    .everyDays(1)
    .atHour(7)
    .nearMinute(0)
    .inTimezone('Asia/Jakarta')
    .create();
  Logger.log('Jadwal harian pukul 07.00 WIB berhasil dipasang.');
}

/** Fungsi utama yang dipanggil otomatis setiap pukul 07.00 WIB. */
function kirimLaporanHarian() {
  if (!WA_CFG.token || WA_CFG.token.indexOf('ISI_') === 0) {
    throw new Error('Isi WA_CFG.token dan WA_CFG.target terlebih dahulu.');
  }
  const pesan = buatTeksLaporan();
  kirimViaGateway(pesan);
}

/* ==================== PENGIRIM WA GATEWAY ==================== */

function kirimViaGateway(message) {
  if (WA_CFG.provider === 'fonnte') {
    const res = UrlFetchApp.fetch('https://api.fonnte.com/send', {
      method: 'post',
      headers: { Authorization: WA_CFG.token },
      payload: { target: WA_CFG.target, message: message },
      muteHttpExceptions: true
    });
    Logger.log('Fonnte: ' + res.getResponseCode() + ' ' + res.getContentText());
    return;
  }

  if (WA_CFG.provider === 'wablas') {
    const isGroup = /@g\.us$/i.test(WA_CFG.target);
    const url = isGroup
      ? 'https://pati.wablas.com/api/send-group'
      : 'https://pati.wablas.com/api/send-message';
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      headers: { Authorization: WA_CFG.token },
      payload: isGroup
        ? { group_id: WA_CFG.target, message: message }
        : { phone: WA_CFG.target, message: message },
      muteHttpExceptions: true
    });
    Logger.log('Wablas: ' + res.getResponseCode() + ' ' + res.getContentText());
    return;
  }

  if (WA_CFG.provider === 'webhook' && WA_CFG.webhookUrl) {
    const res = UrlFetchApp.fetch(WA_CFG.webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ target: WA_CFG.target, message: message }),
      muteHttpExceptions: true
    });
    Logger.log('Webhook: ' + res.getResponseCode() + ' ' + res.getContentText());
  }
}

/* ==================== PEMBENTUK LAPORAN ==================== */

function buatTeksLaporan() {
  const tz = 'Asia/Jakarta';
  const now = new Date();
  const tahunAktif = now.getFullYear();
  const tglLabel = Utilities.formatDate(now, tz, 'dd MMM yyyy · HH.mm') + ' WIB';

  return [
    '*LAPORAN MONITORING UP3 PEKANBARU*',
    '_' + tglLabel + '_',
    '',
    ringkasanKwh(tahunAktif, now),
    '',
    ringkasanAmr(tahunAktif),
    '',
    '🔗 Dashboard: ' + WA_CFG.dashboardUrl
  ].join('\n');
}

function ringkasanKwh(year, now) {
  const shG = sheetByGid(WA_CFG.kwh.sheetId, WA_CFG.kwh.gidGangguan).getDataRange().getValues();
  const shM = sheetByGid(WA_CFG.kwh.sheetId, WA_CFG.kwh.gidMon).getDataRange().getValues();

  const hi = shG.findIndex(r => up(r[0]).replace(/\*/g, '') === 'UNIT');
  const rows = [];
  if (hi >= 0) for (let i = hi + 1; i < shG.length; i++) {
    const r = shG[i];
    const unit = normUnit(r[0]), idpel = clean(r[2]);
    let dt = parseDate(r[1]);
    const mCol = +r[21];
    if (dt && mCol >= 1 && mCol <= 12 && dt.getMonth() + 1 !== mCol && dt.getDate() === mCol) {
      dt = new Date(dt.getFullYear(), mCol - 1, dt.getMonth() + 1);
    }
    if (!unit || !idpel || !dt || dt.getFullYear() !== year) continue;
    const done = /SUDAH/.test(up(r[14]));
    rows.push({
      unit, idpel, nama: clean(r[3]), dt,
      kelompok: up(r[7]), tindak: up(r[8]), done,
      umur: done ? 0 : Math.max(0, Math.floor((now - dt) / 86400000))
    });
  }

  let dummyJumlah = 0, dummySaldo = 0;
  for (let i = 0; i < shM.length; i++) {
    const r = shM[i], nx = shM[i + 1];
    if (/^\d{5}$/.test(clean(r[0])) && nx && !clean(nx[0]) && !clean(nx[1]) && clean(nx[2]) !== '') {
      dummyJumlah = +nx[2] || 0;
      dummySaldo = +nx[3] || 0;
      break;
    }
  }

  const pend = rows.filter(r => !r.done);
  const done = rows.length - pend.length;
  const dummy = rows.filter(r => r.tindak === 'PASANG DUMMY').length;
  const langsung = rows.filter(r => r.tindak === 'SAMBUNG LANGSUNG').length;
  const mcb = rows.filter(r => /MCB/.test(r.kelompok)).length;
  const oldest = pend.reduce((m, r) => Math.max(m, r.umur), 0);
  const over7 = pend.filter(r => r.umur > 7).length;
  const ageStr = (label, list) => {
    if (!list.length) return '• ' + label + ': 0 (aman)';
    const mx = list.reduce((m, r) => Math.max(m, r.umur), 0);
    const avg = (list.reduce((a, r) => a + r.umur, 0) / list.length).toFixed(1).replace('.', ',');
    return '• ' + label + ': *' + fmt(list.length) + '* belum (terlama *' + fmt(mx) + ' hr*, rata-rata ' + avg + ' hr)';
  };

  const lastAllDt = rows.reduce((m, r) => (r.dt > m ? r.dt : m), new Date(0));
  const fmtTgl = d => d && d.getTime() ? Utilities.formatDate(d, 'Asia/Jakarta', 'dd MMM yyyy') : '-';

  const lines = [
    '⚡ *kWh & MCB GANGGUAN* (tahun ' + year + ')',
    '• Update data terakhir: *' + (lastAllDt.getTime() ? fmtTgl(lastAllDt) : '-') + '*',
    '• Total laporan: *' + fmt(rows.length) + '*',
    '• Sudah diganti: *' + fmt(done) + '* (' + pctStr(done, rows.length) + ')',
    '• Belum diganti: *' + fmt(pend.length) + '*' + (pend.length ? ' (terlama *' + fmt(oldest) + ' hari*, ' + fmt(over7) + ' lewat 7 hari)' : ''),
    ageStr('Umur kWh', pend.filter(r => /KWH/.test(r.kelompok))),
    ageStr('Umur MCB/MCCB', pend.filter(r => /MCB/.test(r.kelompok))),
    '• Tindak lanjut: Dummy *' + fmt(dummy) + '* | Sambung Langsung *' + fmt(langsung) + '* | MCB/MCCB *' + fmt(mcb) + '*',
    '• Saldo meter dummy: *' + fmt(dummySaldo) + ' / ' + fmt(dummyJumlah) + ' unit*',
    '_Per ULP (jumlah · status · tgl update terakhir):_'
  ];

  const ULP_ORDER = ['ULP KOTA TIMUR', 'ULP KOTA BARAT', 'ULP SIMPANG TIGA', 'ULP RUMBAI', 'ULP PANAM', 'ULP PERAWANG', 'ULP SIAK', 'ULP PANGKALAN KERINCI'];
  ULP_ORDER.forEach(u => {
    const ur = rows.filter(r => r.unit === u);
    const upend = ur.filter(r => !r.done).length;
    const uMax = ur.reduce((m, r) => (r.dt > m ? r.dt : m), new Date(0));
    lines.push(ur.length
      ? '  - ' + shortUnit(u) + ': *' + fmt(ur.length) + '* (selesai ' + fmt(ur.length - upend) + ', belum ' + fmt(upend) + ') · update *' + fmtTgl(uMax) + '*'
      : '  - ' + shortUnit(u) + ': 0 laporan · belum ada data');
  });

  if (pend.length) {
    lines.push('_Prioritas belum diganti terlama:_');
    pend.slice().sort((a, b) => b.umur - a.umur).slice(0, 5).forEach((r, idx) => {
      lines.push('  ' + (idx + 1) + '. ' + r.idpel + ' - ' + (r.nama || '-') + ' (' + shortUnit(r.unit) + ', ' + fmt(r.umur) + ' hari)');
    });
  }
  return lines.join('\n');
}

function ringkasanAmr(year) {
  const shR = sheetByGid(WA_CFG.amr.sheetId, WA_CFG.amr.gidRekap).getDataRange().getValues();
  const shK = sheetByGid(WA_CFG.amr.sheetId, WA_CFG.amr.gidKendala).getDataRange().getValues();

  const hi = shR.findIndex(r => up(r[0]) === 'TIMESTAMP');
  const H = hi >= 0 ? shR[hi].map(up) : [];
  const cKerja = H.indexOf('PEKERJAAN'), cUnit = H.indexOf('UNIT');
  const cPerb = H.indexOf('PERBAIKAN'), cInd = H.indexOf('INDIKASI GAGAL');
  const cPet = H.indexOf('PETUGAS');
  const MONTHS_ID = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];

  const rows = [];
  if (hi >= 0) for (let i = hi + 1; i < shR.length; i++) {
    const r = shR[i], unit = normUnit(r[cUnit]);
    if (!unit) continue;
    let dt = parseDate(r[0]);
    if (!dt) {
      const mo = MONTHS_ID.indexOf(up(r[cPet + 1])), d = +r[cPet + 2], y = +r[cPet + 3];
      if (mo >= 0 && d && y >= 2000 && y <= new Date().getFullYear() + 1) dt = new Date(y, mo, d);
    }
    if (!dt || dt.getFullYear() !== year) continue;
    let kerja = up(r[cKerja]);
    kerja = /AMRISASI/.test(kerja) ? 'AMRISASI' : /PEMELIHARAAN/.test(kerja) ? 'PEMELIHARAAN' : '';
    if (!kerja) continue;
    rows.push({ unit, kerja, perb: kerja === 'PEMELIHARAAN' ? catPerbaikan(r[cPerb] || r[cInd]) : '' });
  }

  const hk = shK.findIndex(r => up(r[0]).replace(/\*/g, '') === 'UNIT ULP');
  const kend = [];
  if (hk >= 0) for (let i = hk + 1; i < shK.length; i++) {
    const r = shK[i], unit = normUnit(r[0]);
    if (!unit || !clean(r[1])) continue;
    kend.push(catKendala(r[9]));
  }

  const am = rows.filter(r => r.kerja === 'AMRISASI').length;
  const pm = rows.length - am;
  const topPerb = top1(rows.filter(r => r.perb).map(r => r.perb));
  const topKend = top1(kend);

  const lines = [
    '📡 *MONITORING AMRISASI* (tahun ' + year + ')',
    '• Total pekerjaan: *' + fmt(rows.length) + '*',
    '• AMRisasi (pasang baru): *' + fmt(am) + '* (' + pctStr(am, rows.length) + ')',
    '• Pemeliharaan: *' + fmt(pm) + '* (' + pctStr(pm, rows.length) + ')' + (topPerb ? ' — terbanyak: ' + topPerb[0] + ' (' + fmt(topPerb[1]) + ')' : ''),
    '• Meter masih bermasalah: *' + fmt(kend.length) + '*' + (topKend ? ' (terbanyak: ' + topKend[0] + ')' : ''),
    '_Realisasi per ULP:_'
  ];

  const units = [...new Set(rows.map(r => r.unit))].sort();
  units.forEach(u => {
    const ur = rows.filter(r => r.unit === u);
    const uam = ur.filter(r => r.kerja === 'AMRISASI').length;
    lines.push('  - ' + shortUnit(u) + ': *' + fmt(ur.length) + '* (AMR ' + fmt(uam) + ' | Har ' + fmt(ur.length - uam) + ')');
  });
  return lines.join('\n');
}

/* ==================== HELPER ==================== */

function sheetByGid(ssId, gid) {
  const sh = SpreadsheetApp.openById(ssId).getSheets().find(s => s.getSheetId() === gid);
  if (!sh) throw new Error('Tab gid ' + gid + ' tidak ditemukan di ' + ssId);
  return sh;
}
function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
function up(v) { return clean(v).toUpperCase(); }
function fmt(n) { return Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function pctStr(a, b) { return (b ? ((a / b) * 100).toFixed(1).replace('.', ',') : '0') + '%'; }
function shortUnit(u) { return String(u || '').replace(/^ULP\s+/, ''); }

function normUnit(s) {
  const u = up(s);
  if (!u || u === '-') return '';
  const rules = [
    [/KERINCI|PKL\b|PANGA?KAL/, 'PANGKALAN KERINCI'], [/KOTA ?BARAT|KOBAR/, 'KOTA BARAT'],
    [/KOTA ?TIMUR|KOTIM/, 'KOTA TIMUR'], [/SIMPANG|\bSP3\b/, 'SIMPANG TIGA'],
    [/RUMBAI/, 'RUMBAI'], [/PANAM|PANAN/, 'PANAM'], [/PERAWANG/, 'PERAWANG'], [/\bSIAK\b/, 'SIAK']
  ];
  for (let i = 0; i < rules.length; i++) if (rules[i][0].test(u)) return 'ULP ' + rules[i][1];
  return u.indexOf('ULP') === 0 ? u : 'ULP ' + u;
}

function parseDate(v) {
  const maxY = new Date().getFullYear() + 1;
  if (v instanceof Date && !isNaN(v.getTime())) {
    const y = v.getFullYear();
    return y >= 2000 && y <= maxY ? v : null;
  }
  const str = String(v || '');
  const m = str.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})/);
  if (m) {
    let d = +m[1], mo = +m[2], rawY = +m[3];
    const y = rawY < 100 ? 2000 + rawY : rawY;
    if (mo > 12) { const t = d; d = mo; mo = t; }
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= maxY) return new Date(y, mo - 1, d);
    return null;
  }
  const mTxt = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
  const mt = str.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
  if (mt) {
    const mo = mTxt[mt[2].slice(0, 3).toLowerCase()], d = +mt[1], y = +mt[3];
    if (mo && d >= 1 && d <= 31 && y >= 2000 && y <= maxY) return new Date(y, mo - 1, d);
  }
  return null;
}

function catPerbaikan(s) {
  const u = up(s);
  if (!u || u === '-') return '';
  if (/RES(T|E)|REBOOT|REBOT/.test(u)) return 'Restart Modem';
  if (/ADAPT/.test(u)) return 'Ganti Adaptor';
  if (/GANTI.*MODEM|MODEM.*GANTI/.test(u)) return 'Ganti Modem';
  if (/PASANG.*BARU|PEMASANGAN|BARU/.test(u)) return 'Pasang Baru';
  if (/PASANG/.test(u) && /MODEM/.test(u)) return 'Pasang Modem';
  if (/GANTI/.test(u) && /(KWH|METER)/.test(u)) return 'Ganti kWh Meter';
  if (/SIM|KARTU|KUOTA|PULSA/.test(u)) return 'Ganti SIM Card';
  if (/ANTENA|ANTENNA|KABEL|PORT|485|SETTING|SETING|PARAMETER/.test(u)) return 'Kabel / Antena / Setting';
  return 'Lainnya';
}

function catKendala(s) {
  const u = up(s);
  if (!u) return 'Tidak diisi';
  if (/BLANK|BLENK/.test(u)) return 'kWh Blank';
  if (/PORT/.test(u)) return 'Port Meter Rusak';
  if (/ERO?R/.test(u)) return 'kWh Error';
  if (/BAKAR/.test(u)) return 'Meter Terbakar';
  if (/HANG|HENG/.test(u)) return 'kWh Hang';
  if (/MASUK|TUTUP|PAGAR|KUNCI|AKSES/.test(u)) return 'Akses Tidak Bisa Masuk';
  return clean(s);
}

function top1(arr) {
  const m = {};
  arr.forEach(k => { if (k) m[k] = (m[k] || 0) + 1; });
  const entries = Object.keys(m).map(k => [k, m[k]]).sort((a, b) => b[1] - a[1]);
  return entries[0] || null;
}
