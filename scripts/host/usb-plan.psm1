# Cac quyet dinh cho viec ghi USB Ubuntu. Khong ham nao o day ghi hay xoa gi.
function Get-UsbPartitionSize {
    param([long]$DiskSize, [long]$NeedBytes)
    # Windows khong format FAT32 lon hon 32 GB.
    $size = [long][math]::Min([double]($DiskSize - 64MB), [double]31GB)
    if ($size -lt $NeedBytes + 256MB) { throw ('USB is too small: need {0:N1} GB, usable {1:N1} GB.' -f (($NeedBytes + 256MB) / 1GB), ($size / 1GB)) }
    $size
}
function Resolve-UsbDisk {
    param([object[]]$Drives, [string]$Serial, [long]$Size)
    if ([string]::IsNullOrWhiteSpace($Serial)) { throw 'USB serial is empty, refusing to continue.' }
    $hit = @($Drives | Where-Object { $_.InterfaceType -eq 'USB' -and "$($_.SerialNumber)".Trim() -eq $Serial.Trim() })
    if ($hit.Count -ne 1) { throw "Expected exactly 1 USB disk with serial $Serial, found $($hit.Count)." }
    if ([long]$hit[0].Size -ne $Size) { throw "The USB with serial $Serial has a different size than the one that was confirmed." }
    if ([long]$hit[0].Size -gt 256GB) { throw "USB disk $Serial is larger than 256 GB. It looks like an external hard drive, refusing to erase it." }
    [int]$hit[0].Index
}
function Assert-NotOnDisk {
    param([int]$DiskNumber, [hashtable]$Used)
    foreach ($k in $Used.Keys) {
        if ($Used[$k] -eq $DiskNumber) { throw "The $k is stored on the USB that would be erased. Move it to another drive first." }
    }
}
# Doc danh sach file trong ISO (7z l -slt), bo thu muc [BOOT] (anh khoi dong cu, khong can tren USB FAT32).
# Tra ve so file, tong dung luong, file qua lon cho FAT32 (>= 4 GB).
function Get-IsoPlan {
    param([string[]]$Listing)
    $items = New-Object System.Collections.ArrayList
    $cur = $null; $inItems = $false
    foreach ($l in $Listing) {
        if ($l -eq '----------') { $inItems = $true; continue }
        if (-not $inItems) { continue }
        if ($l -match '^Path = (.*)$') { $cur = @{ Path = $Matches[1]; Folder = ''; Size = [long]0 }; [void]$items.Add($cur) }
        elseif ($cur -and $l -match '^Folder = ([+-])$') { $cur.Folder = $Matches[1] }
        elseif ($cur -and $l -match '^Size = (\d+)$') { $cur.Size = [long]$Matches[1] }
    }
    $files = @($items | Where-Object { $_.Folder -eq '-' -and $_.Path -notmatch '^\[BOOT\]' })
    $bytes = [long]0; foreach ($f in $files) { $bytes += $f.Size }
    [pscustomobject]@{ Files = $files.Count; Bytes = $bytes; Big = @($files | Where-Object { $_.Size -ge 4GB - 1 } | ForEach-Object { $_.Path }) }
}
Export-ModuleMember -Function Assert-NotOnDisk, Get-UsbPartitionSize, Resolve-UsbDisk, Get-IsoPlan
