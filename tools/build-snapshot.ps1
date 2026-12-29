<#
  Membuat data\snapshot.js = salinan cadangan data Google Sheet.
  Dipakai dashboard bila Google Sheet tidak bisa diakses (offline / dibuka lewat file://).
  Jalankan:  powershell -ExecutionPolicy Bypass -File tools\build-snapshot.ps1
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$cfg = Get-Content (Join-Path $root 'assets\js\config.js') -Raw

# ambil sheetId & gid dari config.js
$kwhId  = [regex]::Match($cfg, "kwh:\s*\{\s*sheetId:\s*'([^']+)'").Groups[1].Value
$amrId  = [regex]::Match($cfg, "amr:\s*\{\s*sheetId:\s*'([^']+)'").Groups[1].Value
$lbkbId = [regex]::Match($cfg, "lbkb:\s*\{\s*sheetId:\s*'([^']+)'").Groups[1].Value
function Gid($name) { [regex]::Match($cfg, "$name\s*:\s*\{\s*gid:\s*'(\d+)'").Groups[1].Value }

$jobs = @(
  @{ key = 'kwh.gangguan'; id = $kwhId;  gid = (Gid 'gangguan') },
  @{ key = 'kwh.mon';      id = $kwhId;  gid = (Gid 'mon') },
  @{ key = 'amr.rekap';    id = $amrId;  gid = (Gid 'rekap') },
  @{ key = 'amr.kendala';  id = $amrId;  gid = (Gid 'kendala') },
  @{ key = 'lbkb.data';    id = $lbkbId; gid = '0' }
)

$sheets = [ordered]@{}
foreach ($j in $jobs) {
  $url = "https://docs.google.com/spreadsheets/d/$($j.id)/export?format=csv&gid=$($j.gid)"
  Write-Host "Mengunduh $($j.key) ..."
  $tmp = New-TemporaryFile
  curl.exe -sL -o $tmp.FullName $url
  $lines = [IO.File]::ReadAllLines($tmp.FullName, [Text.Encoding]::UTF8) | Where-Object { ($_ -replace '"(#NUM!|#REF!|#N/A|#VALUE!)?"|,|\s', '') -ne '' }
  Remove-Item $tmp
  $sheets[$j.key] = ($lines -join "`n")
  Write-Host ("   {0} baris" -f $lines.Count)
}

$payload = [ordered]@{ generatedAt = (Get-Date).ToString('s'); sheets = $sheets }
$json = $payload | ConvertTo-Json -Depth 4 -Compress
New-Item -ItemType Directory -Force (Join-Path $root 'data') | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'data\snapshot.js'), "window.SNAPSHOT = $json;", (New-Object Text.UTF8Encoding($false)))
Write-Host "Selesai -> data\snapshot.js"
