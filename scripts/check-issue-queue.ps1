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

function Get-LabelNames($Issue) {
    $Issue.labels | ForEach-Object { $_.name }
}

# The open issues in the "Blocked by" relation of an issue.
function Get-OpenBlockers($Issue) {
    $nodes = @($Issue.blockedBy.nodes)
    if ($Issue.blockedBy.totalCount -ne $nodes.Count) { throw "gh did not list every blocker of #$($Issue.number)" }
    $nodes | Where-Object { $_.state -eq 'OPEN' } | ForEach-Object { [int]$_.number }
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

    $queue = @()
    foreach ($line in ($lines | Select-Object -Skip ($marker + 1) | Where-Object { $_ })) {
        $position = $queue.Count + 1
        if ($line -notmatch "^$position\. #(\d+)\b") {
            throw "queue line $position does not start with `"$position. #<issue>`": `"$line`""
        }
        $queue += [int]$Matches[1]
    }

    $issueLimit = 1000
    $issues = @(Invoke-Gh 'issue', 'list', '--state', 'all', '--limit', "$issueLimit", '--json', 'number,state,milestone,labels,body,blockedBy')
    if ($issues.Count -ge $issueLimit) { throw "the repository has $issueLimit issues or more; raise the limit" }
    $issuesByNumber = @{}
    foreach ($issue in $issues) { $issuesByNumber[[int]$issue.number] = $issue }

    $problems = @()
    foreach ($repeated in ($queue | Group-Object | Where-Object { $_.Count -gt 1 })) {
        $problems += "#$($repeated.Name) appears $($repeated.Count) times in the queue"
    }
    foreach ($number in ($queue | Select-Object -Unique)) {
        $issue = $issuesByNumber[$number]
        if (-not $issue) {
            $problems += "#$number is in the queue but does not exist"
        }
        elseif ($issue.state -ne 'OPEN') {
            $problems += "#$number is in the queue but closed"
        }
        else {
            if ($issue.milestone.number -ne $milestone.number) {
                $problems += "#$number is in the queue but not in $milestoneName"
            }
            foreach ($blocker in (Get-OpenBlockers $issue)) {
                if ($queue -notcontains $blocker) {
                    $problems += "#$number is blocked by #$blocker, which is open and not in the queue"
                }
                elseif ([array]::IndexOf($queue, $blocker) -gt [array]::IndexOf($queue, $number)) {
                    $problems += "#$number is blocked by #$blocker, which comes later in the queue"
                }
            }
        }
    }

    $openIssues = @($issues | Where-Object { $_.state -eq 'OPEN' } | Sort-Object number)
    foreach ($issue in $openIssues) {
        $labels = @(Get-LabelNames $issue)
        if (-not $issue.milestone -and $labels -notcontains 'triage' -and $labels -notcontains 'postponed') {
            $problems += "#$($issue.number) has no milestone, no triage label and no postponed label"
        }
        if ($issue.milestone.number -eq $milestone.number -and $queue -notcontains $issue.number) {
            $problems += "#$($issue.number) is open in $milestoneName but not in the queue"
        }
    }

    # "Dependencias" with its accent, which this ASCII file cannot hold.
    $heading = "Depend$([char]0x00EA)ncias"
    $warnings = @()
    foreach ($issue in $openIssues) {
        $sectionMatch = [regex]::Match("$($issue.body)", "(?ms)^##[ \t]+$heading[ \t]*\r?`$(.*?)(?=^##[ \t]|\z)")
        if (-not $sectionMatch.Success) { $warnings += "#$($issue.number) has no `"$heading`" section" }
        $section = $sectionMatch.Groups[1].Value
        # Closed dependencies are not compared: they no longer change the order of the work.
        $listed = @([regex]::Matches($section, '(?<![\w/])#(\d+)') |
            ForEach-Object { [int]$_.Groups[1].Value } |
            Where-Object { $_ -ne $issue.number -and $issuesByNumber[$_].state -eq 'OPEN' } |
            Select-Object -Unique)
        $blockers = @(Get-OpenBlockers $issue)

        foreach ($number in ($listed | Where-Object { $blockers -notcontains $_ })) {
            $warnings += "#$($issue.number) lists #$number under `"$heading`", but it is not in `"Blocked by`""
        }
        foreach ($number in ($blockers | Where-Object { $listed -notcontains $_ })) {
            $warnings += "#$($issue.number) is blocked by #$number, but `"$heading`" does not list it"
        }
    }

    $inTriage = @($openIssues | Where-Object { @(Get-LabelNames $_) -contains 'triage' }).Count
    if ($inTriage) { $warnings += "$inTriage issue(s) waiting for triage" }

    $warnings | ForEach-Object { Write-Output "warning: $_" }
    $problems | ForEach-Object { Write-Output "problem: $_" }
    if ($problems) { $exitCode = 1 }
    else { Write-Output "queue ok: $milestoneName, $($queue.Count) issues" }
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
