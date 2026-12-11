param(
    [int]$SessionKey = 11436,
    [string]$Root = "http://127.0.0.1:8787"
)

$ErrorActionPreference = "Stop"
$url = "$Root/api/v1/sessions/$SessionKey/strategy/optimal"
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$data = Invoke-RestMethod $url -TimeoutSec 240
$sw.Stop()

Write-Host ("Session {0}: {1} laps, dry={2}, pit={3}s, fuel={4}, {5} ms" -f `
    $SessionKey, $data.total_laps, $data.dry_race, $data.pit_loss_s, $data.fuel_effect_s, $sw.ElapsedMilliseconds)

Write-Host "Degradation:"
$data.degradation_models | Select-Object compound, base_offset_s, linear_deg_s_per_lap, r2, sample_count, confidence |
    Format-Table -AutoSize | Out-String | Write-Host

Write-Host "Optimal:"
$data.optimal_strategies | Select-Object -First 4 rank, stops,
    @{n = "sequence"; e = { $_.compounds -join " > " } },
    @{n = "pits"; e = { $_.pit_laps -join "," } },
    projected_time_s, delta_to_best_s |
    Format-Table -AutoSize | Out-String | Write-Host

$winner = $data.winner_actual
Write-Host ("Winner {0}: modeled {1}s, delta {2}s, actual stints {3}" -f `
    $winner.acronym, $winner.modeled_time_s, $winner.delta_to_optimal_s,
    (($winner.stints | ForEach-Object { "$($_.compound)($($_.lap_start)-$($_.lap_end))" }) -join " -> "))

if ($data.sc_vsc_windows.Count -gt 0) {
    Write-Host "Neutralisations:"
    $data.sc_vsc_windows | Select-Object kind, lap_start, lap_end | Format-Table -AutoSize | Out-String | Write-Host
}
