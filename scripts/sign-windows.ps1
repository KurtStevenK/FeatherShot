# Signs Windows programs (EXE, DLL, PYD, MSI, PS1) with a code-signing certificate of the Kainzmayer PKI.
# The PKI holds one code-signing certificate per organisation, so each project names its
# signer in the -Subject default below. FeatherShot signs as
# "Kurt Steven Kainzmayer – Kainzmayer Technologies" (the dash is an en dash, U+2013).
#
#   powershell -ExecutionPolicy Bypass -File scripts\sign-windows.ps1 path\to\file.exe [more files]
#   powershell -ExecutionPolicy Bypass -File scripts\sign-windows.ps1 -Check artifacts\lane-windows\*.exe
#
# How the certificate is found, in this order:
#   1. -Thumbprint <sha1>               explicit
#   2. $env:KAINZMAYER_SIGN_THUMBPRINT  set once per machine (user environment variable);
#      it applies to every project on the machine, so leave it unset when projects sign
#      as different organisations
#   3. automatic: the newest certificate in Cert:\CurrentUser\My or Cert:\LocalMachine\My
#      that has a private key, the Code Signing EKU (1.3.6.1.5.5.7.3.3), is issued by
#      "Kainzmayer Issuing CA ..." or "niiii Issuing CA ..." (any issuer with -AnyIssuer, for
#      test certs) and whose name (CN) equals -Subject. Selecting by name instead of by
#      thumbprint keeps the build working after the certificate is renewed.
#
# -Subject          the certificate name (CN) to sign as; "" accepts any name
# -Check            report the signature state of each file, sign nothing (exit 1 if any is unsigned)
# -Force            re-sign a file that already carries a valid signature from this certificate
# -AnyIssuer        accept a test certificate not issued by the Kainzmayer PKI
# -AllowUntrusted   do not fail when the chain is not trusted on this machine (test certs)
# -Description      the name shown in the UAC prompt (default: FeatherShot)
# -KeepVendorSigned leave a file alone when it already carries a valid signature from another
#                   certificate (a vendor's DLL); used by the electron-builder hook
#
# The timestamp (RFC 3161) keeps the signature valid after the certificate expires. The
# timestamp service only sees a hash of the file. Runs in Windows PowerShell 5.1 and pwsh 7.
[CmdletBinding()]
param(
    [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
    [string[]]$Path,
    [string]$Thumbprint,
    # The certificate's CN has an en dash; written as [char]0x2013 so the file reads the same
    # in Windows PowerShell 5.1, which takes a .ps1 without BOM as ANSI.
    [string]$Subject = "Kurt Steven Kainzmayer $([char]0x2013) Kainzmayer Technologies",
    [string]$Description = "FeatherShot",
    [string]$Url = "https://kainzmayer.xyz",
    [string[]]$TimestampServers = @(
        "http://timestamp.digicert.com",
        "http://timestamp.sectigo.com",
        "http://timestamp.globalsign.com/tsa/r6advanced1"
    ),
    [switch]$Check,
    [switch]$Force,
    [switch]$AnyIssuer,
    [switch]$AllowUntrusted,
    [switch]$KeepVendorSigned
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$CodeSigningEku = "1.3.6.1.5.5.7.3.3"
$ExpectedIssuer = "(Kainzmayer|niiii) Issuing CA"

function Find-SignTool {
    $found = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($found) { return $found.Source }
    $kits = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
    if (Test-Path $kits) {
        $arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
        $candidate = Get-ChildItem $kits -Directory | Where-Object Name -match '^\d+\.\d+' |
            Sort-Object { [version]$_.Name } -Descending |
            ForEach-Object { Join-Path $_.FullName "$arch\signtool.exe" } |
            Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($candidate) { return $candidate }
    }
    throw "signtool.exe is missing. Install the Windows SDK component 'Signing Tools for Desktop Apps':`n    winget install Microsoft.WindowsSDK.10.0.22621"
}

function Find-Certificate {
    if ($Thumbprint) { $wanted = $Thumbprint }
    elseif ($env:KAINZMAYER_SIGN_THUMBPRINT) { $wanted = $env:KAINZMAYER_SIGN_THUMBPRINT }
    else { $wanted = $null }

    $stores = @("Cert:\CurrentUser\My", "Cert:\LocalMachine\My")
    $all = foreach ($store in $stores) { Get-ChildItem $store -ErrorAction SilentlyContinue }

    if ($wanted) {
        $wanted = ($wanted -replace '[^0-9A-Fa-f]', '').ToUpperInvariant()
        $cert = $all | Where-Object Thumbprint -eq $wanted | Select-Object -First 1
        if (-not $cert) { throw "No certificate with thumbprint $wanted in CurrentUser\My or LocalMachine\My." }
        return $cert
    }

    $candidates = $all | Where-Object {
        $_.HasPrivateKey -and
        $_.NotAfter -gt (Get-Date) -and
        ($_.EnhancedKeyUsageList | Where-Object ObjectId -eq $CodeSigningEku) -and
        ($AnyIssuer -or $_.Issuer -match $ExpectedIssuer) -and
        (-not $Subject -or $_.GetNameInfo("SimpleName", $false) -eq $Subject)
    } | Sort-Object NotAfter -Descending
    $cert = $candidates | Select-Object -First 1
    if (-not $cert) {
        $named = if ($Subject) { ", the name '$Subject'" } else { "" }
        throw "No code-signing certificate found. Expected one in Cert:\CurrentUser\My with a private key, the Code Signing EKU$named and an issuer matching '$ExpectedIssuer'.`nSee docs\CODE-SIGNING.md, section 'Get the certificate'. For a local test certificate pass -AnyIssuer -Subject `"`"."
    }
    return $cert
}

# Runs a native program and returns its output lines. signtool writes to stderr in normal
# work, which Windows PowerShell 5.1 would turn into a terminating error under
# $ErrorActionPreference = "Stop"; the exit code is what counts here.
function Invoke-Native([string]$exe, [string[]]$arguments) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $lines = & $exe @arguments 2>&1 | ForEach-Object { "$_" }
        return ,@($lines)
    } finally {
        $ErrorActionPreference = $previous
    }
}

function Resolve-Files([string[]]$patterns) {
    $files = foreach ($pattern in $patterns) {
        $items = Get-Item $pattern -ErrorAction SilentlyContinue
        if (-not $items) { throw "Nothing matches $pattern" }
        $items | Where-Object { -not $_.PSIsContainer }
    }
    return $files | Select-Object -Unique
}

if (-not $Path) { throw "Give at least one file to sign. Example: scripts\sign-windows.ps1 artifacts\lane-windows\Lane.exe" }
$files = Resolve-Files $Path

if ($Check) {
    $unsigned = 0
    foreach ($file in $files) {
        $sig = Get-AuthenticodeSignature $file.FullName
        $signer = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { "-" }
        $stamp = if ($sig.TimeStamperCertificate) { "timestamped" } else { "no timestamp" }
        Write-Host ("{0,-14} {1,-14} {2}  [{3}]" -f $sig.Status, $stamp, $file.FullName, $signer)
        if ($sig.Status -ne "Valid") { $unsigned++ }
    }
    if ($unsigned) { Write-Host "$unsigned of $($files.Count) files are not validly signed." -ForegroundColor Yellow; exit 1 }
    Write-Host "All $($files.Count) files carry a valid signature." -ForegroundColor Green
    exit 0
}

$signtool = Find-SignTool
$cert = Find-Certificate
Write-Host "Signing with: $($cert.Subject)"
Write-Host "  issuer:     $($cert.Issuer)"
Write-Host "  thumbprint: $($cert.Thumbprint)  (valid until $($cert.NotAfter.ToString('yyyy-MM-dd')))"
Write-Host "  signtool:   $signtool"

$failed = @()
foreach ($file in $files) {
    $existing = Get-AuthenticodeSignature $file.FullName
    if (-not $Force -and $existing.Status -eq "Valid" -and $existing.SignerCertificate.Thumbprint -eq $cert.Thumbprint -and $existing.TimeStamperCertificate) {
        Write-Host "already signed  $($file.FullName)"
        continue
    }
    if ($KeepVendorSigned -and $existing.Status -eq "Valid" -and $existing.SignerCertificate.Thumbprint -ne $cert.Thumbprint) {
        Write-Host "vendor-signed   $($file.FullName)  [$($existing.SignerCertificate.Subject)]"
        continue
    }

    if ($file.Extension -in @(".ps1", ".psm1", ".psd1")) {
        $result = Set-AuthenticodeSignature -FilePath $file.FullName -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $TimestampServers[0] -IncludeChain All
        if ($result.Status -eq "Valid" -or ($AllowUntrusted -and $result.Status -eq "UnknownError")) {
            Write-Host "signed          $($file.FullName)"
        } else {
            Write-Host "FAILED          $($file.FullName): $($result.StatusMessage)" -ForegroundColor Red
            $failed += $file.FullName
        }
        continue
    }

    $ok = $false
    foreach ($tsa in $TimestampServers) {
        $output = Invoke-Native $signtool @("sign", "/q", "/fd", "SHA256", "/sha1", $cert.Thumbprint, "/tr", $tsa, "/td", "SHA256", "/d", $Description, "/du", $Url, $file.FullName)
        if ($LASTEXITCODE -eq 0) { $ok = $true; break }
        $output | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
        Write-Host "  signing with timestamp server $tsa failed, trying the next one" -ForegroundColor Yellow
    }
    if (-not $ok) { Write-Host "FAILED          $($file.FullName)" -ForegroundColor Red; $failed += $file.FullName; continue }

    $verifyOutput = Invoke-Native $signtool @("verify", "/q", "/pa", $file.FullName)
    if ($LASTEXITCODE -eq 0) {
        Write-Host "signed          $($file.FullName)"
    } elseif ($AllowUntrusted) {
        Write-Host "signed (chain not trusted on this machine)  $($file.FullName)" -ForegroundColor Yellow
    } else {
        $verifyOutput | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
        Write-Host "FAILED verify   $($file.FullName)  (is Kainzmayer Root CA G2 in Trusted Root Certification Authorities?)" -ForegroundColor Red
        $failed += $file.FullName
    }
}

if ($failed) { throw "Signing failed for $($failed.Count) file(s): $($failed -join ', ')" }
Write-Host "Signed $($files.Count) file(s)." -ForegroundColor Green
