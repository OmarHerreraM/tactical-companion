# Tactical Companion - muestreador de Windows.
# Solo LEE contadores del sistema (CIM/WMI) y la lista de procesos.
# No toca el juego, no lee memoria de otros procesos, no inyecta nada.
# Escribe una línea JSON por muestra en stdout. Se cierra solo si el servidor muere.

param(
  [int]$IntervalMs = 2000,
  [string]$Games = 'cod',
  [int]$ParentPid = 0
)

$ErrorActionPreference = 'SilentlyContinue'
$gameList = @($Games.Split(',') | Where-Object { $_ })

$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1
$gpuName = if ($gpu) { $gpu.Name } else { $null }

while ($true) {
  if ($ParentPid -gt 0 -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { exit 0 }

  $o = @{ gpuName = $gpuName }

  # Carga de GPU: suma por tipo de motor (3D, Copy, VideoDecode...) y toma el máximo.
  $engines = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Property Name,UtilizationPercentage
  if ($engines) {
    $byType = @{}
    foreach ($e in $engines) {
      if ($e.Name -match 'engtype_([A-Za-z0-9]+)') {
        $t = $Matches[1]
        $byType[$t] = [double]$byType[$t] + [double]$e.UtilizationPercentage
      }
    }
    if ($byType.Count -gt 0) {
      $max = ($byType.Values | Measure-Object -Maximum).Maximum
      $o.gpuLoad = [math]::Min(100, [double]$max)
    }
  }

  # Red: bytes ACUMULADOS (contador crudo) de todos los adaptadores.
  # El servidor calcula la velocidad con la diferencia entre muestras.
  $nics = Get-CimInstance Win32_PerfRawData_Tcpip_NetworkAdapter -Property BytesReceivedPersec,BytesSentPersec
  if ($nics) {
    $o.netRxTotal = [double](($nics | Measure-Object -Property BytesReceivedPersec -Sum).Sum)
    $o.netTxTotal = [double](($nics | Measure-Object -Property BytesSentPersec -Sum).Sum)
  }

  # Batería (laptops). BatteryStatus 2 = conectado a corriente, 6-9 = cargando.
  $b = Get-CimInstance Win32_Battery | Select-Object -First 1
  if ($b) {
    $s = [int]$b.BatteryStatus
    $o.battery = @{
      percent  = [int]$b.EstimatedChargeRemaining
      pluggedIn = ($s -eq 2 -or ($s -ge 6 -and $s -le 9))
    }
  }

  # ¿Está abierto el juego? Solo se mira el NOMBRE del proceso.
  $running = $null
  if ($gameList.Count -gt 0) {
    $running = Get-Process -Name $gameList -ErrorAction SilentlyContinue | Select-Object -First 1
  }
  $o.game = if ($running) { $running.ProcessName } else { $null }

  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 3))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds $IntervalMs
}
