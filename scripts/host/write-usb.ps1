#Requires -RunAsAdministrator
# Ghi USB cai Ubuntu (UEFI). Nhan moi tham so qua file JSON:
#   { iso, payload, status, serial, size, lang, sevenZip }
# payload = thu muc co autoinstall.yaml, HUONG-DAN.txt va oneusb\ .
param([Parameter(Mandatory)][string]$ParamsPath)
$ErrorActionPreference = 'Stop'
Import-Module "$PSScriptRoot\usb-plan.psm1" -Force
Import-Module "$PSScriptRoot\usb-guard.psm1" -Force
$p = Get-Content -LiteralPath $ParamsPath -Raw -Encoding UTF8 | ConvertFrom-Json
# Cau hien cho nguoi dung theo ngon ngu giao dien (p.lang).
function T([string]$vi, [string]$en) { if ($p.lang -eq 'vi') { $vi } else { $en } }

function Set-Status([string]$message, [int]$percent, [bool]$done = $false, [string]$problem = '') {
    $json = @{ message = $message; percent = $percent; done = $done; error = $problem } | ConvertTo-Json
    [IO.File]::WriteAllText("$($p.status).tmp", $json)
    Move-Item -LiteralPath "$($p.status).tmp" $p.status -Force
}
# Tra ve o dia (Get-Disk) chi khi no van la dung chiec USB da xac nhan.
function Get-ConfirmedDisk {
    $n = Resolve-UsbDisk -Drives @(Get-CimInstance Win32_DiskDrive) -Serial $p.serial -Size ([long]$p.size)
    $d = Get-Disk -Number $n
    $check = [pscustomobject]@{ BusType = $d.BusType; IsBoot = $d.IsBoot; IsSystem = $d.IsSystem; SerialNumber = $p.serial }
    Assert-SafeUsbTarget -Disk $check -ExpectedSerial $p.serial
    $d
}

$wiped = $false
try {
    Set-Status (T 'Kiểm tra USB' 'Checking the USB') 2
    $null = Get-ConfirmedDisk
    if (-not (Test-Path -LiteralPath $p.sevenZip)) { throw (T "Thiếu 7-Zip đi kèm app: $($p.sevenZip)" "The bundled 7-Zip is missing: $($p.sevenZip)") }

    Set-Status (T 'Đọc file ISO' 'Reading the ISO file') 5
    $listing = & $p.sevenZip l -slt $p.iso
    if ($LASTEXITCODE -ne 0) { throw (T "Không đọc được file ISO (7-Zip lỗi $LASTEXITCODE). File có thể bị hỏng, hãy tải lại." "Could not read the ISO (7-Zip error $LASTEXITCODE). The file may be damaged, download it again.") }
    $plan = Get-IsoPlan -Listing $listing
    if ($plan.Files -lt 50) { throw (T 'File ISO trống hoặc không phải bộ cài Ubuntu.' 'The ISO is empty or not an Ubuntu installer.') }
    if ($plan.Big.Count) { throw (T "File quá lớn cho USB FAT32 (giới hạn 4 GB): $($plan.Big -join ', ')" "Files too large for a FAT32 USB (4 GB limit): $($plan.Big -join ', ')") }
    $payloadBytes = [long]0
    Get-ChildItem -LiteralPath $p.payload -Recurse -File -Force | ForEach-Object { $payloadBytes += $_.Length }

    $disk = Get-ConfirmedDisk
    $size = Get-UsbPartitionSize -DiskSize $disk.Size -NeedBytes ($plan.Bytes + $payloadBytes)
    $used = @{}
    if ($p.iso -match '^([A-Za-z]):') {
        $on = Get-Partition -DriveLetter $Matches[1] -ErrorAction SilentlyContinue
        if ($on) { $used['ISO file'] = [int]$on.DiskNumber }
    }
    Assert-NotOnDisk -DiskNumber $disk.Number -Used $used

    Set-Status (T 'Xoá và định dạng USB' 'Erasing and formatting the USB') 10
    $disk = Get-ConfirmedDisk
    if ("$($disk.PartitionStyle)" -ne 'RAW') { Clear-Disk -Number $disk.Number -RemoveData -RemoveOEM -Confirm:$false }
    $wiped = $true
    $disk = Get-Disk -Number $disk.Number
    if ("$($disk.PartitionStyle)" -eq 'RAW') { Initialize-Disk -Number $disk.Number -PartitionStyle GPT }
    elseif ("$($disk.PartitionStyle)" -ne 'GPT') { Set-Disk -Number $disk.Number -PartitionStyle GPT }
    $part = New-Partition -DiskNumber $disk.Number -Size $size -AssignDriveLetter
    $null = $part | Format-Volume -FileSystem FAT32 -NewFileSystemLabel 'ONEUSB' -Confirm:$false
    $part = Get-Partition -DiskNumber $disk.Number -PartitionNumber $part.PartitionNumber
    if (-not $part.DriveLetter) { throw (T 'Windows không gán ký tự ổ cho USB vừa định dạng.' 'Windows did not assign a drive letter to the new USB partition.') }
    $letter = $part.DriveLetter
    $usb = "${letter}:"

    # Giai nen ISO, tien do tinh theo dung luong da ghi len USB.
    Set-Status (T 'Chép Ubuntu lên USB' 'Copying Ubuntu to the USB') 12
    $start = (Get-Volume -DriveLetter $letter).SizeRemaining
    $proc = Start-Process -FilePath $p.sevenZip -ArgumentList @('x', "`"$($p.iso)`"", "-o$usb\", '-x![BOOT]', '-y', '-bso0', '-bsp0') -NoNewWindow -PassThru
    while (-not $proc.HasExited) {
        Start-Sleep -Seconds 2
        $done = $start - (Get-Volume -DriveLetter $letter).SizeRemaining
        $pct = [int](12 + 76 * [math]::Min(1, $done / [math]::Max(1, $plan.Bytes)))
        Set-Status (T "Chép Ubuntu lên USB ($([math]::Round($done / 1GB, 1))/$([math]::Round($plan.Bytes / 1GB, 1)) GB)" "Copying Ubuntu to the USB ($([math]::Round($done / 1GB, 1))/$([math]::Round($plan.Bytes / 1GB, 1)) GB)") $pct
    }
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) { throw (T "Chép ISO lên USB lỗi (7-Zip $($proc.ExitCode))." "Copying the ISO to the USB failed (7-Zip $($proc.ExitCode)).") }

    Set-Status (T 'Chép cấu hình cài tự động' 'Copying the auto-install settings') 90
    Copy-Item -LiteralPath "$($p.payload)\autoinstall.yaml" "$usb\autoinstall.yaml" -Force
    Copy-Item -LiteralPath "$($p.payload)\HUONG-DAN.txt" "$usb\HUONG-DAN.txt" -Force
    Copy-Item -LiteralPath "$($p.payload)\oneusb" "$usb\" -Recurse -Force

    Set-Status (T 'Kiểm tra USB sau khi ghi' 'Checking the USB after writing') 95
    $onUsb = @(Get-ChildItem "$usb\" -Recurse -File -Force | Where-Object { $_.FullName -notmatch '\\(oneusb\\|autoinstall\.yaml$|HUONG-DAN\.txt$|System Volume Information\\)' })
    $bytes = [long]0; foreach ($f in $onUsb) { $bytes += $f.Length }
    if ($onUsb.Count -ne $plan.Files -or $bytes -ne $plan.Bytes) {
        throw (T "USB thiếu file so với ISO ($($onUsb.Count)/$($plan.Files) file). USB có thể bị lỗi, hãy chạy lại hoặc dùng Khôi phục USB." "The USB is missing files compared with the ISO ($($onUsb.Count)/$($plan.Files) files). The USB may be faulty, run again or use Restore USB.")
    }
    foreach ($must in 'EFI\boot\bootx64.efi', 'boot\grub\grub.cfg', 'casper', 'autoinstall.yaml', 'oneusb\firstboot.sh', 'oneusb\config.env') {
        if (-not (Test-Path -LiteralPath "$usb\$must")) { throw (T "Sau khi chép, USB thiếu $must." "After copying, $must is missing on the USB.") }
    }
    Write-VolumeCache -DriveLetter $letter
    Set-Status (T "Xong. USB là ổ $usb" "Done. The USB is drive $usb") 100 $true
} catch {
    $note = if ($wiped) { T 'USB đã bị xoá và đang dở dang, hãy chạy lại.' 'The USB was erased and is incomplete, run it again.' } else { T 'Chưa có gì bị xoá.' 'Nothing was erased.' }
    Set-Status $note 0 $true "$_"
}
