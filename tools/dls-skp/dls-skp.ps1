# DLS 기획설계: 브라우저에서 받은 스케치업 스크립트(.rb)를 스케치업으로 실행해 같은 자리에 .skp 로 저장
# dlsskp:<파일 경로(URL 인코딩)> 링크로 실행됨. 설치: 설치.cmd
param([string]$Url)
Add-Type -AssemblyName System.Windows.Forms
function Say($m) { [System.Windows.Forms.MessageBox]::Show($m, 'DLS 스케치업') | Out-Null }

$rb = [uri]::UnescapeDataString(($Url -replace '^dlsskp:/*', ''))
if (-not (Test-Path -LiteralPath $rb)) { Say "파일을 찾지 못했습니다:`n$rb"; exit 1 }
$dest = [IO.Path]::ChangeExtension($rb, '.skp')

# 스케치업 찾기 (가장 최신 버전)
$su = Get-ChildItem 'C:\Program Files\SketchUp\SketchUp 20*\SketchUp.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $su) { Say 'C:\Program Files\SketchUp 에서 스케치업을 찾지 못했습니다.'; exit 1 }

# 한글 경로 문제를 피하려고 영문 작업 폴더에서 실행
$base = Join-Path $env:PUBLIC 'dls-skp'
$job = Join-Path $base ('job_' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force -Path $job | Out-Null
Copy-Item -LiteralPath $rb -Destination (Join-Path $job 'job.rb')
[IO.File]::WriteAllText((Join-Path $job 'dest.txt'), $dest, (New-Object Text.UTF8Encoding $false))
Copy-Item -LiteralPath (Join-Path $base 'boot.rb') -Destination (Join-Path $job 'boot.rb')

$env:DLS_JOB = $job
Start-Process -FilePath $su.FullName -ArgumentList @('-RubyStartup', ('"' + (Join-Path $job 'boot.rb') + '"'))

# 스케치업이 저장할 때까지 기다림 (최대 20분)
$t0 = Get-Date
while (((Get-Date) - $t0).TotalMinutes -lt 20) {
  Start-Sleep -Seconds 2
  if (Test-Path (Join-Path $job 'done')) { break }
  if (Test-Path (Join-Path $job 'fallback')) { Copy-Item -LiteralPath (Join-Path $job 'job.skp') -Destination $dest -Force; break }
  if (Test-Path (Join-Path $job 'error.txt')) { Say ('스케치업 실행 중 오류: ' + (Get-Content -Raw (Join-Path $job 'error.txt'))); exit 1 }
}
if (Test-Path -LiteralPath $dest) {
  Remove-Item -LiteralPath $rb -ErrorAction SilentlyContinue   # .rb 는 지우고 .skp 만 남김
  Remove-Item -Recurse -Force $job -ErrorAction SilentlyContinue
}
