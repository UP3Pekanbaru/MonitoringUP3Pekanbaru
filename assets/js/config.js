/* =====================================================================
   KONFIGURASI DASHBOARD
   Ubah ID / GID di sini bila sumber Google Sheet berpindah.
   (ID = bagian panjang di URL antara /d/ dan /edit, GID = angka setelah gid=)
   Syarat: Google Sheet dibagikan "Siapa saja yang memiliki link - Pelihat".
   ===================================================================== */
window.CONFIG = {
  appName: 'Monitoring UP3 Pekanbaru',
  refreshMinutes: 5, // auto-refresh data (0 = nonaktif)

  // Monitoring kWh & MCB Gangguan
  kwh: {
    sheetId: '1xIE0wTQ9AVBvSG9go0KQMnTmaQdwSStiXor8dP5bOMw',
    tabs: {
      gangguan: { gid: '813745269',  name: 'UP3PKU'   }, // data gabungan seluruh ULP
      mon:      { gid: '1596185172', name: 'MON'      }, // ringkasan + stok meter dummy
      kotim:    { gid: '0',          name: 'KOTIM'    },
      kobar:    { gid: '1889132707', name: 'KOBAR'    },
      sp3:      { gid: '10167331',   name: 'SP3'      },
      rumbai:   { gid: '2131560707', name: 'RUMBAI'   },
      panam:    { gid: '538232964',  name: 'PANAM'    },
      perawang: { gid: '2126347477', name: 'PERAWANG' },
      siak:     { gid: '7801555',    name: 'SIAK'     },
      kerinci:  { gid: '264902233',  name: 'KERINCI'  }
    },
    ulpTabs: {
      'ULP KOTA TIMUR':        'kotim',
      'ULP KOTA BARAT':        'kobar',
      'ULP SIMPANG TIGA':      'sp3',
      'ULP RUMBAI':            'rumbai',
      'ULP PANAM':             'panam',
      'ULP PERAWANG':          'perawang',
      'ULP SIAK':              'siak',
      'ULP PANGKALAN KERINCI': 'kerinci'
    }
  },

  // Monitoring AMRisasi
  amr: {
    sheetId: '1poP7ZVY7qVui-YYJycY4qNK0Fk2M3jnWuf0UQ_erOSI',
    tabs: {
      rekap:   { gid: '1969155187', name: 'REKAP'         }, // seluruh pekerjaan AMRisasi & pemeliharaan
      kendala: { gid: '362863773',  name: 'REKAP KENDALA' }  // meter yang masih bermasalah
    }
  },

  // Monitoring kWh Tua (ODS & kWh Valid)
  kwhtua: {
    sheetId: '1TsDYlI6rXKwGJ9753bHVi1Y6NfgVEnbgiH6u8X0HYGs',
    tabs: {
      ods:   { gid: '0',         name: 'TARGET KWH TUA ODS' },
      valid: { gid: '860216679', name: 'KWH VALID'          }
    }
  },

  // Monitoring LBKB (Laporan Bulanan Kelainan Baca Meter)
  lbkb: {
    sheetId: '1dC54K3x4QuR8Fp3JYTSE4bpA-DOVFzAvth9e9_R69Qs',
    tabs: {
      data: { gid: '0', name: 'Sheet1' }
    }
  },

  // Monitoring Ganti Meter KPI (DATA & TARGET)
  gmkpi: {
    sheetId: '1BzSokdqa7itARp2nBNpv051Uug4bTF6bOyIAntY0xGo',
    tabs: {
      data:   { gid: '0',         name: 'DATA'   },
      target: { gid: '895790710', name: 'TARGET' }
    }
  },

  // Monitoring HarGardu & Validasi Pelanggan Potensial
  hargardu: {
    sheetId: '1AXJX1cRIJnS8WouRwH8kNnTHsXaW0ON6VuqVDWeKh1Q',
    tabs: {
      master:   { gid: '1339751317', name: 'MASTER PELANGGAN'   },
      hargardu: { gid: '0',          name: 'HarGardu'           },
      validasi: { gid: '1274054344', name: 'Validasi Potensial' }
    }
  }
};
