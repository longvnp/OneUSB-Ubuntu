# Moi cau hien cho nguoi dung trong script tao/sua USB phai co ca tieng Viet va tieng Anh (T 'vi' 'en').
$scripts = 'write-usb.ps1', 'repair-usb.ps1' | ForEach-Object { Join-Path $PSScriptRoot "..\..\scripts\host\$_" }
$viChars = '[ạ-ỹàáâãèéêìíòóôõùúýăđĩũơưÀ-ỹĐ]'
Describe 'Thong bao song ngu' {
    foreach ($s in $scripts) {
        It "$([IO.Path]::GetFileName($s)): dong nao co tieng Viet cung nam trong T" {
            $bad = Get-Content $s -Encoding UTF8 | Where-Object { $_ -cmatch $viChars -and $_ -notmatch '^\s*#' -and $_ -notmatch "\bT ['`"]" }
            $bad | Should BeNullOrEmpty
        }
        It "$([IO.Path]::GetFileName($s)): co ham T chon theo p.lang" {
            (Get-Content $s -Raw -Encoding UTF8) | Should Match 'function T\(\[string\]\$vi, \[string\]\$en\)'
        }
    }
    It 'Get-VolumeRetry goi Get-Volume, khong tu goi chinh no' {
        $src = Get-Content $scripts[1] -Raw -Encoding UTF8
        $body = $src.Substring($src.IndexOf('function Get-VolumeRetry')); $body = $body.Substring(0, $body.IndexOf("`n}") )
        $body | Should Not Match '\$v = Get-VolumeRetry'
        $body | Should Match 'Get-Volume -DriveLetter'
    }
}
