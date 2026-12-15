$ErrorActionPreference = 'Stop'
# Builds ..\index.html from the sources in this folder. Run from anywhere:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\_dev\build.ps1
$dev  = $PSScriptRoot
$root = Split-Path $dev -Parent
$utf8 = New-Object System.Text.UTF8Encoding($true)
function Read-Src($name) { [System.IO.File]::ReadAllText((Join-Path $dev $name), [System.Text.Encoding]::UTF8) }

$head  = Read-Src 'head.html'
$css   = Read-Src 'styles.css'
$body  = Read-Src 'body.html'
$three = Read-Src 'three.min.js'
$eng   = Read-Src 'engine.js'
$v3    = Read-Src 'view3d.js'
$app   = Read-Src 'app.js'
$rep   = Read-Src 'report.js'

$logoFile = Join-Path $dev 'logo.txt'
if (Test-Path $logoFile) { $logo = [System.IO.File]::ReadAllText($logoFile, [System.Text.Encoding]::UTF8).Trim() }
else {
  $orig = [System.IO.File]::ReadAllText((Join-Path $root 'index.html'), [System.Text.Encoding]::UTF8)
  $logo = [regex]::Match($orig, 'src="(data:image/[^"]+)"').Groups[1].Value
}
if (-not $logo) { throw 'logo not found' }
$body = $body.Replace('__LOGO__', $logo)

$js = { param($s) "`n<script>`n" + $s + "`n</script>" }
$out = $head + $css + "`n</style>`n</head>`n<body>`n" + $body + (& $js $three) + (& $js $eng) + (& $js $v3) + (& $js $app) + (& $js $rep) + "`n</body>`n</html>`n"
[System.IO.File]::WriteAllText((Join-Path $root 'index.html'), $out, $utf8)
"built: $((Get-Item (Join-Path $root 'index.html')).Length) bytes"
