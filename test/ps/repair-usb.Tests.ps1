# Doc cay cu phap cua repair-usb.ps1 (khong chay no) de khoa cac dieu kien an toan.
$path = Join-Path $PSScriptRoot '..\..\scripts\host\repair-usb.ps1'
$ast = [Management.Automation.Language.Parser]::ParseFile((Resolve-Path $path), [ref]$null, [ref]$null)
function Calls($name) { @($ast.FindAll({ param($n) $n -is [Management.Automation.Language.CommandAst] -and $n.GetCommandName() -eq $name }, $true)) }
Describe 'repair-usb.ps1' {
    It 'chi co mot lenh xoa dia, nam trong nhanh format va khong xoa o RAW' {
        $clear = Calls 'Clear-Disk'
        $clear.Count | Should Be 1
        $ast.Extent.Text | Should Match "-ne 'RAW'\) \{ Clear-Disk"
        $fmt = $ast.Extent.Text.IndexOf("'format' {")
        $fmt | Should BeGreaterThan 0
        $clear[0].Extent.StartOffset | Should BeGreaterThan $fmt
    }
    It 'kiem tra USB truoc moi viec va kiem lai ngay truoc khi xoa' {
        $first = (Calls 'Get-ConfirmedDisk' | Select-Object -First 1).Extent.StartOffset
        $first | Should BeLessThan $ast.Extent.Text.IndexOf("switch (`$p.action)")
        $calls = Calls 'Get-ConfirmedDisk'
        $calls.Count | Should Be 2
        $clear = (Calls 'Clear-Disk')[0].Extent.StartOffset
        $between = $ast.Extent.Text.Substring($calls[1].Extent.EndOffset, $clear - $calls[1].Extent.EndOffset)
        ($between -split "`n").Count | Should BeLessThan 4
    }
    It 'chi dung 4 viec va khong dung diskpart' {
        foreach ($a in 'check', 'fix', 'unlock', 'format') { $ast.Extent.Text | Should Match "'$a' \{" }
        (Calls 'diskpart').Count | Should Be 0
    }
    It 'viec kiem tra chi quet, khong sua' {
        $text = $ast.Extent.Text
        $chk = $text.IndexOf("'check' {"); $fix = $text.IndexOf("'fix' {")
        $text.Substring($chk, $fix - $chk) | Should Not Match 'OfflineScanAndFix|Set-Disk|Format-Volume|Clear-Disk'
    }
}
Describe 'repair-usb.ps1 cu phap' {
    It 'khong co loi cu phap (script loi cu phap se chet im lang luc chay voi quyen admin)' {
        $errs = $null
        [void][Management.Automation.Language.Parser]::ParseFile((Resolve-Path $path), [ref]$null, [ref]$errs)
        @($errs).Count | Should Be 0
    }
}
