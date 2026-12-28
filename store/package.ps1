param([string]$Version, [switch]$VersionOnly)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot

function Check-Png($file, $width, $height, $opaque) {
    $bytes = [IO.File]::ReadAllBytes((Join-Path $root $file))
    $size = [BitConverter]::ToString($bytes, 16, 8).Replace('-', '')
    if ([BitConverter]::ToString($bytes, 0, 8) -ne '89-50-4E-47-0D-0A-1A-0A' -or $size -ne ('{0:X8}{1:X8}' -f $width,$height)) {
        throw "Invalid PNG or dimensions: $file"
    }
    if ($opaque -and ($bytes[24] -ne 8 -or $bytes[25] -ne 2)) { throw "Expected 24-bit RGB: $file" }
}

function Write-Package($name, $files) {
    $target = Join-Path $root $name
    $temporary = "$target.tmp-$([guid]::NewGuid())"
    $zip = [IO.Compression.ZipFile]::Open($temporary, 'Create')
    try {
        foreach ($file in $files) {
            $source = Join-Path $root $file
            $entry = $file -replace '^store/', ''
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $source, $entry) | Out-Null
        }
    } finally { $zip.Dispose() }
    $archive = [IO.Compression.ZipFile]::OpenRead($temporary)
    try {
        if ($archive.Entries.Count -ne $files.Count) { throw 'Unexpected archive size' }
        foreach ($file in $files) {
            $entry = $archive.GetEntry(($file -replace '^store/', ''))
            $stream = $entry.Open()
            try { $digest = (Get-FileHash -InputStream $stream).Hash } finally { $stream.Dispose() }
            if ($digest -ne (Get-FileHash -LiteralPath (Join-Path $root $file)).Hash) { throw "ZIP mismatch: $file" }
        }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $temporary -Destination $target -Force
    Write-Output "$name : $($files.Count) files, SHA256 $((Get-FileHash -LiteralPath $target).Hash)"
}

Push-Location -LiteralPath $root
try {
    $manifest = Get-Content manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.manifest_version -ne 3) { throw 'Invalid manifest' }
    if ($manifest.host_permissions -or $manifest.content_scripts) { throw 'Review new host access before packaging' }
    $files = @('manifest.json','LICENSE','index.html','home.css','home.js','home-settings.css','home-settings.js',
        'home-engines.js','assets/forest.webp','assets/dusk.svg',
        'library.html','quick.html','motion.css','style.css','buttons.css','quick.css',
        'ai.js','app.js','auto-tag.js','background.js','core.js','demo.js','dialogs.js','i18n.js','quick-overlay.js',
        'quick.js','shortcut.js','store.js','tools.js','tag-audit.js','ui.js','assets/icons.js','assets/pinyin-pro.js',
        'assets/16.png','assets/48.png','assets/128.png','assets/logo.svg','assets/sky.png',
        'assets/LUCIDE-LICENSE.txt','assets/PINYIN-PRO-LICENSE.txt','assets/SIMPLE-ICONS-LICENSE.md',
        'docs/privacy.html','docs/privacy.css','docs/site.css','docs/logo.svg')
    $files += Get-ChildItem assets/sites -File -Filter '*.png' | ForEach-Object { 'assets/sites/' + $_.Name }
    foreach ($locale in @('zh_CN','en')) {
        $file = "_locales/$locale/messages.json"
        $messages = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json
        if (!$messages.extensionName.message -or !$messages.description.message -or $messages.description.message.Length -gt 132 -or $messages.extensionName.message.Length -gt 75) { throw "Invalid locale: $locale" }
        $files += $file
    }
    foreach ($size in @(16,48,128)) { Check-Png "assets/$size.png" $size $size $false }
    foreach ($file in $files + @('docs/index.html','docs/site.js','store/mock-model.mjs')) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing: $file" }
        if ($file -match '\.m?js$') {
            & node --check $file
            if ($LASTEXITCODE -ne 0) { throw "Syntax error: $file" }
        }
        if ($file -match '\.(js|html|css)$') {
            $text = Get-Content -LiteralPath $file -Raw -Encoding UTF8
            if ($text -match '<script\b[^>]*\bsrc\s*=\s*[''"](?:https?:)?//|\beval\s*\(|\bnew\s+Function\s*\(|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[a-zA-Z0-9_-]{24,}') {
                throw "Review dynamic code, remote script or potential secret: $file"
            }
        }
    }
    $screens = @('01-library','02-tagging','03-search','04-labels','05-duplicates','06-home') | ForEach-Object { "docs/images/$_.png" }
    foreach ($screen in $screens) { Check-Png $screen 1280 800 $true }
    Check-Png 'store/small-440x280.png' 440 280 $true
    Check-Png 'store/marquee-1400x560.png' 1400 560 $true
    $materials = @('LICENSE','store/LISTING.zh-CN.md','store/LISTING.en.md','store/REVIEW.md','store/RELEASE.md',
        'store/mock-model.mjs','store/small-440x280.png','store/marquee-1400x560.png','assets/128.png',
        'docs/index.html','docs/site.js','docs/site.css','docs/privacy.html','docs/privacy.css','docs/logo.svg','docs/art.svg') + $screens
    & node store/version.mjs "--version=$Version" @files
    if ($LASTEXITCODE -ne 0) { throw 'Cannot prepare extension version' }
    if ($VersionOnly) { return }
    $manifest = Get-Content manifest.json -Raw -Encoding UTF8 | ConvertFrom-Json
    $package = "OpenTag-v$($manifest.version).zip"
    Write-Package $package $files
    Write-Package "OpenTag-store-v$($manifest.version).zip" $materials

    if ($Version -and $Version.Split('.').Length -eq 3) {
        $tag = "v$Version"
        $notes = "store/releases/$tag.md"
        if (!(Test-Path -LiteralPath $notes -PathType Leaf)) { throw "缺少发版说明：$notes" }
        $commit = git rev-parse HEAD
        if ($LASTEXITCODE -ne 0) { throw '无法读取发版提交' }
        $changes = git status --porcelain -- @files $notes
        if ($LASTEXITCODE -ne 0 -or $changes) { throw '请先提交并推送扩展源码、版本文件和发版说明，再打正式包' }
        $existing = gh release view $tag --json url --jq .url 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Output "跳过已发布版本：$existing"
            return
        }
        gh release create $tag $package --target $commit --title "OpenTag $tag" --notes-file $notes
        if ($LASTEXITCODE -ne 0) { throw "GitHub Release 发布失败：$tag" }
    }
} finally { Pop-Location }
