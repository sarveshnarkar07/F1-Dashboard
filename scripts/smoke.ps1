param(
    [string]$Root = "http://127.0.0.1:8787",
    [int]$Year = 2024
)

$ErrorActionPreference = "Stop"
$api = "$Root/api/v1"

function Wait-Health {
    $deadline = (Get-Date).AddMinutes(3)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-RestMethod "$Root/health" -TimeoutSec 2
            if ($r.status -eq "ok") { return }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    throw "API did not become healthy at $Root"
}

function Measure-Json {
    param([string]$Url)
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $data = Invoke-RestMethod $Url -TimeoutSec 120
    $sw.Stop()
    return [pscustomobject]@{ Ms = $sw.ElapsedMilliseconds; Data = $data }
}

Write-Host "Waiting for health..."
Wait-Health
Write-Host "API healthy."

$meetings = (Measure-Json "$api/meetings?year=$Year").Data
$meeting = $meetings | Where-Object { $_.name -match "Bahrain" } | Select-Object -First 1
if (-not $meeting) { $meeting = $meetings[0] }
Write-Host ("Meeting: {0} ({1})" -f $meeting.name, $meeting.meeting_key)

$sessions = (Measure-Json "$api/meetings/$($meeting.meeting_key)/sessions").Data
$race = $sessions | Where-Object { $_.session_type -eq "Race" } | Select-Object -First 1
if (-not $race) { $race = $sessions[0] }
Write-Host ("Session: {0} [{1}] key={2}" -f $race.name, $race.session_type, $race.session_key)

$key = $race.session_key
$overview = (Measure-Json "$api/sessions/$key/overview").Data
Write-Host ("Overview: {0} laps, {1} drivers, {2} classified" -f $overview.total_laps, $overview.drivers.Count, $overview.results.Count)

$drivers = $overview.drivers
$d1 = $drivers[0].driver_number
$d2 = $drivers[1].driver_number

$checks = @(
    @{ Name = "overview"; Url = "$api/sessions/$key/overview" },
    @{ Name = "laps"; Url = "$api/sessions/$key/laps" },
    @{ Name = "positions"; Url = "$api/sessions/$key/positions" },
    @{ Name = "strategy"; Url = "$api/sessions/$key/strategy" },
    @{ Name = "telemetry"; Url = "$api/sessions/$key/telemetry?driver1=$d1&driver2=$d2" }
)

Write-Host "`nCold vs warm (ms):"
foreach ($check in $checks) {
    $cold = Measure-Json $check.Url
    $warm = Measure-Json $check.Url
    Write-Host ("  {0,-10} cold={1,6}  warm={2,6}" -f $check.Name, $cold.Ms, $warm.Ms)
}

Write-Host "`nPayload sanity:"
$laps = (Measure-Json "$api/sessions/$key/laps").Data
Write-Host ("  laps rows      : {0}" -f $laps.laps.Count)
Write-Host ("  fastest laps   : {0}" -f $laps.fastest_laps.Count)
$tel = (Measure-Json "$api/sessions/$key/telemetry?driver1=$d1&driver2=$d2").Data
Write-Host ("  telemetry pts  : {0} ({1} m grid)" -f $tel.distance.Count, $tel.grid_step)
Write-Host ("  drivers        : {0} vs {1}" -f $tel.driver1.acronym, $tel.driver2.acronym)
Write-Host "`nSmoke test complete."
