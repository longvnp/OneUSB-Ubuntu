$path = Join-Path $PSScriptRoot '..\..\scripts\host\write-usb.ps1'
$src = Get-Content $path -Raw -Encoding UTF8
Describe 'write-usb.ps1' {
    It 'khong co loi cu phap' {
        $err = $null; [void][Management.Automation.Language.Parser]::ParseFile((Resolve-Path $path), [ref]$null, [ref]$err)
        $err.Count | Should Be 0
    }
    It 'chi xoa dia mot lan, ngay sau khi xac nhan lai dung USB' {
        ([regex]::Matches($src, 'Clear-Disk')).Count | Should Be 1
        $i = $src.IndexOf('Clear-Disk'); $before = $src.Substring(0, $i)
        $before.Substring($before.LastIndexOf('Set-Status')) | Should Match 'Get-ConfirmedDisk'
    }
    It 'kiem tra ISO va dung luong truoc khi xoa USB' {
        $i = $src.IndexOf('Clear-Disk')
        $src.IndexOf('Get-IsoPlan') | Should BeLessThan $i
        $src.IndexOf('Get-UsbPartitionSize') | Should BeLessThan $i
        $src.IndexOf('Assert-NotOnDisk') | Should BeLessThan $i
    }
    It 'khong dung diskpart, bo [BOOT] khi giai nen, nhan USB la ONEUSB' {
        $src | Should Not Match 'diskpart'
        $src | Should Match "'-x!\[BOOT\]'"
        $src | Should Match "NewFileSystemLabel 'ONEUSB'"
    }
    It 'chep autoinstall.yaml va thu muc oneusb, kiem tra lai sau khi ghi' {
        $src | Should Match 'autoinstall\.yaml'
        $src | Should Match "oneusb\\firstboot\.sh"
    }
}
