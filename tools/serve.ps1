<#
  Server web lokal sederhana (tanpa instal apa pun) untuk membuka dashboard.
  Jalankan:  powershell -ExecutionPolicy Bypass -File tools\serve.ps1
  Lalu buka  http://localhost:8080
#>
param([int]$Port = 8080)
$root = Split-Path $PSScriptRoot -Parent
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.svg'='image/svg+xml'; '.png'='image/png'; '.ico'='image/x-icon' }
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Dashboard berjalan di http://localhost:$Port  (Ctrl+C untuk berhenti)"
Start-Process "http://localhost:$Port"
while ($l.IsListening) {
  $ctx = $l.GetContext()
  $p = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
  if ($p -eq '') { $p = 'index.html' }
  $f = Join-Path $root $p
  if ((Test-Path $f -PathType Leaf) -and ($f.StartsWith($root))) {
    $b = [IO.File]::ReadAllBytes($f)
    $ctx.Response.ContentType = $(if ($mime[[IO.Path]::GetExtension($f)]) { $mime[[IO.Path]::GetExtension($f)] } else { 'application/octet-stream' })
    $ctx.Response.OutputStream.Write($b, 0, $b.Length)
  } else { $ctx.Response.StatusCode = 404 }
  $ctx.Response.Close()
}
