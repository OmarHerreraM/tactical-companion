# Política de seguridad

## Reportar una vulnerabilidad

**No abras un issue público.** Usa el reporte privado de GitHub:
**Security → Report a vulnerability** en este repositorio.

Incluye:
- Qué encontraste y cómo reproducirlo.
- Qué podría hacer un atacante (por ejemplo: desde la red local, sin emparejar…).
- Versión o commit afectado.

Respondo lo antes posible. Cuando el arreglo esté publicado, se te dará crédito en las notas, si quieres.

## Modelo de seguridad

Tactical Companion está pensado para **una red local doméstica de confianza**.

| Protección | Detalle |
|---|---|
| Solo red local | El servidor rechaza cualquier IP que no sea privada (RFC 1918, loopback, link-local). |
| Firewall | `scripts/setup-firewall.ps1` abre el puerto solo para `node.exe` y solo para `LocalSubnet`. |
| Emparejamiento | Cada dispositivo usa un código de 6 dígitos una vez y recibe un token aleatorio de 256 bits. El servidor solo guarda su hash SHA-256 y lo compara en tiempo constante. Cinco códigos incorrectos bloquean esa IP 5 minutos. |
| Límites de entrada | Todos los cuerpos JSON tienen tamaño máximo; los textos se recortan y la interfaz los escapa. El meta descargado pasa por un validador estricto. |
| Sin dependencias de npm | No hay paquetes de terceros. |
| Datos locales | `.data/` (tokens, partidas, avisos) está en `.gitignore`. |
| Juego | No se lee la memoria del juego, no se inyecta código y no se usan APIs no oficiales de Activision. |

### Protecciones del repositorio
| Protección | Detalle |
|---|---|
| Rama `main` | No se puede borrar ni reescribir el historial (force push), ni siquiera el dueño. Los cambios externos entran por pull request con la CI aprobada. |
| CI con mínimo privilegio | Los workflows solo pueden leer el repo; las acciones están **fijadas por SHA** y el checkout no guarda credenciales. |
| CodeQL | Análisis de seguridad del JavaScript y de los workflows en cada cambio y cada semana. |
| Dependabot | Alertas de vulnerabilidades y PRs automáticos para actualizar las acciones fijadas. |
| Secret scanning + push protection | GitHub bloquea un push que contenga contraseñas o tokens. |

### Fuera de alcance
- **Exponer el servidor a internet** (abrir el puerto en el router o usar túneles): **no lo hagas**. El servidor no usa HTTPS porque está pensado solo para la red local.
- **Atacantes con acceso a tu PC:** quien ya puede ejecutar código en tu PC tiene acceso a todo de todos modos.

## Versiones con soporte
Solo la rama `main`.
