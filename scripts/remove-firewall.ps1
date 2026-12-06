# Tactical Companion - elimina la regla de firewall creada por setup-firewall.ps1.
param([int]$Port = 8787)

$ruleName = "Tactical Companion (LAN $Port)"
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  $p = Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Port $Port" -Wait -PassThru
  exit $p.ExitCode
}
Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "Regla '$ruleName' eliminada (si existía)." -ForegroundColor Green
Start-Sleep -Seconds 2
