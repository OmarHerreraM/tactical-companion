# Tactical Companion - teclas rápidas globales.
# Usa RegisterHotKey, la API estándar de Windows que usan Discord u OBS.
# NO instala ganchos de teclado, NO lee otras teclas, NO toca el proceso del juego.
# Solo recibe aviso cuando se pulsa alguna de las combinaciones registradas.
#
# -Spec: "id:modificadores:codigoVK;..." (solo números, lo genera el servidor)
# Salida: "OK <id>" / "FAIL <id>" al registrar, y "HOT <id>" en cada pulsación.

param(
  [Parameter(Mandatory = $true)][string]$Spec,
  [int]$ParentPid = 0
)

if ($Spec -notmatch '^\d{1,2}:\d{1,5}:\d{1,3}(;\d{1,2}:\d{1,5}:\d{1,3})*$') {
  [Console]::Out.WriteLine('ERROR spec')
  exit 2
}

$source = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public static class TcHotkeys {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hWnd, int id, uint mod, uint vk);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG msg, IntPtr hWnd, uint min, uint max);

  [StructLayout(LayoutKind.Sequential)]
  public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }

  const uint WM_HOTKEY = 0x0312;

  public static void Run(string spec, int parentPid) {
    // Se cierra solo si el servidor muere.
    if (parentPid > 0) {
      Thread watcher = new Thread(delegate () {
        while (true) {
          Thread.Sleep(2000);
          try { if (Process.GetProcessById(parentPid).HasExited) Environment.Exit(0); }
          catch { Environment.Exit(0); }
        }
      });
      watcher.IsBackground = true;
      watcher.Start();
    }

    foreach (string part in spec.Split(';')) {
      string[] f = part.Split(':');
      int id = int.Parse(f[0]);
      bool ok = RegisterHotKey(IntPtr.Zero, id, uint.Parse(f[1]), uint.Parse(f[2]));
      Console.Out.WriteLine((ok ? "OK " : "FAIL ") + id);
    }
    Console.Out.Flush();

    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
      if (msg.message == WM_HOTKEY) {
        Console.Out.WriteLine("HOT " + msg.wParam.ToInt32());
        Console.Out.Flush();
      }
    }
  }
}
'@

Add-Type -TypeDefinition $source -Language CSharp
[TcHotkeys]::Run($Spec, $ParentPid)
