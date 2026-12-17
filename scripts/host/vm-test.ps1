#Requires -RunAsAdministrator
# Thu OneUSB Ubuntu tren may ao Hyper-V: tao "USB" ao (VHDX) giong het USB that, gan vao may ao, khoi dong.
# Sau do chup man hinh may ao moi 10 giay vao <Dir>\shots, va go phim theo file <Dir>\keys.txt (chi go phim vao may ao).
# Tao file <Dir>\stop de dung theo doi. Chi ghi vao thu muc $Dir moi tao.
param(
    [Parameter(Mandatory)][string]$Iso,
    [ValidateSet('desktop', 'server')][string]$Kind = 'desktop',
    [ValidateSet('24.04', '26.04')][string]$Series = '26.04',
    [string]$Dir = 'D:\OneUSB-UVM',
    [int]$Hours = 3
)
$ErrorActionPreference = 'Stop'
$name = "OneUSB-U-$Kind-$($Series -replace '\.', '')"
$Dir = Join-Path $Dir $name
$log = Join-Path $Dir 'vm-test.log'
if (Test-Path $Dir) { throw "$Dir already exists, refusing to touch it." }
if (Get-VM -Name $name -ErrorAction SilentlyContinue) { throw "A VM named $name already exists." }
New-Item -ItemType Directory "$Dir\shots" | Out-Null
Start-Transcript -Path $log | Out-Null
$7z = 'C:\Program Files\7-Zip\7z.exe'
try {
    node (Join-Path $PSScriptRoot 'make-payload.js') "$Dir\payload" $Kind $Series
    if ($LASTEXITCODE -ne 0) { throw 'make-payload.js failed.' }

    # "USB" ao: GPT, mot phan vung FAT32 nhan ONEUSB, giai nen ISO (bo [BOOT]) + payload, giong write-usb.ps1.
    $usbVhd = "$Dir\usb.vhdx"
    New-VHD -Path $usbVhd -SizeBytes 16GB -Dynamic | Out-Null
    $disk = Mount-VHD -Path $usbVhd -Passthru | Get-Disk
    try {
        if ("$($disk.BusType)" -ne 'File Backed Virtual' -or "$($disk.PartitionStyle)" -ne 'RAW') { throw "Disk $($disk.Number) is not the new test VHDX." }
        Initialize-Disk -Number $disk.Number -PartitionStyle GPT
        $part = New-Partition -DiskNumber $disk.Number -UseMaximumSize -AssignDriveLetter
        Format-Volume -Partition $part -FileSystem FAT32 -NewFileSystemLabel 'ONEUSB' -Confirm:$false | Out-Null
        $part = Get-Partition -DiskNumber $disk.Number -PartitionNumber $part.PartitionNumber
        $usb = "$($part.DriveLetter):"
        & $7z x $Iso "-o$usb\" '-x![BOOT]' -y -bso0 -bsp0
        if ($LASTEXITCODE -ne 0) { throw "7-Zip failed $LASTEXITCODE" }
        Copy-Item "$Dir\payload\autoinstall.yaml", "$Dir\payload\HUONG-DAN.txt" "$usb\" -Force
        Copy-Item "$Dir\payload\oneusb" "$usb\" -Recurse -Force
        # Doi sang loai phan vung EFI de firmware Hyper-V nhan ra (USB that duoc firmware doc nhu o di dong).
        Set-Partition -DiskNumber $disk.Number -PartitionNumber $part.PartitionNumber -GptType '{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}'
    } finally { Dismount-VHD -Path $usbVhd }

    New-VHD -Path "$Dir\target.vhdx" -SizeBytes 40GB -Dynamic | Out-Null
    $vm = New-VM -Name $name -Generation 2 -MemoryStartupBytes 6GB -Path $Dir -NoVHD -SwitchName 'Default Switch'
    Set-VM -VM $vm -ProcessorCount 4 -StaticMemory -CheckpointType Disabled -AutomaticCheckpointsEnabled $false
    Set-VMFirmware -VM $vm -EnableSecureBoot On -SecureBootTemplate MicrosoftUEFICertificateAuthority
    $usbDrive = Add-VMHardDiskDrive -VM $vm -Path $usbVhd -Passthru
    Add-VMHardDiskDrive -VM $vm -Path "$Dir\target.vhdx" | Out-Null
    Set-VMFirmware -VM $vm -FirstBootDevice $usbDrive
    Start-VM -VM $vm
    Write-Host "VM $name started."

    # Theo doi bang vm-watch.ps1 (tien trinh rieng, cung quyen admin, khong hoi UAC lan nua).
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ("-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $PSScriptRoot 'vm-watch.ps1')`" -Name $name -Root `"$(Split-Path $Dir)`" -Hours $Hours")
    Write-Host "Watcher started."
} catch { Write-Host "ERROR: $_"; throw }
finally { Stop-Transcript | Out-Null }
