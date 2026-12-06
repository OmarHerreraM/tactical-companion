# Tactical Companion - crea la regla de firewall para que el iPad pueda conectarse.
# La regla SOLO permite: node.exe, TCP en el puerto indicado, desde tu red local (LocalSubnet).
# Uso:  clic derecho > "Ejecutar con PowerShell"   o   powershell -ExecutionPolicy Bypass -File scripts\setup-firewall.ps1
# Pide permisos de administrador (UAC) porque modifica el firewall.

param([int]$Port = 8787)

$ruleName = "Tactical Companion (LAN $Port)"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  Write-Host "No se encontró Node.js. Instálalo desde https://nodejs.org (versión LTS) y vuelve a correr este script." -ForegroundColor Red
  exit 1
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Se necesita permiso de administrador. Acepta la ventana de Windows que aparecerá..."
  $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Port $Port"
  $p = Start-Process powershell -Verb RunAs -ArgumentList $argList -Wait -PassThru
  exit $p.ExitCode
}

Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP `
  -LocalPort $Port -RemoteAddress LocalSubnet -Program $node -Profile Any | Out-Null

Write-Host "Listo: regla '$ruleName' creada para $node (solo red local)." -ForegroundColor Green
Start-Sleep -Seconds 2
