# Cómo contribuir

¡Gracias por querer ayudar! Aquí no somos envidiosos 🙌

## La forma más útil: mantener el meta al día

El meta de armas cambia con cada parche. Para actualizarlo:

1. **Haz fork** del repo y crea una rama, por ejemplo `meta/temporada-2`.
2. **Edita `data/meta.json`:**
   - Cambia `updated` a la fecha de hoy (`AAAA-MM-DD`) y `season` si cambió.
   - Ajusta las armas: `tier` (S/A/B/C), `rank`, `pickRate`, `ttkMs` y los accesorios por espacio.
   - **Cita tus fuentes** en `sources` y referéncialas desde cada arma.
   - Usa `agreement`: `alta` si varias fuentes coinciden, `media` si coinciden en parte, `baja` si viene de una sola fuente.
3. **Valida el archivo:** `node scripts/validate-meta.js`.
4. **Abre un pull request.** La CI lo vuelve a validar.

### Reglas para el meta
- **Solo datos:** nombres de armas y accesorios, niveles y porcentajes. **No copies** textos, tablas completas ni imágenes de otros sitios.
- **Nombres:** escribe los accesorios **como aparecen en el juego**, en inglés, para que coincidan con lo que ve el jugador.
- **Más fuentes, mejor:** un arma con una sola fuente va con `agreement: "baja"`.

## Código

- **Sin dependencias de npm.** Si algo de verdad necesita una, ábrelo primero como issue para discutirlo.
- **El iPad mini 1 corre Safari de iOS 9.** En `public/` usa **solo ES5**: nada de `let`, `const`, arrow functions, `fetch`, `Promise` ni CSS Grid. Pon prefijos `-webkit-` en flexbox.
- **Seguridad:** todo dato que llega por la red se valida y se limita. Todo lo que se pinta en la interfaz se escapa.
- **Nada que toque el juego:** no se aceptan PRs que lean la memoria del juego, inyecten código, hagan OCR del HUD durante la partida ni usen APIs no oficiales de Activision. Ponen en riesgo las cuentas de quien lo use.
- **Antes de abrir el PR:**
  ```bash
  for f in server/*.js server/collectors/*.js public/*.js scripts/*.js; do node --check "$f"; done
  node scripts/validate-meta.js
  ```

## Reportar errores
Abre un issue con la plantilla **Reporte de error**. Para vulnerabilidades de seguridad, mira [SECURITY.md](SECURITY.md).
