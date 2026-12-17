function Assert-SafeUsbTarget {
    param($Disk, [string]$ExpectedSerial)
    if ($null -eq $Disk) { throw 'USB is no longer connected.' }
    if ([string]::IsNullOrWhiteSpace($ExpectedSerial)) { throw 'Expected serial is empty, refusing to continue.' }
    if ("$($Disk.BusType)" -ne 'USB') { throw "Disk bus is $($Disk.BusType), not USB." }
    if ($Disk.IsBoot -or $Disk.IsSystem) { throw 'Disk is a boot or system disk.' }
    if ("$($Disk.SerialNumber)".Trim() -ne $ExpectedSerial.Trim()) { throw 'Disk serial changed since it was confirmed.' }
}
Export-ModuleMember -Function Assert-SafeUsbTarget
