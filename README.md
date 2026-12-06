# Tactical Companion

[![Validar](https://github.com/OmarHerreraM/tactical-companion/actions/workflows/validate.yml/badge.svg)](https://github.com/OmarHerreraM/tactical-companion/actions/workflows/validate.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-yellow.svg)](LICENSE)
![Dependencias npm: 0](https://img.shields.io/badge/dependencias%20npm-0-brightgreen.svg)
![iOS 9+](https://img.shields.io/badge/iPad-iOS%209%2B-lightgrey.svg)

Convierte un iPad viejo (probado en un **iPad mini 1, A1432, iOS 9.3.5**) en una pantalla de acompañamiento para tu PC con estilo táctico:

- **Modo PC:** CPU, GPU, RAM, disco, red, batería y temperaturas en vivo.
- **Modo combate:** marcador de partida con botones grandes (+1 baja, bajas del equipo, racha, derribos), cronómetro, historial y estadísticas de la sesión. Se activa solo cuando abres el juego.
- **Comunicaciones:** alertas automáticas de la PC (temperatura, RAM, disco, batería, juego abierto o cerrado) y avisos que cualquier script o programa de tu PC puede mandar al iPad.
- **Arsenal:** armas meta con sus accesorios por espacio (óptica, bocacha, cañón…), filtradas por rol, con el nivel de acuerdo entre fuentes. Se revisa una vez al día si hay una versión nueva en el repo.

El iPad no ejecuta nada pesado: solo muestra una página web que tu PC le sirve por la red local.

---

## ⚠️ Qué hace y qué NO hace

| ✅ Sí | ❌ No |
|---|---|
| Lee contadores normales de Windows (uso de CPU/GPU, red, batería). | **No lee la memoria del juego, no inyecta nada, no modifica archivos del juego.** |
| Detecta si el juego está abierto **solo por el nombre del proceso**. | No se conecta a servidores de Activision ni usa APIs no oficiales. |
| Cuenta las bajas **que tú marcas** en el iPad. | No obtiene estadísticas automáticas de la partida (no existe una forma segura y permitida de hacerlo). |
| Funciona solo dentro de tu red local. | No abre nada a internet. |

Este proyecto no está afiliado, respaldado ni patrocinado por Activision ni por Call of Duty®. El diseño visual es original.

---

## Requisitos

- **PC con Windows 10/11.** El modo PC básico (CPU/RAM/disco) también funciona en macOS y Linux, pero GPU, red, batería y la detección del juego usan Windows.
- **[Node.js](https://nodejs.org) 18 o superior** (versión LTS recomendada). No hace falta instalar paquetes: el proyecto no tiene dependencias externas.
- **Un iPad o cualquier tablet o teléfono** con navegador, en la **misma red** que la PC.
- *(Opcional)* **[LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)** para ver temperaturas.

---

## Instalación (5 minutos)

### 1. Descarga el proyecto
Con git:
```powershell
git clone https://github.com/OmarHerreraM/tactical-companion.git
```
O descarga el ZIP (botón verde **Code → Download ZIP**) y descomprímelo.

### 2. Abre el puerto en el firewall (una sola vez por PC)
Clic derecho en `scripts\setup-firewall.ps1` → **Ejecutar con PowerShell** y acepta el permiso de administrador.

La regla que crea solo permite a `node.exe`, en el puerto 8787 y solo desde tu red local. Para quitarla, usa `scripts\remove-firewall.ps1`.

### 3. Arranca el servidor
Haz doble clic en **`start.cmd`**. La ventana muestra algo así:
```
Tactical Companion escuchando en el puerto 8787
  Abre en el iPad:  http://192.168.1.50:8787
  ┌──────────────────────────────────────┐
  │  CÓDIGO DE EMPAREJAMIENTO:  482913   │
  └──────────────────────────────────────┘
```

### 4. Empareja el iPad
1. En Safari, abre la dirección que aparece en la ventana.
2. Escribe el **código de 6 dígitos**. Solo se pide la primera vez.
3. *(Recomendado)* Toca **Compartir → Añadir a pantalla de inicio** para tenerlo a pantalla completa. La app de la pantalla de inicio guarda sus datos aparte, así que te pedirá el código otra vez la primera vez que la abras.
4. *(Opcional)* Activa **Acceso Guiado** (Ajustes → General → Accesibilidad) para dejar el iPad fijo en la app.

---

## Uso

- **Cambiar de vista:** toca la etiqueta de modo (`EN ESPERA ⇄` / `EN COMBATE ⇄`) en la barra superior.
- **Modo combate:**
  - `+1 BAJA / MÍA`: tu baja. Sube tu racha y el total del equipo.
  - `+1 BAJA / COMPAÑERO`: baja de un compañero.
  - `ME DERRIBARON`: reinicia tu racha.
  - `DESHACER`: revierte la última acción.
  - `INICIAR / TERMINAR PARTIDA`: al terminar eliges el resultado (Victoria, Top 5, Top 10 u Otro) y la partida se guarda en el historial.
  - Al tocar `+1 BAJA` sin una partida iniciada, empieza una sola.
  - **Teclas rápidas (Windows):** marcan sin soltar el mouse ni mirar el iPad. Por defecto: `F9` baja, `F10` compañero, `F11` derribo, `F8` deshacer. Solo funcionan en modo combate, para no quitarle esas teclas al resto de programas. Se cambian en `config.json`.
  - Después de 4 horas sin actividad, la sesión se reinicia automáticamente. También puedes reiniciarla con `NUEVA ⟳`.

### Comunicaciones (avisos)

El panel **// COMUNICACIONES** de la vista PC muestra los últimos 30 avisos. Los nuevos además aparecen arriba como un aviso emergente que se cierra solo (o al tocarlo). En modo combate, por defecto, solo aparecen los críticos para no distraerte; los demás quedan guardados en la lista.

**Alertas automáticas** (los umbrales se cambian en `config.json` → `alerts`):

| Alerta | Cuándo |
|---|---|
| CPU / GPU caliente | ≥ 90 °C / ≥ 88 °C (requiere LibreHardwareMonitor) |
| Memoria | ≥ 92 % de RAM usada |
| Disco | menos de 10 GB libres |
| Batería | ≤ 20 % sin cargador, o si se desconecta el cargador |
| Juego | se abre o se cierra |

Una alerta no se repite mientras el problema siga, y entre dos avisos iguales pasan al menos 10 minutos.

**Avisos desde tus scripts:** cualquier tarea o programa de tu PC puede mandar un aviso:
```powershell
powershell -File scripts\notify.ps1 -Title "Descarga lista" -Text "El parche ya se instaló" -Level info -Source steam
```
- **Niveles:** `info`, `warn`, `crit`.
- **Sirve con cualquier herramienta:** el Programador de tareas de Windows, scripts de respaldo, bots… Desde otra herramienta, haz `POST http://127.0.0.1:8787/api/notify` con JSON `{"title","text","level","source"}`.
- **Seguridad:** desde la propia PC no hace falta token; desde otro aparato de la red sí. Solo se acepta texto: el título se recorta a 60 caracteres y el texto a 200. Hay un máximo de 30 avisos por minuto.

> **No se leen tus notificaciones de Windows, Discord ni de otras apps.** Hacerlo exigiría permisos amplios sobre tu información personal, y en el caso de Discord iría contra sus términos. Solo llegan los avisos que tú configures.

### Arsenal (armas meta)

Toca **▤ ARSENAL** en la barra superior. Puedes filtrar por rol (Largo, Corto, Franco, Apoyo) y tocar un arma para ver sus accesorios. Si un arma tiene más de una configuración, aparecen como pestañas.

- **Origen de los datos:** `data/meta.json` es un **consenso de varias fuentes públicas**, citadas dentro del mismo archivo. Solo guarda datos (nombres de armas y accesorios, nivel, porcentaje de uso), nunca texto copiado de esos sitios.
- **Nivel de acuerdo:** `ALTA` significa que las fuentes coinciden; `BAJA` significa que el arma viene de una sola fuente o que las fuentes no se ponen de acuerdo.
- **Actualización diaria:** viene activada de fábrica. El servidor revisa una vez al día el `data/meta.json` de este repo. Cuando alguien aprueba un PR con el meta nuevo, todos lo reciben sin actualizar nada. Solo se acepta un archivo nuevo si es HTTPS, pesa menos de 512 KB, pasa la validación y tiene una fecha más reciente. Para desactivarlo, pon `"metaUrl": ""` en `config.json`.

#### Contribuir al meta
El meta cambia con cada parche. Para actualizarlo:
1. Edita `data/meta.json`: cambia `updated`, ajusta armas y accesorios, y cita tus fuentes en `sources`.
2. Valida el archivo con `node scripts/validate-meta.js`.
3. Abre un pull request. La CI lo vuelve a validar automáticamente.

---

## Configuración

Copia `config.example.json` como `config.json` y edítalo:

| Campo | Para qué sirve | Por defecto |
|---|---|---|
| `port` | Puerto del servidor | `8787` |
| `sampleIntervalMs` | Cada cuánto se actualizan los datos (1000–10000 ms) | `2000` |
| `gameProcesses` | Nombres de proceso (sin `.exe`) que activan el modo combate | `["cod"]` |
| `lhmUrl` | Dirección del servidor web de LibreHardwareMonitor (solo `localhost`) | `http://127.0.0.1:8085/data.json` |
| `metaUrl` | Enlace *raw* HTTPS de `data/meta.json` para la actualización diaria | el de este repo |
| `hotkeys` | Teclas para `kill`, `teamKill`, `down` y `undo`. Formato: `"F9"`, `"Ctrl+Shift+K"`, `"NumPad1"`, `"F13"`. Vacío desactiva esa tecla. | F9 / F10 / F11 / F8 |
| `hotkeysOnlyInGame` | `true`: las teclas solo funcionan en modo combate | `true` |
| `alerts` | Umbrales de alertas: `cpuTemp`, `gpuTemp`, `memPercent`, `diskFreeGb`, `batteryLow`, `gameEvents` | 90, 88, 92, 10, 20, `true` |
| `toastsInGame` | Avisos emergentes en combate: `"crit"`, `"all"` o `"none"` | `"crit"` |

### Teclas rápidas: cómo funcionan y cómo elegirlas
- **Cómo funcionan:** usan `RegisterHotKey`, la función estándar de Windows que usan programas como Discord u OBS. **No es un keylogger:** solo recibe aviso de las combinaciones configuradas y no ve nada más de lo que escribes. Tampoco toca el juego.
- **La tecla queda reservada:** mientras están activas, esas teclas **no llegan al juego**. Elige teclas que no uses en Warzone.
- **Botones del mouse:** con el software de tu mouse (Logitech G HUB, Razer Synapse, etc.) asigna un botón lateral a `F13`–`F24`. Ningún juego usa esas teclas, y luego las pones en `config.json`.
- **Si una tecla está ocupada** por otro programa, el iPad la muestra como `(OCUPADA)`; elige otra.
- **Si no se activan,** revisa que `gameProcesses` tenga el nombre correcto del proceso del juego, o inicia la partida desde el iPad.

Para saber el nombre del proceso de tu juego, ábrelo y ejecuta en PowerShell: `Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 Name`.

### Temperaturas (opcional)
1. Instala y abre LibreHardwareMonitor.
2. Activa **Options → Remote Web Server → Run** (puerto 8085).
3. El panel TÉRMICO se llena solo.

---

## Seguridad

- El servidor **rechaza cualquier conexión que no venga de tu red local**.
- **Emparejamiento:** cada dispositivo necesita el código de 6 dígitos una vez y después usa un token aleatorio de 256 bits. El servidor solo guarda el *hash* de ese token. Después de 5 códigos incorrectos, esa IP queda bloqueada 5 minutos.
- **Datos locales:** los dispositivos emparejados y el historial de partidas se guardan en `.data/`, que **nunca se sube a git** (ver `.gitignore`). Para desemparejar todos los dispositivos, borra `.data/devices.json` y reinicia el servidor.
- **Sin dependencias externas de npm:** no hay paquetes de terceros que auditar.

Si encuentras una vulnerabilidad, repórtala de forma privada: ver [SECURITY.md](SECURITY.md).

---

## Estructura

```
server/
  index.js              servidor HTTP, rutas y canal en vivo (Server-Sent Events)
  auth.js               emparejamiento y tokens
  match.js              partida, sesión e historial
  store.js              guardado local en .data/
  config.js             configuración
  meta.js               arsenal: carga y actualización diaria del meta
  hotkeys.js            teclas rápidas globales (se activan en modo combate)
  notify.js             avisos: alertas automáticas y avisos externos
  meta-schema.js        validación estricta de data/meta.json
  collectors/
    system.js           CPU, RAM, disco (multiplataforma)
    windows.js          lanza el muestreador de Windows
    windows-sampler.ps1 GPU, red, batería, detección del juego (solo lectura)
    lhm.js              temperaturas vía LibreHardwareMonitor (opcional)
    hotkeys.ps1         registro de teclas con RegisterHotKey (sin ganchos de teclado)
public/                 interfaz del iPad (HTML/CSS/JS ES5, compatible con iOS 9)
data/meta.json          armas meta (consenso de fuentes públicas)
scripts/                firewall (crear / quitar la regla), validador del meta y notify.ps1
.github/workflows/      CI: valida sintaxis y meta en cada cambio
start.cmd               arranque con doble clic
```

## Compatibilidad del iPad

La interfaz está escrita en **JavaScript ES5** con flexbox con prefijos para que funcione en Safari de iOS 9. Por eso no usa frameworks, `fetch` ni CSS Grid. En `/diag.html` hay una página de diagnóstico que muestra qué soporta tu dispositivo.

---

## Contribuir

¿El meta cambió con el último parche? ¿Encontraste un error? Mira [CONTRIBUTING.md](CONTRIBUTING.md). Actualizar el meta es solo editar un archivo JSON.

## Licencia

[MIT](LICENSE) © 2026 Omar Herrera. Úsalo, modifícalo y compártelo.

*Call of Duty® y Warzone™ son marcas de Activision Publishing, Inc. Este proyecto es independiente y no está afiliado a Activision.*
