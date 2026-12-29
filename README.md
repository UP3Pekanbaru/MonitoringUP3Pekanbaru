# Monitoring UP3 Pekanbaru

Dashboard web (statis) untuk **Monitoring kWh & MCB Gangguan**, **Monitoring AMRisasi**, **Monitoring kWh Tua** (`TARGET KWH TUA ODS` & `KWH VALID`), **Monitoring LBKB**, **Monitoring Ganti Meter KPI** (`DATA` & `TARGET`), dan **Monitoring HarGardu & Validasi Pelanggan Potensial**.
Data diambil langsung dari Google Sheet, tanpa server dan tanpa build.

## Struktur
| Path | Fungsi |
|---|---|
| `index.html` | Halaman utama |
| `assets/js/config.js` | **ID & GID Google Sheet** (ubah di sini bila sumber berpindah) |
| `assets/js/data.js` | Ambil CSV dari Sheet + normalisasi data |
| `assets/js/kwh.js`, `amr.js`, `kwhtua.js`, `lbkb.js`, `gmkpi.js`, `hargardu.js` | Logika keenam dashboard monitoring |
| `data/snapshot.js` | Salinan cadangan data (dipakai bila Sheet tidak bisa diakses) |
| `tools/build-snapshot.ps1` | Memperbarui `data/snapshot.js` |
| `tools/serve.ps1` | Server lokal: `powershell -ExecutionPolicy Bypass -File tools\serve.ps1` |

## Syarat
Kedua Google Sheet dibagikan **"Siapa saja yang memiliki link – Pelihat"**.

## Hosting (GitHub Pages)
Settings → Pages → Source: *Deploy from a branch* → Branch `main` / folder `/ (root)` → Save.
Situs tersedia di `https://ahmadajiprayitno-cyber.github.io/MonitoringUP3Pekanbaru/`.

> ⚠️ `data/snapshot.js` berisi nama & ID pelanggan. Jika repo/situs bersifat publik, pertimbangkan menghapus file ini
> (dashboard tetap jalan memakai data live dari Google Sheet).
