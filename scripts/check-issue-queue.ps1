# Compares the issue queue of the open milestone with GitHub, and prints only the differences.
# The queue format, the messages and how to fix them: docs/agents/workflows/issue-queue.md
#
#   powershell.exe -NoProfile -File scripts/check-issue-queue.ps1
#
# Exit codes: 0 queue ok (warnings may come before it), 1 a difference in the queue, 2 could not check.
# Keep this file ASCII only: Windows PowerShell 5.1 reads a script without BOM as ANSI.

# Stop: after an unexpected failure the script must never reach "queue ok".
$ErrorActionPreference = 'Stop'

function Invoke-Gh([string[]]$Arguments) {
    # Continue here only: gh writes to stderr, which Windows PowerShell 5.1 treats as an error.
    $ErrorActionPreference = 'Continue'
    $output = @(& gh @Arguments 2>&1)
    $errorLines = $output | Where-Object { $_ -is [System.Management.Automation.ErrorRecord] }
    if ($LASTEXITCODE -ne 0) { throw "gh failed: $($errorLines -join ' ')" }

    $json = ($output | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
    # Assigned before returning, so that a JSON array comes out as its items.
    $parsed = $json | ConvertFrom-Json
    return $parsed
}

$exitCode = 0
$previousEncoding = [Console]::OutputEncoding
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    # gh writes UTF-8, and the issue bodies and the queue have accents.
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

    $milestones = @(Invoke-Gh 'api', 'repos/{owner}/{repo}/milestones?state=open&per_page=100')
    if ($milestones.Count -ne 1) { throw "expected exactly 1 open milestone, found $($milestones.Count)" }
    $milestone = $milestones[0]
    $milestoneName = "milestone `"$($milestone.title)`""

    $lines = @("$($milestone.description)" -split "`n" | ForEach-Object { $_.Trim() })
    $marker = [array]::IndexOf($lines, 'Queue:')
    if ($marker -lt 0) { throw "$milestoneName has no `"Queue:`" line" }
}
catch {
    Write-Output "error: $($_.Exception.Message)"
    $exitCode = 2
}
finally {
    [Console]::OutputEncoding = $previousEncoding
    Pop-Location
}
exit $exitCode
