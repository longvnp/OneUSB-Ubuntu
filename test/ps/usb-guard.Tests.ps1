Import-Module (Join-Path $PSScriptRoot '..\..\scripts\host\usb-guard.psm1') -Force
function New-Disk($bus='USB', $boot=$false, $sys=$false, $serial='ABC123') {
    [pscustomobject]@{ BusType=$bus; IsBoot=$boot; IsSystem=$sys; SerialNumber=$serial }
}
Describe 'Assert-SafeUsbTarget' {
    It 'cho qua USB dung serial' { { Assert-SafeUsbTarget -Disk (New-Disk) -ExpectedSerial 'ABC123' } | Should Not Throw }
    It 'chan o NVMe' { { Assert-SafeUsbTarget -Disk (New-Disk 'NVMe') -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan o SATA' { { Assert-SafeUsbTarget -Disk (New-Disk 'SATA') -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan o boot' { { Assert-SafeUsbTarget -Disk (New-Disk 'USB' $true) -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan o system' { { Assert-SafeUsbTarget -Disk (New-Disk 'USB' $false $true) -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan khi USB bi doi giua chung' { { Assert-SafeUsbTarget -Disk (New-Disk 'USB' $false $false 'KHAC') -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan khi USB bi rut' { { Assert-SafeUsbTarget -Disk $null -ExpectedSerial 'ABC123' } | Should Throw }
    It 'chan khi serial mong doi rong' { { Assert-SafeUsbTarget -Disk (New-Disk 'USB' $false $false '') -ExpectedSerial '' } | Should Throw }
}
