/* =====================================================================
   DATA LAYER: ambil CSV dari Google Sheet (live) -> fallback snapshot
   serta normalisasi data agar konsisten.
   ===================================================================== */
const Data = (() => {
  /* ---------- CSV parser cepat (berbasis slice substring) ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], cur = '', q = false, start = 0;
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const c = text.charCodeAt(i);
      if (q) {
        if (c === 34) {
          cur += text.slice(start, i);
          if (text.charCodeAt(i + 1) === 34) { cur += '"'; i++; }
          else q = false;
          start = i + 1;
        }
      } else if (c === 34) {
        cur += text.slice(start, i);
        q = true; start = i + 1;
      } else if (c === 44) {
        row.push(cur + text.slice(start, i));
        cur = ''; start = i + 1;
      } else if (c === 10 || c === 13) {
        row.push(cur + text.slice(start, i));
        cur = ''; rows.push(row); row = [];
        if (c === 13 && text.charCodeAt(i + 1) === 10) i++;
        start = i + 1;
      }
    }
    if (start < len || cur !== '' || row.length) {
      row.push(cur + text.slice(start));
      rows.push(row);
    }
    return rows;
  }

  /* ---------- Cache lokal IndexedDB agar buka ulang instan ---------- */
  const CacheDB = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      if (!window.indexedDB) return Promise.resolve(null);
      return new Promise(res => {
        try {
          const req = indexedDB.open('up3_pku_cache', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('sheets');
          req.onsuccess = () => res((this.db = req.result));
          req.onerror = () => res(null);
        } catch { res(null); }
      });
    },
    async get(key) {
      const db = await this.open(); if (!db) return null;
      return new Promise(res => {
        try {
          const req = db.transaction('sheets', 'readonly').objectStore('sheets').get(key);
          req.onsuccess = () => res(req.result || null);
          req.onerror = () => res(null);
        } catch { res(null); }
      });
    },
    async set(key, val) {
      const db = await this.open(); if (!db) return;
      try { db.transaction('sheets', 'readwrite').objectStore('sheets').put(val, key); } catch {}
    }
  };

  const memFp = new Map();
  const fpOf = s => {
    const m = s.length >> 1;
    return `${s.length}:${s.slice(0, 80)}:${s.slice(m, m + 80)}:${s.slice(-80)}`;
  };

  async function cached(group, tab) {
    const key = group + '.' + tab;
    const rec = await CacheDB.get(key);
    if (!rec || !rec.text) return null;
    memFp.set(key, fpOf(rec.text));
    return { rows: parseCSV(rec.text), source: 'cache', at: new Date(rec.at) };
  }

  async function snapshotRows(group, tabs) {
    const snapObj = await loadSnapshot();
    if (!snapObj || !snapObj.sheets) return null;
    const out = tabs.map(t => {
      const csv = snapObj.sheets[group + '.' + t];
      return csv ? { rows: parseCSV(csv), source: 'snapshot', at: new Date(snapObj.generatedAt) } : null;
    });
    return out.every(Boolean) ? out : null;
  }

  let snapPromise = null;
  function loadSnapshot() {
    if (window.SNAPSHOT) return Promise.resolve(window.SNAPSHOT);
    if (snapPromise) return snapPromise;
    snapPromise = new Promise(res => {
      const s = document.createElement('script');
      s.src = 'data/snapshot.js';
      s.onload = () => res(window.SNAPSHOT || null);
      s.onerror = () => res(null);
      document.head.appendChild(s);
    });
    return snapPromise;
  }

  async function fetchText(url, ms = 60000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const txt = await r.text();
      if (/^\s*<(!doctype|html)/i.test(txt)) throw new Error('Sheet tidak publik (diminta login)');
      return txt;
    } finally { clearTimeout(t); }
  }

  /** Ambil satu tab sheet. Jika parse=false, hanya isi cache latar belakang tanpa parsing. */
  async function sheet(group, tab, { parse = true, skipIfSame = false } = {}) {
    const c = CONFIG[group], t = c.tabs[tab], key = group + '.' + tab;
    const urls = [
      `https://docs.google.com/spreadsheets/d/${c.sheetId}/export?format=csv&gid=${t.gid}`,
      `https://docs.google.com/spreadsheets/d/${c.sheetId}/gviz/tq?tqx=out:csv&gid=${t.gid}`
    ];
    let lastErr;
    for (const u of urls) {
      try {
        const txt = await fetchText(u);
        const fp = fpOf(txt);
        const same = skipIfSame && memFp.get(key) === fp;
        memFp.set(key, fp);
        CacheDB.set(key, { text: txt, at: Date.now() });
        if (!parse || same) return { rows: null, unchanged: same, source: 'live', at: new Date() };
        return { rows: parseCSV(txt), unchanged: false, source: 'live', at: new Date() };
      } catch (e) { lastErr = e; console.warn('[Data] gagal ambil', key, u, e.message); }
    }
    if (!parse) return null;
    const cRes = await cached(group, tab);
    if (cRes) return cRes;
    const snapObj = await loadSnapshot();
    const snap = snapObj && snapObj.sheets && snapObj.sheets[key];
    if (snap) return { rows: parseCSV(snap), source: 'snapshot', at: new Date(snapObj.generatedAt) };
    throw lastErr || new Error('Data ' + key + ' tidak tersedia');
  }

  /* ---------- helper normalisasi ---------- */
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const up = s => clean(s).toUpperCase();
  const title = s => clean(s).toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

  const MONTH_TXT = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
  function parseDate(s, us = false) {
    if (!s) return null;
    const str = String(s);
    const maxY = new Date().getFullYear() + 1;
    const m = str.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?:[, T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      let d = us ? +m[2] : +m[1], mo = us ? +m[1] : +m[2];
      const rawY = +m[3];
      const y = rawY < 100 ? 2000 + rawY : rawY;
      if (mo > 12) [d, mo] = [mo, d];
      if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > maxY) return null; // tahun salah ketik (mis. 3036) diabaikan
      return new Date(y, mo - 1, d, +m[4] || 0, +m[5] || 0, +m[6] || 0);
    }
    const mt = str.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
    if (mt) {
      const mo = MONTH_TXT[mt[2].slice(0, 3).toLowerCase()];
      const d = +mt[1], y = +mt[3];
      if (mo && d >= 1 && d <= 31 && y >= 2000 && y <= maxY) return new Date(y, mo - 1, d);
    }
    return null;
  }

  function normUnit(s) {
    let u = up(s);
    if (!u || u === '-') return '';
    // pencocokan toleran terhadap salah ketik (PANGAKALAN KERINCI, PKU KOTA BARAT, dst.)
    const rules = [[/KERINCI|PKL\b|PANGA?KAL/, 'PANGKALAN KERINCI'], [/KOTA ?BARAT|KOBAR/, 'KOTA BARAT'], [/KOTA ?TIMUR|KOTIM/, 'KOTA TIMUR'],
      [/SIMPANG|\bSP3\b/, 'SIMPANG TIGA'], [/RUMBAI/, 'RUMBAI'], [/PANAM|PANAN/, 'PANAM'], [/PERAWANG/, 'PERAWANG'], [/\bSIAK\b/, 'SIAK']];
    for (const [re, name] of rules) if (re.test(u)) return 'ULP ' + name;
    return u.startsWith('ULP') ? u : 'ULP ' + u;
  }

  /** Nama petugas: buang nomor HP / tambahan setelah '@' */
  function normPetugas(s) {
    return up(s).replace(/\s*@.*$/, '').replace(/\b\d{8,}\b/g, '').replace(/[()]/g, '').trim();
  }
  const shortUnit = u => String(u || '').replace(/^ULP\s+/, '');

  function normBrand(s) {
    const m = up(s);
    if (!m || m === '-') return '';
    if (/^WASIO/.test(m)) return 'WASION';
    if (/^HEXIN/.test(m)) return 'HEXING';
    if (/SMAR.*METER/.test(m)) return 'SMARTMETER';
    return m;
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
    return title(u);
  }

  /** Ambil koordinat {lat,lon} dari teks bebas, atau null */
  function parseCoord(s) {
    const t = String(s || '').match(/-?\d+(?:[.,]\d+)?/g);
    if (!t || t.length < 2) return null;
    const n = t.map(x => parseFloat(x.replace(',', '.')));
    for (let i = 0; i < n.length - 1; i++) {
      const lat = n[i], lon = n[i + 1];
      if (lat > -3 && lat < 4 && lon > 98 && lon < 105) return { lat, lon };
    }
    return null;
  }

  /** Cari indeks baris header berdasar kata kunci kolom pertama */
  function findHeader(rows, firstCell) {
    return rows.findIndex(r => up(r[0]).replace(/\*/g, '') === firstCell);
  }

  /** Parse angka format Indonesia/US (pemisah ribuan '.' atau ',', desimal 1–2 digit di akhir) */
  function parseNumLocale(str) {
    const s = String(str || '').replace(/\s+/g, '');
    if (!s || !/\d/.test(s)) return 0;
    if (/^\d+$/.test(s)) return parseInt(s, 10) || 0;
    if (/^\d+([.,]\d{3})+$/.test(s)) return parseInt(s.replace(/[.,]/g, ''), 10) || 0;
    const mDec3 = s.match(/^(\d+(?:[.,]\d{3})+)[.,](\d{1,2})$/);
    if (mDec3) return parseFloat(mDec3[1].replace(/[.,]/g, '') + '.' + mDec3[2]) || 0;
    if (/^\d+[.,]\d{1,2}$/.test(s)) return parseFloat(s.replace(',', '.')) || 0;
    return parseInt(s.replace(/[^\d]/g, ''), 10) || 0;
  }

  /**
   * Parse daya menjadi satuan VA dengan 2 rumus:
   * 1) Memakai satuan VA/Va/va/KVA/kVA (mis. "1.300 Va", "2.200 va", "53 KVA", "82,5 kVA")
   * 2) Angka saja tanpa satuan (mis. "1,300", "1.300", "2200", "1300.00", "53,000")
   */
  function parseDayaVa(raw) {
    const t = clean(raw);
    if (!t) return 0;
    const mUnit = t.match(/(\d[\d.,\s]*?)\s*(KVA|KW|VA|WATT|W)\b/i);
    if (mUnit) {
      const n = parseNumLocale(mUnit[1]);
      if (!n) return 0;
      const va = /^K/i.test(mUnit[2]) ? Math.round(n * 1000) : Math.round(n);
      return va >= 100 ? va : 0;
    }
    const mNum = /^\d[\d.,\s]*$/.test(t) ? [t] : t.match(/(\d[\d.,]*)/);
    if (!mNum) return 0;
    const va = Math.round(parseNumLocale(mNum[0]));
    return va >= 100 ? va : 0;
  }

  /* ---------- Parser: kWh & MCB gangguan ---------- */
  function parseGangguan(rows) {
    const hi = findHeader(rows, 'UNIT');
    if (hi < 0) throw new Error('Header sheet gangguan tidak ditemukan');
    const out = [];
    const now = new Date();
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[2]);
      const unit = normUnit(r[0]);
      if (!unit || !idpel) continue;
      const yCol = +r[23], mCol = +r[21];
      let date = parseDate(r[1]);
      if (date && mCol >= 1 && mCol <= 12 && date.getMonth() + 1 !== mCol && date.getDate() === mCol) {
        date = new Date(date.getFullYear(), mCol - 1, date.getMonth() + 1, date.getHours(), date.getMinutes(), date.getSeconds());
      }
      const proses = up(r[14]);
      const pdlRaw = up(r[13]);
      const pdl = /TIDAK\s*PERLU/.test(pdlRaw) ? 'TIDAK PERLU' : /SUDAH/.test(pdlRaw) ? 'SUDAH' : 'BELUM';
      const done = /SUDAH/.test(proses);
      const tindak = up(r[8]);
      const year = date ? date.getFullYear() : (yCol >= 2000 && yCol <= now.getFullYear() + 1 ? yCol : null);
      const month = date ? date.getMonth() : (mCol >= 1 && mCol <= 12 ? mCol - 1 : null);
      const dayaRaw = clean(r[6]);
      const dayaVa = parseDayaVa(dayaRaw)
        || (/(K?VA|WATT)\b/i.test(clean(r[5])) ? parseDayaVa(r[5]) : 0)
        || (/(K?VA|WATT)\b/i.test(clean(r[10])) ? parseDayaVa(r[10]) : 0);
      out.push({
        unit, date, idpel,
        nama: clean(r[3]),
        alamat: clean(r[4]),
        tarif: up(r[5]),
        daya: dayaRaw || (dayaVa ? `${dayaVa} VA` : ''),
        dayaVa,
        kelompok: up(r[7]) || 'LAINNYA',
        tindak: tindak || 'LAINNYA',
        standAwal: clean(r[9]),
        ket: clean(r[10]),
        petugas: clean(r[11]),
        noBa: clean(r[12]),
        pdlRaw: clean(r[13]),
        pdl, done,
        umur: done || !date ? null : Math.max(0, Math.floor((now - date) / 864e5)),
        year, month, day: date ? date.getDate() : null
      });
    }
    return out;
  }

  /** Stok meter dummy dari tab MON */
  function parseMon(rows) {
    const out = [];
    let total = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (/^\d{5}$/.test(clean(r[0])) && clean(r[1])) {
        out.push({ kode: clean(r[0]), unit: normUnit(r[1]), jumlah: +r[2] || 0, saldo: +r[3] || 0, pasang: +r[4] || 0, langsung: +r[5] || 0 });
        const nx = rows[i + 1];
        if (nx && !clean(nx[0]) && !clean(nx[1]) && clean(nx[2]) !== '' && !/^\d{5}$/.test(clean(nx[0]))) {
          total = { jumlah: +nx[2] || 0, saldo: +nx[3] || 0, pasang: +nx[4] || 0, langsung: +nx[5] || 0 };
        }
      }
    }
    return { units: out, total };
  }

  /* ---------- Parser: AMRisasi ---------- */
  function parseRekap(rows) {
    const hi = findHeader(rows, 'TIMESTAMP');
    if (hi < 0) throw new Error('Header sheet REKAP tidak ditemukan');
    const H = rows[hi].map(up);
    const ix = n => H.indexOf(n);
    const c = {
      ts: 0, kerja: ix('PEKERJAAN'), unit: ix('UNIT'), idpel: ix('IDPEL'), nama: ix('NAMA'), alamat: ix('ALAMAT'), tarif: ix('TARIF'), daya: ix('DAYA'),
      koor: ix('KORDINAT'), merk: ix('METER'), tipe: ix('TYPE METER'), noMeter: ix('NOMETER'),
      modemLama: ix('MODEM LAMA'), modemBaru: ix('MODEM BARU'), serial: ix('SERIAL'), simcard: ix('SIMCARD'), ip: ix('IP'),
      indikasi: ix('INDIKASI GAGAL'), perbaikan: ix('PERBAIKAN'), hasil: ix('HASIL DIAL/COMIS'), untuk: ix('PERUNTUKAN'), petugas: ix('PETUGAS')
    };
    const MONTH_ID = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
    const out = []; let skipped = 0;
    for (const r of rows.slice(hi + 1)) {
      const unit = normUnit(r[c.unit]);
      if (!unit) continue;
      let date = parseDate(r[c.ts]);
      if (!date) { // cadangan: kolom Bulan / Tgl / Tahun di sisi kanan
        const mo = MONTH_ID.indexOf(up(r[c.petugas + 1])), d = +r[c.petugas + 2], y = +r[c.petugas + 3];
        if (mo >= 0 && d && y >= 2000 && y <= new Date().getFullYear() + 1) date = new Date(y, mo, d);
      }
      if (!date) { skipped++; continue; }
      let kerja = up(r[c.kerja]);
      kerja = /AMRISASI/.test(kerja) ? 'AMRISASI' : /PEMELIHARAAN/.test(kerja) ? 'PEMELIHARAAN' : '';
      if (!kerja) { skipped++; continue; }
      out.push({
        date, unit, kerja,
        idpel: clean(r[c.idpel]), nama: clean(r[c.nama]), alamat: clean(r[c.alamat]), tarif: up(r[c.tarif]), daya: clean(r[c.daya]),
        coord: parseCoord(r[c.koor]),
        merk: normBrand(r[c.merk]), tipe: up(r[c.tipe]), noMeter: clean(r[c.noMeter]),
        modemLama: clean(r[c.modemLama]), modemBaru: clean(r[c.modemBaru]), serial: clean(r[c.serial]), simcard: clean(r[c.simcard]), ip: clean(r[c.ip]),
        indikasi: up(r[c.indikasi]),
        perbaikanRaw: clean(r[c.perbaikan]),
        perbaikan: kerja === 'PEMELIHARAAN' ? catPerbaikan(r[c.perbaikan] || r[c.indikasi]) : '',
        hasil: clean(r[c.hasil]),
        untuk: up(r[c.untuk]).replace(/^-$/, ''),
        petugas: normPetugas(r[c.petugas]) || '(tanpa nama)',
        year: date.getFullYear(), month: date.getMonth(), day: date.getDate()
      });
    }
    out.skipped = skipped;
    return out;
  }

  function parseKendala(rows) {
    const hi = findHeader(rows, 'UNIT ULP');
    if (hi < 0) throw new Error('Header sheet REKAP KENDALA tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const unit = normUnit(r[0]);
      if (!unit || !clean(r[1])) continue;
      out.push({
        unit, idpel: clean(r[1]), nama: clean(r[2]), alamat: clean(r[3]), tarif: up(r[4]), daya: clean(r[5]),
        coord: parseCoord(r[6]), merk: normBrand(r[7]), idMeter: clean(r[8]),
        kendalaRaw: clean(r[9]), kendala: catKendala(r[9]), untuk: up(r[10]), petugas: normPetugas(r[11]) || '(tanpa nama)'
      });
    }
    return out;
  }

  const CODE_UNIT = {
    '18110': 'ULP KOTA TIMUR', '18111': 'ULP KOTA BARAT', '18120': 'ULP SIMPANG TIGA', '18130': 'ULP RUMBAI',
    '18140': 'ULP PANAM', '18150': 'ULP PERAWANG', '18170': 'ULP SIAK', '18180': 'ULP PANGKALAN KERINCI'
  };
  function unitFromCode(code, idpel) {
    const k = clean(code), p = clean(idpel).slice(0, 5);
    return CODE_UNIT[k] || CODE_UNIT[p] || (p ? 'ULP ' + p : 'Lainnya');
  }
  const BLN_MAP = { JAN: 0, JANUARI: 0, FEB: 1, FEBRUARI: 1, MAR: 2, MARET: 2, APR: 3, APRIL: 3, MEI: 4, MAY: 4, JUN: 5, JUNI: 5, JUL: 6, JULI: 6, AGU: 7, AGUSTUS: 7, AUG: 7, SEP: 8, SEPTEMBER: 8, OKT: 9, OKTOBER: 9, OCT: 9, NOV: 10, NOVEMBER: 10, DES: 11, DESEMBER: 11, DEC: 11 };
  function parseBulanTahun(s) {
    const u = up(s);
    if (!u || u === '-') return { done: false, month: null, year: null, label: '' };
    const m = u.match(/^([A-Z]+)\s*(\d{4})?/);
    const mo = m && m[1] in BLN_MAP ? BLN_MAP[m[1]] : null;
    const yr = m && m[2] ? +m[2] : null;
    return { done: true, month: mo, year: yr, label: clean(s) };
  }

  /* ---------- Parser: kWh Tua (TARGET KWH TUA ODS & KWH VALID) ---------- */
  function parseKwhTuaOds(rows) {
    const hi = findHeader(rows, 'NAMA UI');
    if (hi < 0) throw new Error('Header sheet TARGET KWH TUA ODS tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[6]);
      if (!idpel) continue;
      const bln = parseBulanTahun(r[10]);
      out.push({
        kode: clean(r[2]) || idpel.slice(0, 5),
        unit: unitFromCode(r[2], idpel),
        range: clean(r[3]) || 'Lainnya',
        fasa: clean(r[4]),
        layanan: title(r[5]),
        idpel,
        tarif: up(r[7]),
        daya: +r[8] || clean(r[8]),
        tahunMeter: clean(r[9]),
        done: bln.done,
        month: bln.month,
        year: bln.year,
        blnRaw: bln.label
      });
    }
    return out;
  }

  function parseKwhValid(rows) {
    const hi = findHeader(rows, 'NAMA UI');
    if (hi < 0) throw new Error('Header sheet KWH VALID tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[5]);
      if (!idpel) continue;
      const bln = parseBulanTahun(r[15]);
      const lat = parseFloat(String(r[13] || '').replace(',', '.'));
      const lon = parseFloat(String(r[14] || '').replace(',', '.'));
      const coord = lat > -3 && lat < 4 && lon > 98 && lon < 105 ? { lat, lon } : null;
      out.push({
        kode: idpel.slice(0, 5),
        unit: unitFromCode('', idpel),
        range: clean(r[2]) || 'Tahun Tidak Valid',
        fasa: clean(r[3]),
        layanan: title(r[4]),
        idpel,
        daya: +r[8] || clean(r[8]),
        merk: normBrand(r[9]),
        tipe: up(r[10]),
        nomet: clean(r[11]),
        tahun: clean(r[12]),
        coord,
        done: bln.done,
        month: bln.month,
        year: bln.year,
        blnRaw: bln.label
      });
    }
    return out;
  }

  /* ---------- Parser: LBKB (Kelainan Baca Meter) ---------- */
  function parseLbkb(rows) {
    const hi = findHeader(rows, 'BLTH');
    if (hi < 0) throw new Error('Header sheet LBKB tidak ditemukan');
    const H = rows[hi].map(up);
    const ix = n => H.indexOf(n);
    const c = {
      blth: ix('BLTH'), unitup: ix('UNITUP'), idpel: ix('IDPEL'), nama: ix('NAMA'),
      alamat: ix('ALAMAT'), tarif: ix('TARIF'), daya: ix('DAYA'), kode: ix('KODE_BACA'),
      kddk: ix('KDDK'), ket: ix('KET GANTI'), tgl: ix('TANGGAL GANTI / VERIFIKASI')
    };
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const blth = clean(r[c.blth]);
      const idpel = clean(r[c.idpel]);
      if (!/^\d{6}$/.test(blth) || !idpel) continue;
      const year = +blth.slice(0, 4), month = +blth.slice(4, 6) - 1;
      if (month < 0 || month > 11) continue;
      const unit = unitFromCode(r[c.unitup], idpel);
      const ketRaw = clean(r[c.ket]);
      const done = /SUDAH/.test(up(ketRaw));
      // Tanggal di sheet memakai format US M/D/YYYY (mis. 1/15/2026)
      let tgl = null;
      const tm = clean(r[c.tgl]).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (tm) {
        let mo = +tm[1], d = +tm[2], y = +tm[3];
        if (mo > 12) { const t = mo; mo = d; d = t; }
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) tgl = new Date(y, mo - 1, d);
      }
      out.push({
        blth, year, month, unit,
        kodeUnit: clean(r[c.unitup]) || idpel.slice(0, 5),
        idpel, nama: clean(r[c.nama]), alamat: clean(r[c.alamat]),
        tarif: up(r[c.tarif]), daya: +r[c.daya] || clean(r[c.daya]),
        sebab: title(r[c.kode]) || 'Lainnya',
        kddk: up(r[c.kddk]),
        ketRaw: ketRaw || '-',
        done, tgl, tglRaw: clean(r[c.tgl])
      });
    }
    return out;
  }

  /* ---------- Parser: Ganti Meter KPI (DATA & TARGET) ---------- */
  function parseGmTarget(rows) {
    // Blok kedua (setelah header UNIT kedua = REALISASI BULANAN) berisi target bulanan bersih per ULP
    const monthly = new Map();
    let headerCount = 0;
    for (const r of rows) {
      const kode = clean(r[0]), nama = up(r[1]), ket = up(r[2]);
      if (nama === 'UNIT' && (kode === '' || up(kode) === 'KODE UNIT')) { headerCount++; continue; }
      if (headerCount < 2) continue;
      if (/^\d{5}$/.test(kode) && ket === 'TARGET') {
        const unit = unitFromCode(kode, kode);
        const vals = [];
        for (let i = 0; i < 12; i++) vals.push(parseInt(String(r[3 + i] || '').replace(/[^\d]/g, ''), 10) || 0);
        monthly.set(unit, vals);
      }
    }
    // Fallback jika blok bulanan tidak ketemu: ambil baris pertama 5-digit dari atas / hitung selisih kumulatif
    if (!monthly.size) {
      for (const r of rows) {
        const kode = clean(r[0]);
        if (/^\d{5}$/.test(kode)) {
          const unit = unitFromCode(kode, kode);
          const v1 = parseInt(String(r[3] || '').replace(/[^\d]/g, ''), 10) || 0;
          monthly.set(unit, new Array(12).fill(v1));
        }
      }
    }
    return monthly;
  }

  function ageBucketGm(age) {
    if (age == null) return 'Thn Tdk Valid';
    if (age <= 5) return '≤ 5 th';
    if (age <= 10) return '6 - 10 th';
    if (age <= 15) return '11 - 15 th';
    if (age <= 20) return '16 - 20 th';
    if (age <= 25) return '21 - 25 th';
    return '> 25 th';
  }

  function parseGmData(rows) {
    const hi = findHeader(rows, 'NOAGENDA');
    if (hi < 0) throw new Error('Header sheet DATA Ganti Meter KPI tidak ditemukan');
    const H = rows[hi].map(up);
    const ix = n => H.indexOf(n);
    const c = {
      unitup: ix('UNITUP'), pdl: ix('NOMORPDL'), idpel: ix('IDPEL'), nama: ix('NAMA'), alamat: ix('ALAMAT'),
      kddk: ix('KDDK'), tarif: ix('TARIF'), layanan: ix('LAYANAN'), daya: ix('DAYA'),
      tglRemaja: ix('TGLREMAJA'), status: ix('STATUS_PERMOHONAN'), alasan: ix('ALASAN_GANTI_METER'),
      noBaru: ix('NO_METER_BARU'), merkBaru: ix('MERK_METER_BARU'), tipeBaru: ix('TYPE_METER_BARU'), thBaru: ix('THBUAT_METER_BARU'),
      noLama: ix('NO_METER_LAMA'), merkLama: ix('MERK_METER_LAMA'), tipeLama: ix('TYPE_METER_LAMA'), thLama: ix('THBUAT_METER_LAMA'),
      petugas: ix('PETUGASREMAJA'), kdpemb: ix('KDPEMBMETER')
    };
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[c.idpel]);
      if (!idpel) continue;
      const rawRem = clean(r[c.tglRemaja >= 0 ? c.tglRemaja : 27]); // kolom AB = tglremaja
      const ym = rawRem.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      let dt = null;
      if (ym) dt = new Date(+ym[1], +ym[2] - 1, +ym[3]);
      else dt = parseDate(rawRem);
      if (!dt) continue;

      const layRaw = up(r[c.layanan]), kdRaw = up(r[c.kdpemb]);
      const layanan = /PRA\s*BAYAR/.test(layRaw) ? 'Prabayar'
        : /PASCA\s*BAYAR/.test(layRaw) ? 'Pascabayar'
        : /PRABAYAR/.test(kdRaw) ? 'Prabayar'
        : kdRaw ? 'Pascabayar' : 'Lainnya';

      const thLamaStr = clean(r[c.thLama]);
      const thLama = /^\d{4}$/.test(thLamaStr) ? +thLamaStr : null;
      const year = dt.getFullYear();
      const usia = (thLama && thLama >= 1950 && thLama <= year) ? (year - thLama) : null;

      out.push({
        unit: unitFromCode(r[c.unitup], idpel),
        pdl: clean(r[c.pdl]),
        idpel, nama: clean(r[c.nama]), alamat: clean(r[c.alamat]), kddk: up(r[c.kddk]),
        tarif: up(r[c.tarif]), layanan, daya: +r[c.daya] || clean(r[c.daya]),
        date: dt, year, month: dt.getMonth(),
        status: clean(r[c.status]) || 'Peremajaan',
        sebab: clean(r[c.alasan]) || 'Tidak diisi',
        noBaru: clean(r[c.noBaru]), merkBaru: normBrand(r[c.merkBaru]), tipeBaru: clean(r[c.tipeBaru]), thBaru: clean(r[c.thBaru]),
        noLama: clean(r[c.noLama]), merkLama: normBrand(r[c.merkLama]), tipeLama: clean(r[c.tipeLama]), thLama: thLamaStr,
        usia, usiaBucket: ageBucketGm(usia),
        petugas: clean(r[c.petugas]),
        jenisMeter: clean(r[c.kdpemb])
      });
    }
    return out;
  }

  /* ---------- Parser: HarGardu & Validasi Pelanggan Potensial ---------- */
  function parseMasterPelanggan(rows) {
    const hi = findHeader(rows, 'IDPEL');
    if (hi < 0) throw new Error('Header sheet MASTER PELANGGAN tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[0]);
      if (!idpel) continue;
      const dayaVa = parseDayaVa(r[4]);
      out.push({
        idpel,
        kode: idpel.slice(0, 5),
        unit: unitFromCode('', idpel),
        nama: clean(r[1]),
        alamat: clean(r[2]),
        tarif: up(r[3]),
        daya: clean(r[4]),
        dayaVa,
        fakm: clean(r[5])
      });
    }
    return out;
  }

  function parseHarGardu(rows) {
    const hi = findHeader(rows, 'IDPEL');
    if (hi < 0) throw new Error('Header sheet HarGardu tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[0]);
      if (!idpel) continue;
      const date = parseDate(r[7]);
      const dayaVa = parseDayaVa(r[4]);
      out.push({
        idpel,
        kode: idpel.slice(0, 5),
        unit: unitFromCode('', idpel),
        nama: clean(r[1]),
        alamat: clean(r[2]),
        tarif: up(r[3]),
        daya: clean(r[4]),
        dayaVa,
        fakm: clean(r[5]),
        coord: parseCoord(r[6]),
        gpsRaw: clean(r[6]),
        date,
        year: date ? date.getFullYear() : null,
        month: date ? date.getMonth() : null
      });
    }
    return out;
  }

  function catKetValidasi(s) {
    const u = up(s);
    if (!u) return 'Belum Diisi';
    if (/ANOMALI|RUSAK|TIDAK SEPHASA|ERROR|SELISIH|PUTUS|TERBAKAR|MACET|HILANG|RUSAK/.test(u)) return 'Anomali / Temuan';
    if (/TIDAK BEROPERASI|TUTUP|KOSONG/.test(u)) return 'Tidak Beroperasi';
    if (/NORMAL|NOMAL/.test(u)) return 'Normal';
    return 'Catatan Lain';
  }

  function parseValidasiPotensial(rows) {
    const hi = findHeader(rows, 'TANGGAL PEMERIKSAAN');
    if (hi < 0) throw new Error('Header sheet Validasi Potensial tidak ditemukan');
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const idpel = clean(r[2]);
      if (!idpel) continue;
      const date = parseDate(r[0], true);
      const uCode = idpel.slice(0, 5);
      const unit = CODE_UNIT[uCode] || normUnit(r[1]) || unitFromCode('', idpel);
      const dayaVa = parseDayaVa(r[6]);
      const merkRaw = clean(r[8]);
      const noBa = clean(r[34]);
      const ketRaw = clean(r[35]);
      const done = !!(date || merkRaw || noBa || ketRaw);
      out.push({
        date,
        year: date ? date.getFullYear() : null,
        month: date ? date.getMonth() : null,
        unit,
        kode: uCode,
        idpel,
        nama: clean(r[3]),
        alamat: clean(r[4]),
        tarif: up(r[5]),
        daya: clean(r[6]),
        dayaVa,
        fakm: clean(r[7]),
        merk: normBrand(merkRaw) || title(merkRaw),
        noMeter: clean(r[9]),
        kubikel: clean(r[10]),
        rasioCt: clean(r[11]),
        rasioVt: clean(r[12]),
        faktorKali: clean(r[13]),
        bebanKva: clean(r[31]),
        bebanKw: clean(r[32]),
        bebanPct: clean(r[33]),
        noBa,
        ketRaw,
        statusKet: done ? catKetValidasi(ketRaw) : 'Belum Validasi',
        coord: parseCoord(r[36]),
        gpsRaw: clean(r[36]),
        done
      });
    }
    return out;
  }

  return { sheet, cached, snapshotRows, parseCSV, parseDate, parseDayaVa, parseGangguan, parseMon, parseRekap, parseKendala, parseKwhTuaOds, parseKwhValid, parseLbkb, parseGmTarget, parseGmData, parseMasterPelanggan, parseHarGardu, parseValidasiPotensial, shortUnit, clean };
})();
