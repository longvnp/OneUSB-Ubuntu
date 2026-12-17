Import-Module (Join-Path $PSScriptRoot '..\..\scripts\host\usb-plan.psm1') -Force
Describe 'Get-UsbPartitionSize' {
    It 'USB nho dung gan het o' { Get-UsbPartitionSize -DiskSize 16GB -NeedBytes 9GB | Should Be (16GB - 64MB) }
    It 'USB lon bi chan o 32GB vi FAT32' { Get-UsbPartitionSize -DiskSize 128GB -NeedBytes 9GB | Should Be 31GB }
    It 'thieu cho thi throw' { { Get-UsbPartitionSize -DiskSize 8GB -NeedBytes 9GB } | Should Throw 'too small' }
}
Describe 'Resolve-UsbDisk' {
    function D($index, $bus, $serial, $size) { [pscustomobject]@{ Index = $index; InterfaceType = $bus; SerialNumber = $serial; Size = $size } }
    $usb = D 3 'USB' ' ABC123 ' 16000000000
    It 'tim dung mot USB khop serial va dung luong' {
        Resolve-UsbDisk -Drives @((D 0 'SCSI' 'SYS' 1TB), $usb) -Serial 'ABC123' -Size 16000000000 | Should Be 3
    }
    It 'khong thay thi throw' { { Resolve-UsbDisk -Drives @($usb) -Serial 'ZZZ' -Size 16000000000 } | Should Throw }
    It 'trung serial hai o thi throw' { { Resolve-UsbDisk -Drives @($usb, (D 4 'USB' 'ABC123' 16000000000)) -Serial 'ABC123' -Size 16000000000 } | Should Throw }
    It 'dung luong lech thi throw' { { Resolve-UsbDisk -Drives @($usb) -Serial 'ABC123' -Size 32000000000 } | Should Throw }
    It 'o cung trong may trung serial van bi loai' { { Resolve-UsbDisk -Drives @((D 0 'SCSI' 'ABC123' 16000000000)) -Serial 'ABC123' -Size 16000000000 } | Should Throw }
    It 'serial rong thi throw' { { Resolve-UsbDisk -Drives @((D 3 'USB' '' 16000000000)) -Serial '' -Size 16000000000 } | Should Throw }
}
Describe 'Review fixes' {
    It 'o USB lon hon 256GB (o cung roi) bi tu choi' {
        $hdd = [pscustomobject]@{ Index = 3; InterfaceType = 'USB'; SerialNumber = 'HDD1'; Size = 2TB }
        { Resolve-UsbDisk -Drives @($hdd) -Serial 'HDD1' -Size 2TB } | Should Throw 'larger than 256 GB'
    }
    It 'ISO nam tren chinh USB sap xoa thi throw' {
        { Assert-NotOnDisk -DiskNumber 3 -Used @{ 'ISO file' = 3; 'work folder' = 0 } } | Should Throw 'ISO file'
    }
    It 'khong file nao tren USB thi qua' {
        { Assert-NotOnDisk -DiskNumber 3 -Used @{ 'ISO file' = 1; 'work folder' = 0 } } | Should Not Throw
    }
}
Describe 'Get-IsoPlan' {
    $list = @('Path = D:\x.iso','Type = Iso','----------','Path = .disk','Folder = +','Size = ','','Path = casper\minimal.squashfs','Folder = -','Size = 3432136704','',
              'Path = [BOOT]\1-Boot-NoEmul.img','Folder = -','Size = 5000000','','Path = boot\grub\grub.cfg','Folder = -','Size = 1000')
    It 'dem file va dung luong, bo [BOOT] va thu muc' {
        $p = Get-IsoPlan -Listing $list
        $p.Files | Should Be 2
        $p.Bytes | Should Be 3432137704
        $p.Big.Count | Should Be 0
    }
    It 'bao file tu 4GB tro len' {
        $p = Get-IsoPlan -Listing ($list + @('','Path = casper\huge.squashfs','Folder = -','Size = 4294967296'))
        @($p.Big) | Should Be 'casper\huge.squashfs'
    }
}
