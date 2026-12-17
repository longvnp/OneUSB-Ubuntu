#Requires -RunAsAdministrator
# Theo doi may ao thu nghiem: chup man hinh moi 10 giay vao <Dir>\shots\latest.png, go phim theo <Dir>\keys.txt.
# keys.txt: moi dong "type:<chu>", "key:<ma phim so>" hoac "click:<x>,<y>" (toa do man hinh 1024x768), "combo:17,18,114" (giu cac phim cung luc). Tao <Dir>\stop de dung. Chi go phim vao may ao nay.
param([Parameter(Mandatory)][string]$Name, [string]$Root = 'D:\OneUSB-UVM', [int]$Hours = 4)
$Dir = Join-Path $Root $Name
$logf = "$Dir\watch.log"
function L($m) { Add-Content $logf "$(Get-Date -Format HH:mm:ss) $m" }
if (-not (Test-Path $Dir)) { exit 1 }
L "watcher $PID start"
foreach ($p in Get-CimInstance Win32_Process -Filter "Name='powershell.exe'") {
    if ($p.CommandLine -match 'vm-(test|watch)\.ps1' -and $p.ProcessId -ne $PID) { L "stop old $($p.ProcessId)"; Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
}
Remove-Item "$Dir\stop" -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$Dir\shots" | Out-Null
Add-Type -AssemblyName System.Drawing
L 'drawing ok'
$ns = 'root\virtualization\v2'
$end = (Get-Date).AddHours($Hours); $n = 0
while ((Get-Date) -lt $end -and -not (Test-Path "$Dir\stop")) {
    try {
        $vm = Get-WmiObject -Namespace $ns -Class Msvm_ComputerSystem -Filter "ElementName='$Name'"
        $svc = Get-WmiObject -Namespace $ns -Class Msvm_VirtualSystemManagementService
        $vssd = $vm.GetRelated('Msvm_VirtualSystemSettingData') | Where-Object { $_.VirtualSystemType -eq 'Microsoft:Hyper-V:System:Realized' } | Select-Object -First 1
        $r = $svc.GetVirtualSystemThumbnailImage($vssd, 1024, 768)
        if ($n -eq 0) { L "thumb ret=$($r.ReturnValue) len=$($r.ImageData.Length)" }
        if ($r.ReturnValue -eq 0 -and $r.ImageData) {
            $bmp = New-Object System.Drawing.Bitmap 1024, 768, ([System.Drawing.Imaging.PixelFormat]::Format16bppRgb565)
            $bd = $bmp.LockBits((New-Object System.Drawing.Rectangle 0, 0, 1024, 768), [System.Drawing.Imaging.ImageLockMode]::WriteOnly, $bmp.PixelFormat)
            [Runtime.InteropServices.Marshal]::Copy([byte[]]$r.ImageData, 0, $bd.Scan0, [math]::Min($r.ImageData.Length, 1024 * 768 * 2))
            $bmp.UnlockBits($bd)
            $bmp.Save("$Dir\shots\latest.tmp.png", [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
            Move-Item "$Dir\shots\latest.tmp.png" "$Dir\shots\latest.png" -Force
            if ($n % 6 -eq 0) { Copy-Item "$Dir\shots\latest.png" ("$Dir\shots\{0:HHmmss}.png" -f (Get-Date)) }
        }
        if (Test-Path "$Dir\keys.txt") {
            $kb = $vm.GetRelated('Msvm_Keyboard') | Select-Object -First 1
            foreach ($line in Get-Content "$Dir\keys.txt") {
                if ($line -match '^type:(.*)$') { [void]$kb.TypeText($Matches[1]) }
                elseif ($line -match '^key:(\d+)$') { [void]$kb.TypeKey([uint32]$Matches[1]) }
                elseif ($line -match '^combo:([\d,]+)$') {
                    $ks = @($Matches[1].Split(',') | ForEach-Object { [uint32]$_ })
                    foreach ($k in $ks) { [void]$kb.PressKey($k); Start-Sleep -Milliseconds 80 }
                    [array]::Reverse($ks); foreach ($k in $ks) { [void]$kb.ReleaseKey($k) }
                }
                elseif ($line -match '^click:(\d+),(\d+)$') {
                    $ms = $vm.GetRelated('Msvm_SyntheticMouse') | Select-Object -First 1
                    [void]$ms.SetAbsolutePosition([int]$Matches[1], [int]$Matches[2]); Start-Sleep -Milliseconds 200; [void]$ms.ClickButton(1)
                }
                Start-Sleep -Milliseconds 300
            }
            Remove-Item "$Dir\keys.txt"
            L 'keys sent'
        }
        Set-Content "$Dir\state.txt" "$($vm.EnabledState) $(Get-Date -Format s)"
    } catch { L "ERR $_" }
    $n++; Start-Sleep -Seconds 10
}
L 'watcher end'
