# serve-offline.ps1 — Máy chủ web tĩnh siêu nhẹ chạy bằng PowerShell có sẵn trên mọi Windows (không cần cài gì).
# Vì sao cần: trình duyệt chặn module JavaScript & Service Worker khi mở bằng file:// (lỗi CORS).
# Chạy qua http://localhost thì hết lỗi và ứng dụng hoạt động offline đầy đủ.
param([int]$Port = 8080, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot 'web'
if (-not (Test-Path (Join-Path $root 'index.html'))) { Write-Host 'Khong tim thay thu muc web\index.html'; exit 1 }
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8';
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json';
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.ico' = 'image/x-icon'; '.glb' = 'model/gltf-binary';
  '.wasm' = 'application/wasm'; '.md' = 'text/plain; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'
}

# Bai lam nam trong bo nho trinh duyet theo tung cong -> khong tu y doi cong.
# 'app' = ung dung nay dang chay o cong do, 'busy' = chuong trinh khac dang giu, 'free' = trong
function Get-PortState([int]$p) {
  $used = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -eq $p }
  if (-not $used) { return 'free' }
  try {
    $res = Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$p/" -TimeoutSec 5
    if ($res.Content -like '*KHTN-Lab 3D*') { return 'app' }
  } catch { }
  return 'busy'
}
function Confirm-OtherPort([int]$p) {
  Write-Host ''
  Write-Host "*** CANH BAO: cong $p dang bi mot chuong trinh khac su dung. ***" -ForegroundColor Yellow
  Write-Host "Bai lam luu trong trinh duyet gan voi dia chi http://localhost:$p/."
  Write-Host 'Neu chay o cong khac, cac bai da luu truoc day se KHONG hien ra (khong mat, chi nam o dia chi cu).'
  Write-Host "Nen: tat chuong trinh dang dung cong $p roi chay lai."
  return (Read-Host 'Go C roi Enter de van chay o cong khac, hoac chi Enter de thoat') -eq 'C'
}
$listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  $state = Get-PortState $p
  if ($state -eq 'app') {
    Write-Host "KHTN-Lab 3D da chay san tai http://localhost:$p/  - mo lai trinh duyet."
    if (-not $NoBrowser) { Start-Process "http://localhost:$p/" }
    exit 0
  }
  if ($state -eq 'free') {
    try {
      $candidate = New-Object System.Net.HttpListener
      $candidate.Prefixes.Add("http://localhost:$p/")
      $candidate.Start()
      $listener = $candidate
      break
    } catch { }
  }
  if ($p -eq $Port -and -not (Confirm-OtherPort $p)) { exit 0 }
}
if ($null -eq $listener) { Write-Host "Khong mo duoc cong mang nao ($Port-$($Port + 19))."; exit 1 }
$url = "http://localhost:$p/"
Write-Host "KHTN-Lab 3D dang chay offline tai $url  (dong cua so nay de tat)"
if (-not $NoBrowser) { Start-Process $url }
$rootFull = [IO.Path]::GetFullPath($root)
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ($path -eq '') { $path = 'index.html' }
    $full = [IO.Path]::GetFullPath((Join-Path $root $path))
    if (-not $full.StartsWith($rootFull)) { $ctx.Response.StatusCode = 403; continue }
    if (-not (Test-Path $full -PathType Leaf)) { $full = Join-Path $root 'index.html' }
    $ext = [IO.Path]::GetExtension($full).ToLower()
    if ($mime.ContainsKey($ext)) { $ctx.Response.ContentType = $mime[$ext] } else { $ctx.Response.ContentType = 'application/octet-stream' }
    if ($full.EndsWith('sw.js')) { $ctx.Response.Headers.Add('Cache-Control', 'no-cache') }
    $bytes = [IO.File]::ReadAllBytes($full)
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {
    $ctx.Response.StatusCode = 500
  } finally {
    $ctx.Response.Close()
  }
}
