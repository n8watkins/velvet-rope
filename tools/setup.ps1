# Gets everything the Velvet needs. Safe to run again: it carries on where it stopped.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot; Set-Location $root
$dl = Join-Path $root 'downloads'; New-Item -ItemType Directory -Force $dl, "$root\engines", "$root\models" | Out-Null
$curl = "$env:SystemRoot\System32\curl.exe"; $tar = "$env:SystemRoot\System32\tar.exe"
foreach ($t in $curl, $tar) { if (-not (Test-Path $t)) { throw "Windows is missing $t. Windows 10 version 1803 or newer is needed." } }
foreach ($d in 'msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll') { if (-not (Test-Path "$env:SystemRoot\System32\$d")) { throw 'Windows is missing the Visual C++ runtime. Install it from https://aka.ms/vs/17/release/vc_redist.x64.exe and run Setup again.' } }
if (-not (Test-Path "$env:SystemRoot\System32\vulkan-1.dll")) { throw 'Vulkan is missing. Install the current driver for your graphics card and run Setup again.' }

$items = Get-Content "$PSScriptRoot\downloads.json" -Raw | ConvertFrom-Json
$need = ($items | Where-Object { -not (Test-Path (Join-Path $root $_.proof)) } | Measure-Object -Property bytes -Sum).Sum
$free = (Get-PSDrive -Name $root.Substring(0, 1)).Free
if ($need) { Write-Host ("To download: {0:N1} GB. Free on this drive: {1:N0} GB." -f ($need / 1GB), ($free / 1GB)); if ($free -lt $need * 1.6) { throw 'Not enough free space on this drive.' } }

$n = 0
foreach ($i in $items) {
  $n++; $proof = Join-Path $root $i.proof
  if (Test-Path $proof) { Write-Host "[$n/$($items.Count)] $($i.name): already here"; continue }
  Write-Host ("[$n/$($items.Count)] {0} ({1:N0} MB)" -f $i.name, ($i.bytes / 1MB))
  $file = Join-Path $dl $i.file
  if (-not ((Test-Path $file) -and (Get-Item $file).Length -eq $i.bytes)) {
    # Carries on from where a dropped connection left it.
    foreach ($try in 1..8) { & $curl -fL -C - --progress-bar -o $file $i.url; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 3 }
    if ($LASTEXITCODE) { throw "The download of $($i.name) stopped. Run Setup again to carry on." }
  }
  if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $i.sha256) { Remove-Item $file; throw "$($i.name) arrived damaged and was removed. Run Setup again." }
  $to = Join-Path $root $i.to
  if ($i.unpack) {
    # Unpack beside the real place, then move, so a half-unpacked folder is never mistaken for a good one.
    $tmp = "$to.part"; if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }; New-Item -ItemType Directory -Force $tmp | Out-Null
    & $tar -xf $file -C $tmp "--strip-components=$($i.strip)"; if ($LASTEXITCODE) { throw "Could not unpack $($i.name)." }
    if (Test-Path $to) { Remove-Item -Recurse -Force $to }; Move-Item $tmp $to; Remove-Item $file
  } else { Move-Item -Force $file $to }
  if (-not (Test-Path $proof)) { throw "$($i.name) did not unpack as expected." }
}
Write-Host 'Installing the small parts...'
$env:Path = "$root\engines\node;$env:Path"
& "$root\engines\node\npm.cmd" ci --omit=dev --no-audit --no-fund --loglevel=error; if ($LASTEXITCODE) { throw 'Installing the small parts failed.' }
Remove-Item $dl -ErrorAction SilentlyContinue
Write-Host "`nDone. Double-click 'Start the Velvet' to play, or 'Speed test' first." -ForegroundColor Magenta
