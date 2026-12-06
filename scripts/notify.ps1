# Tactical Companion - manda un aviso al iPad desde cualquier script o tarea de esta PC.
#
# Ejemplos:
#   powershell -File scripts\notify.ps1 -Title "Descarga lista" -Text "El parche ya se instaló"
#   powershell -File scripts\notify.ps1 -Title "Respaldo fallido" -Level crit -Source respaldo
#
# Funciona sin token porque se conecta desde la propia PC (127.0.0.1).
# Niveles: info (por defecto), warn, crit.

param(
  [Parameter(Mandatory = $true)][string]$Title,
  [string]$Text = '',
  [ValidateSet('info', 'warn', 'crit')][string]$Level = 'info',
  [string]$Source = 'script',
  [int]$Port = 8787
)

$body = @{ title = $Title; text = $Text; level = $Level; source = $Source } | ConvertTo-Json -Compress
$bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
try {
  $r = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/api/notify" -ContentType 'application/json; charset=utf-8' -Body $bytes -TimeoutSec 5
  if ($r.ok) { Write-Host "Aviso enviado (#$($r.id))." -ForegroundColor Green } else { Write-Host "Rechazado: $($r.error)" -ForegroundColor Yellow; exit 1 }
} catch {
  Write-Host "No se pudo enviar: ¿está corriendo el servidor (start.cmd)? $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
