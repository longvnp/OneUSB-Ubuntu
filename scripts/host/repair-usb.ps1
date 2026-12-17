#Requires -RunAsAdministrator
# Kiem tra / sua loi / go khoa ghi / khoi phuc USB. Nhan tham so qua file JSON:
#   { action: check|fix|unlock|format, serial, size, status }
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
function Get-ConfirmedDisk {
    $n = Resolve-UsbDisk -Drives @(Get-CimInstance Win32_DiskDrive) -Serial $p.serial -Size ([long]$p.size)
    $d = Get-Disk -Number $n
    $check = [pscustomobject]@{ BusType = $d.BusType; IsBoot = $d.IsBoot; IsSystem = $d.IsSystem; SerialNumber = $p.serial }
    Assert-SafeUsbTarget -Disk $check -ExpectedSerial $p.serial
    $d
}
function Get-UsbLetters($disk) {
    @(Get-Partition -DiskNumber $disk.Number -ErrorAction SilentlyContinue | Where-Object DriveLetter | ForEach-Object { [string]$_.DriveLetter })
}
# Mot so dau doc the tam mat o dia vai giay khi the dang loi, nen thu lai truoc khi bao loi.
function Get-VolumeRetry([string]$letter) {
    for ($i = 0; $i -lt 5; $i++) {
        $v = Get-Volume -DriveLetter $letter -ErrorAction SilentlyContinue
        if ($v) { return $v }
        Start-Sleep -Seconds 2
    }
    throw (T "Ổ ${letter}: không đọc được, có thể thẻ đang lỗi nặng hoặc vừa bị rút ra." "Drive ${letter}: cannot be read; the card may be badly damaged or was just removed.")
}
function Test-Volume([string]$letter, [string]$mode) {
    # Tra ve chuoi ket qua cua Repair-Volume; mode: Scan (chi doc) hoac Fix (sua).
    if ($mode -eq 'Fix') { "$(Repair-Volume -DriveLetter $letter -OfflineScanAndFix)" } else { "$(Repair-Volume -DriveLetter $letter -Scan)" }
}
$results = @{
    NoErrorsFound = (T 'không có lỗi' 'no errors')
    ErrorsFixed = (T 'đã sửa xong lỗi' 'errors fixed')
    ErrorsFoundNeedOfflineRepair = (T 'có lỗi, cần bấm "Sửa lỗi ổ"' 'errors found, press "Fix drive errors"')
    ScanNeeded = (T 'cần quét thêm' 'needs another scan')
    ErrorsFound = (T 'có lỗi' 'errors found')
}
function Say-Result([string]$r) { if ($results.ContainsKey($r)) { $results[$r] } else { $r } }

$wiped = $false
try {
    Set-Status (T 'Kiểm tra USB' 'Checking the USB') 5
    $disk = Get-ConfirmedDisk
    $lines = @()
    switch ($p.action) {
        'check' {
            $lines += T "USB: $($disk.FriendlyName), $([math]::Round($disk.Size / 1GB, 1)) GB, kiểu phân vùng $($disk.PartitionStyle)" "USB: $($disk.FriendlyName), $([math]::Round($disk.Size / 1GB, 1)) GB, partition style $($disk.PartitionStyle)"
            $lines += T "Sức khoẻ ổ: $($disk.HealthStatus), trạng thái: $($disk.OperationalStatus)" "Health: $($disk.HealthStatus), status: $($disk.OperationalStatus)"
            if ($disk.IsReadOnly) { $lines += T 'CẢNH BÁO: USB đang ở chế độ chỉ đọc, hãy bấm "Gỡ khoá ghi".' 'WARNING: the USB is read-only, press "Remove write lock".' }
            if ($disk.IsOffline) { $lines += T 'CẢNH BÁO: USB đang bị tắt (offline), hãy bấm "Gỡ khoá ghi".' 'WARNING: the USB is offline, press "Remove write lock".' }
            $letters = Get-UsbLetters $disk
            if (-not $letters) { $lines += T 'USB không có ổ nào hiện lên (chưa có chữ ổ đĩa). Nếu USB cũ hỏng cấu trúc, dùng "Khôi phục về bình thường".' 'The USB shows no drive (no drive letter). If its layout is damaged, use "Restore to normal".' }
            foreach ($l in $letters) {
                Set-Status (T "Quét ổ ${l}: (chỉ đọc)" "Scanning drive ${l}: (read-only)") 40
                $v = Get-VolumeRetry $l
                $scan = Say-Result (Test-Volume $l 'Scan')
                $lines += T "Ổ ${l}: tên '$($v.FileSystemLabel)', $($v.FileSystem), còn trống $([math]::Round($v.SizeRemaining / 1GB, 1)) GB, quét: $scan" "Drive ${l}: label '$($v.FileSystemLabel)', $($v.FileSystem), $([math]::Round($v.SizeRemaining / 1GB, 1)) GB free, scan: $scan"
                if ($v.FileSystemLabel -in 'ONEUSB', 'CAIMAY') {
                    # USB tao boi ban cu co nhan CAIMAY va thu muc CaiMay.
                    $dir = if ($v.FileSystemLabel -eq 'CAIMAY') { 'CaiMay' } else { 'OneUSB' }
                    $need = 'efi\boot\bootx64.efi', 'sources\boot.wim', 'autounattend.xml', ('sources\$OEM$\$1\' + $dir + '\run.ps1')
                    $miss = @($need | Where-Object { -not (Test-Path -LiteralPath "${l}:\$_") })
                    $lines += if ($miss) { T "Bộ cài thiếu file: $($miss -join ', '). Hãy tạo lại USB." "The installer is missing: $($miss -join ', '). Create the USB again." } else { T 'Bộ cài đủ file khởi động và cấu hình.' 'The installer has all boot and setup files.' }
                }
            }
        }
        'fix' {
            $letters = Get-UsbLetters $disk
            if (-not $letters) { throw (T 'USB không có ổ nào để sửa. Hãy thử "Khôi phục về bình thường".' 'The USB has no drive to fix. Try "Restore to normal".') }
            foreach ($l in $letters) {
                Set-Status (T "Đang sửa ổ ${l}: (giữ nguyên dữ liệu)" "Fixing drive ${l}: (data is kept)") 40
                $fixed = Say-Result (Test-Volume $l 'Fix')
                $lines += T "Ổ ${l}: $fixed" "Drive ${l}: $fixed"
            }
        }
        'unlock' {
            Set-Status (T 'Gỡ khoá ghi' 'Removing the write lock') 40
            if ($disk.IsOffline) { Set-Disk -Number $disk.Number -IsOffline $false }
            if ($disk.IsReadOnly) { Set-Disk -Number $disk.Number -IsReadOnly $false }
            foreach ($part in Get-Partition -DiskNumber $disk.Number -ErrorAction SilentlyContinue) {
                if ($part.IsReadOnly) { Set-Partition -DiskNumber $disk.Number -PartitionNumber $part.PartitionNumber -IsReadOnly $false }
            }
            $after = Get-Disk -Number $disk.Number
            if ($after.IsReadOnly -or $after.IsOffline) { throw (T 'Vẫn chưa gỡ được. Nếu USB có công tắc khoá nhỏ ở thân, hãy gạt công tắc, hoặc USB đã hỏng phần cứng.' 'Still locked. If the USB has a small lock switch, slide it; otherwise the hardware may be faulty.') }
            $lines += T 'USB đã ở chế độ ghi bình thường.' 'The USB is writable again.'
        }
        'format' {
            Set-Status (T 'Xoá và định dạng lại USB' 'Erasing and reformatting the USB') 30
            $disk = Get-ConfirmedDisk
            if ("$($disk.PartitionStyle)" -ne 'RAW') { Clear-Disk -Number $disk.Number -RemoveData -RemoveOEM -Confirm:$false }
            $wiped = $true
            $disk = Get-Disk -Number $disk.Number
            if ("$($disk.PartitionStyle)" -eq 'RAW') { Initialize-Disk -Number $disk.Number -PartitionStyle MBR }
            $part = New-Partition -DiskNumber $disk.Number -UseMaximumSize -AssignDriveLetter
            $null = $part | Format-Volume -FileSystem exFAT -NewFileSystemLabel 'USB' -Confirm:$false
            $part = Get-Partition -DiskNumber $disk.Number -PartitionNumber $part.PartitionNumber
            $lines += T "Đã định dạng lại thành một ổ ($($part.DriveLetter):), dùng hết $([math]::Round($part.Size / 1GB, 1)) GB, kiểu exFAT." "Reformatted as one drive ($($part.DriveLetter):) using all $([math]::Round($part.Size / 1GB, 1)) GB, exFAT."
        }
        default { throw "Unknown action: $($p.action)" }
    }
    Set-Status ($lines -join "`n") 100 $true
} catch {
    $note = if ($wiped) { T 'USB đã bị xoá và đang dở dang, hãy chạy lại.' 'The USB was erased and is incomplete, run it again.' } else { T 'Chưa có gì bị thay đổi.' 'Nothing was changed.' }
    Set-Status $note 0 $true "$_"
}
