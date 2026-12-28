# Runs on the signing PC before the first step of every job (ACTIONS_RUNNER_HOOK_JOB_STARTED).
# The repo is public, so a pull request could ask for this runner. Only the release workflow,
# started by pushing a v* tag, may run here. GitHub sets these variables; a workflow cannot.
# -Test reports the decision and stops nothing.
param([switch]$Test)

$repo = "KurtStevenK/FeatherShot"
$allowed = $env:GITHUB_REPOSITORY -eq $repo -and
    $env:GITHUB_EVENT_NAME -eq "push" -and
    $env:GITHUB_REF -like "refs/tags/v*" -and
    $env:GITHUB_WORKFLOW_REF -eq "$repo/.github/workflows/build-release.yml@$($env:GITHUB_REF)"

$what = "$($env:GITHUB_WORKFLOW_REF) ($($env:GITHUB_EVENT_NAME), by $($env:GITHUB_ACTOR))"
if ($allowed) { Write-Host "Release guard: allowed $what"; exit 0 }

Write-Host "Release guard: REFUSED $what"
if ($Test) { exit 1 }
# A failing hook is not enough: steps marked 'if: always()' would still run. Stop this runner.
$bin = Join-Path $PSScriptRoot "bin"
Get-Process Runner.Listener, Runner.Worker -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($bin, [StringComparison]::OrdinalIgnoreCase) } |
    Stop-Process -Force
exit 1
