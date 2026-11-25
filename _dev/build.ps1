$ErrorActionPreference = 'Stop'
$root = 'C:\Users\OFOQ\Desktop\888'
$dev = Join-Path $root '_dev'
$utf8 = New-Object System.Text.UTF8Encoding($true)

$head = [System.IO.File]::ReadAllText((Join-Path $dev 'head.html'), [System.Text.Encoding]::UTF8)
$css  = [System.IO.File]::ReadAllText((Join-Path $dev 'styles.css'), [System.Text.Encoding]::UTF8)
$body = [System.IO.File]::ReadAllText((Join-Path $dev 'body.html'), [System.Text.Encoding]::UTF8)
$three= [System.IO.File]::ReadAllText((Join-Path $dev 'three.min.js'), [System.Text.Encoding]::UTF8)
$app  = [System.IO.File]::ReadAllText((Join-Path $dev 'app.js'), [System.Text.Encoding]::UTF8)
$rep  = [System.IO.File]::ReadAllText((Join-Path $dev 'report.js'), [System.Text.Encoding]::UTF8)

$logoFile = Join-Path $dev 'logo.txt'
if (Test-Path $logoFile) {
  $logo = [System.IO.File]::ReadAllText($logoFile, [System.Text.Encoding]::UTF8).Trim()
} else {
  $orig = [System.IO.File]::ReadAllText((Join-Path $root 'index.html'), [System.Text.Encoding]::UTF8)
  $logo = [regex]::Match($orig, 'src="(data:image/[^"]+)"').Groups[1].Value
}
if (-not $logo) { throw 'logo not found' }
$body = $body.Replace('__LOGO__', $logo)

$out = $head + $css + "`n</style>`n</head>`n<body>`n" + $body + "`n<script>`n" + $three + "`n</script>`n<script>`n" + $app + "`n</script>`n<script>`n" + $rep + "`n</script>`n</body>`n</html>`n"
[System.IO.File]::WriteAllText((Join-Path $root 'index.html'), $out, $utf8)
"built: $((Get-Item (Join-Path $root 'index.html')).Length) bytes"
