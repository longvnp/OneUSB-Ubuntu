# Tu cap nhat OneUSB Ubuntu: doi app tat roi thay file, loi thi giu ban cu, xong mo lai app.
# Kind portable: New = file exe moi (cung thu muc), Target = exe dang dung.
# Kind folder:   New = thu muc giai nen tu zip, Target = thu muc app.
# Tham so lay tu bien moi truong ONEUSB_UPD_* khi app goi qua Start-Process (khong phai dong ngoac kep cho duong dan).
param([string]$Kind = $env:ONEUSB_UPD_KIND, [int]$WaitPid = $env:ONEUSB_UPD_PID, [string]$New = $env:ONEUSB_UPD_NEW,
      [string]$Target = $env:ONEUSB_UPD_TARGET, [string]$Start = $env:ONEUSB_UPD_START, [string]$Log = $env:ONEUSB_UPD_LOG)
$ErrorActionPreference = 'Stop'
function Write-Log($m) { try { Add-Content -LiteralPath $Log -Value "$(Get-Date -Format s) $m" -Encoding UTF8 } catch {} }

Wait-Process -Id $WaitPid -Timeout 90 -ErrorAction SilentlyContinue
$ok = $false
if ($Kind -eq 'portable') {
    if (Test-Path -LiteralPath $New -PathType Leaf) {
        $old = "$Target.old"
        Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue
        # Ban portable con mot tien trinh vo boc giu file exe them vai giay sau khi app tat: thu lai toi 60 giay.
        for ($i = 0; $i -lt 60 -and -not $ok; $i++) {
            try { Move-Item -LiteralPath $Target -Destination $old -Force; $ok = $true } catch { Start-Sleep -Seconds 1 }
        }
        if ($ok) {
            try { Move-Item -LiteralPath $New -Destination $Target -Force; Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue; Write-Log "updated $Target" }
            catch { Move-Item -LiteralPath $old -Destination $Target -Force; $ok = $false; Write-Log "rollback: $($_.Exception.Message)" }
        } else { Write-Log "exe still in use, kept old version" }
        if (-not $ok) { Remove-Item -LiteralPath $New -Force -ErrorAction SilentlyContinue }
    } else { Write-Log "missing new file $New" }
} elseif ($Kind -eq 'folder' -and (Test-Path -LiteralPath $New -PathType Container)) {
    # Chep de, khong /MIR: khong xoa file nguoi dung de chung thu muc.
    & robocopy.exe $New $Target /E /R:30 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    $ok = $LASTEXITCODE -lt 8
    Write-Log "robocopy exit $LASTEXITCODE"
    Remove-Item -LiteralPath $New -Recurse -Force -ErrorAction SilentlyContinue
} else { Write-Log "nothing to do: $Kind $New" }

if ($Start) { Start-Process -FilePath $Start }
# Don thu muc tam chua chinh script nay (app tao ra voi ten oneusb-uupdate-*).
if ((Split-Path -Leaf $PSScriptRoot) -like 'oneusb-uupdate-*') { Remove-Item -LiteralPath $PSScriptRoot -Recurse -Force -ErrorAction SilentlyContinue }
if ($ok) { exit 0 } else { exit 1 }
