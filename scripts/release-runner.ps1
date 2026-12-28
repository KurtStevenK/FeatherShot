# Builds and signs one Windows release on this PC, for the GitHub workflow "Build & Release".
#
#   1. push the release tag (v1.2.3)
#   2. powershell -ExecutionPolicy Bypass -File scripts\release-runner.ps1
#
# It registers a GitHub Actions runner that takes one job and then unregisters itself, so no
# runner stays online between releases. release-runner-guard.ps1 refuses every job that is not
# the release workflow on a v* tag. Runs as the current user, who holds the signing key.
# Needs: gh (signed in as repo admin), Git for Windows, choco, the signing certificate.
param([string]$RunnerDir = "T:\actions-runner-feathershot")

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$repo = "KurtStevenK/FeatherShot"
$subject = "Kurt Steven Kainzmayer $([char]0x2013) Kainzmayer Technologies"

$cert = Get-ChildItem Cert:\CurrentUser\My, Cert:\LocalMachine\My | Where-Object {
    $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date) -and $_.GetNameInfo("SimpleName", $false) -eq $subject -and
    $_.EnhancedKeyUsageList.ObjectId -contains "1.3.6.1.5.5.7.3.3" }
if (-not $cert) { throw "The signing certificate '$subject' is not on this PC." }

# 'shell: bash' must find Git Bash, not the WSL bash in System32.
$gitBin = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) "bin"
if (-not (Test-Path "$gitBin\bash.exe")) { throw "Git Bash not found in $gitBin" }
$env:Path = "$gitBin;$env:Path"
$env:KAINZMAYER_SIGN_THUMBPRINT = $null

if (Test-Path "$RunnerDir\.runner") { throw "$RunnerDir is already registered. Is another release running? If not, remove it with config.cmd remove." }

# The runner program, from GitHub's own releases, checked against the published SHA-256.
$release = gh api repos/actions/runner/releases/latest | ConvertFrom-Json
if ($LASTEXITCODE) { throw "gh could not read the runner release." }
$version = $release.tag_name.TrimStart("v")
$asset = $release.assets | Where-Object name -eq "actions-runner-win-x64-$version.zip"
$marker = "$RunnerDir\.version-$version"
if (-not (Test-Path $marker)) {
    if (-not $asset.digest) { throw "GitHub lists no SHA-256 for the runner $version." }
    New-Item -ItemType Directory -Force $RunnerDir | Out-Null
    $zip = Join-Path $RunnerDir $asset.name
    Write-Host "Downloading $($asset.browser_download_url)"
    Invoke-WebRequest $asset.browser_download_url -OutFile $zip -UseBasicParsing
    if ("sha256:" + (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne $asset.digest) {
        Remove-Item $zip; throw "The runner download does not match its published SHA-256."
    }
    Expand-Archive $zip $RunnerDir -Force
    Remove-Item $zip
    New-Item -ItemType File $marker | Out-Null
}
Copy-Item "$PSScriptRoot\release-runner-guard.ps1" $RunnerDir -Force
$env:ACTIONS_RUNNER_HOOK_JOB_STARTED = "$RunnerDir\release-runner-guard.ps1"

Push-Location $RunnerDir
try {
    $token = gh api -X POST "repos/$repo/actions/runners/registration-token" -q .token
    if ($LASTEXITCODE) { throw "gh could not get a runner token. Is it signed in as repo admin?" }
    & .\config.cmd --unattended --ephemeral --disableupdate --url "https://github.com/$repo" --token $token `
        --name "feathershot-signing-$env:COMPUTERNAME" --labels feathershot-signing --work _work --replace
    if ($LASTEXITCODE) { throw "Registering the runner failed." }
    Write-Host "Waiting for the Windows release job. Ctrl+C stops the runner." -ForegroundColor Green
    & .\run.cmd
} finally {
    # Ephemeral runners unregister after their job; this covers Ctrl+C and a refused job.
    if (Test-Path "$RunnerDir\.runner") {
        $token = gh api -X POST "repos/$repo/actions/runners/remove-token" -q .token
        & .\config.cmd remove --token $token
    }
    Pop-Location
}
