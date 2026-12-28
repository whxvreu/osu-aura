<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <b>Español</b>
</p>

<p align="center">
  <a href="https://whxvreu.github.io/osu-aura/"><b>🌐 Website</b></a>
</p>


<p align="center">
  <img src="assets/readme/es/hero.png" alt="osu! Aura — overlay estilo Dynamic Island para osu!standard" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Languages" src="https://img.shields.io/badge/README-6%20languages-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>Overlay estilo Dynamic Island para osu!standard (osu! stable):</b> PP en vivo, precisión, combo y error de golpe, visualizador de audio,<br/>
  búsqueda de mapas con descarga en un clic, perfiles, rankings, chat integrado y Discord Rich Presence —<br/>
  todo sobre el juego, sin tocar sus archivos.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ Descargar la última versión</b></a>
  &nbsp;·&nbsp; <a href="#instalación">Instalación</a>
  &nbsp;·&nbsp; <a href="#analyzer-20">Analyzer</a>
  &nbsp;·&nbsp; <a href="#controles">Controles</a>
  &nbsp;·&nbsp; <a href="#compilar-desde-el-código">Compilar</a>
</p>

<p align="center">
  <img src="assets/readme/es/gameplay.png" width="100%" alt="osu! Aura durante la partida" />
  <br/><sub>En partida: la isla se expande y muestra precisión, combo, PP en vivo, puntuación y estadísticas de golpes.</sub>
</p>

---

## Funciones

<p align="center">
  <img src="assets/readme/es/features.png" width="100%" alt="Funciones de osu! Aura" />
</p>

### Dynamic Island
- **Isla en reposo:** estado de osu!, nombre y estado del jugador, acceso compacto a la búsqueda y un **visualizador de audio opcional en tiempo real** (captura del audio de osu! con WebAudio, sincronizado con la canción del juego).
- **Durante la partida:** la isla se expande y muestra precisión + anillo de grado, combo, PP en vivo (+ delta en este mapa) y PP FC, puntuación, contadores 300/100/50/miss y progreso/tiempo de la canción. Al pasar el ratón (0.3–2 s, configurable) cambia suavemente al modo detallado.
- **Pantalla de resultados/replay:** PP obtenido en la partida; al hacer clic en la tarjeta de resultados se abre el Analyzer de ese mapa, con el desglose completo (precisión, combo, puntuación, PP, Map PP, mods, golpes, tiempo).
- **Solo overlay:** Aura lee la memoria de osu! y dibuja encima del juego; nunca escribe en los archivos de osu!.

### Widgets
| Widget | Tamaño | Contenido |
| --- | --- | --- |
| Accuracy | 148×148 | Anillo de precisión y contadores 300/100/50/miss |
| Grade | 148×148 | Grado en vivo: SS / S / A… |
| Combo | 148×148 | Combo actual y progreso hasta el máximo |
| Live PP | 176×54 | PP en vivo durante la partida, compacto en reposo |
| Map PP | 308×112 | PP que da el mapa seleccionado (SS FC, con los mods actuales) |
| Score | 308×148 | Puntuación, precisión, combo y grado |
| Hit Error · UR | 308×148 | Gráfica de errores de golpe desde memoria, UR, early/late, media |
| Player HP | 308×148 | Avatar, nombre del jugador y barra de vida |
| Map Progress | 440×112 | Mapa, mods, BPM, objetos, tiempo, golpes y grado |

Todos los widgets se pueden mover, redimensionar, ajustar a una cuadrícula, ocultar/mostrar y guardar en **perfiles de diseño** (jugar, streaming, replays, etc.).

### Analyzer 2.0
Ventana Analyzer completa (botón `Analyzer` en el lanzador) para **sesiones en vivo**, **historial guardado** y **cualquier replay `.osr` subido**:
- **Cargar un replay:** pulsa **«Load replay»** en la tarjeta de sesión y elige un `.osr`. El mapa se busca por el MD5 del replay en `osu!\Songs` / `osu!.db`; los errores se explican con mensajes legibles.
- **Línea de tiempo:** pista con todas las notas coloreadas por veredicto (300/100/50/miss). Arrastra/haz clic para desplazarte, play/pausa (1× map time), avance por notas con `‹/›` o `←/→`, `Home/End`, `Space`. En «Visualización» la línea de tiempo está debajo del campo de juego; en «Tabla»/«Rasgos» aparece arriba.
- **Campo de juego:** las notas aparecen antes según el AR con círculos de aproximación que se encogen y desaparecen tras el golpe / la ventana de 50, como en el juego. Se dibujan el cursor y su trayectoria (recorrido completo tenue, rastro reciente brillante), ondas de clic y HUD de teclas K1–K4 (transiciones reales de teclas en replays; pulsos aproximados por golpes en vivo). El modo «Aim» conserva el mapa clásico de errores de puntería.
- **Tabla por nota y gráfica de timing:** gráfica de errores con ventanas OD, mapa de errores de puntería y tabla filtrable; al hacer clic en una fila se mueve la línea de tiempo.
- **Estadísticas:** σ poblacional, UR = 10σ, IC 95% para la media y UR, p50/p90/p99 |error|, early/late por signo, estados `ok / insufficient_data / no_data` y flags de calidad de datos. Los conteos estimados se comparan con los oficiales (cabecera del replay / memoria en vivo) y se marcan las discrepancias.
- **Pestaña «Rasgos»:** métricas descriptivas de la sesión — Velocidad (NPS, pico de 5 s, velocidad de saltos), Resistencia (tramos densos, deriva de σ), Puntería (aimR, borde, fallos), Precisión de timing (σ, UR, sesgo), Consistencia (tasa de acierto, variación de σ por tramos), condiciones del mapa/entrada (AR/preempt, ventanas, frecuencia de clic/mantención) y tabla por tramos. Los índices 0–100 se marcan explícitamente como **escalas heurísticas descriptivas**, no una calificación oficial de osu! ni un modelo de habilidad validado.
- **Historial:** las sesiones se archivan con versiones de esquema/métrica, metadatos de captura, flags de truncado y migración/recálculo de archivos antiguos.
- **Límites honestos:** los juicios por nota desde frames de replay son estimaciones (~60 Hz); la semántica de `hit_errors`/reloj en vivo requiere validación en partida; los ticks/finales de sliders y el notelock aún no están modelados por completo. El asesor de tableta se abstiene de recomendar hasta validar el modelo.

### Búsqueda de osu!, perfiles, mapas y chat (en la isla)
El panel de búsqueda se abre desde la isla o desde la selección de canciones:
- **Búsqueda:** mapas, jugadores, rankings y perfiles mediante osu! API v2 (autorización OAuth con tus propias claves de aplicación): estrellas, mods, estado, BPM, duración, vista previa de puntuación. El botón **Descargar** de una tarjeta descarga el `.osz` y lo importa automáticamente en osu!.
- **Mapas:** página del mapa con dificultades, puntuaciones por dificultad, ranking completo, portada/preview, descarga directa `.osz` y enlace al creador.
- **Perfiles:** jugadas recientes, mejores jugadas, rankings, PP, precisión, nivel, país, supporter, grados SS/S/A (incluido silver) y top-5.
- **Rankings:** global / performance / score.
- **Chat:** envía mensajes con la sesión del navegador (cookie `osu_session` copiada manualmente de osu.ppy.sh, guardada localmente en `%APPDATA%\dev.vibecoddd.aura\chat.dat` y usada solo para peticiones a osu.ppy.sh). `Enter` envía, `Shift+Enter` salto de línea, `/me ...` acción; los enlaces a perfiles abren el perfil, los enlaces a mapas abren la página del mapa en la isla, y el botón «Mensaje» inicia un PM.
- El panel se cierra con `Esc`.

<p align="center">
  <img src="assets/readme/es/search.png" width="100%" alt="Panel de búsqueda de mapas" />
  <br/><sub>Panel de búsqueda: filtros de mapas/jugadores y descarga <code>.osz</code> en un clic</sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/es/mappage.png" alt="Página del mapa y ranking" /></td>
<td width="50%"><img src="assets/readme/es/profile.png" alt="Perfil del jugador" /></td>
</tr>
<tr>
<td align="center"><sub>Página del mapa: dificultades, valoración y ranking</sub></td>
<td align="center"><sub>Perfil del jugador: rango, estadísticas y mejores jugadas</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/es/ranking.png" alt="Ranking global" /></td>
<td width="50%"><img src="assets/readme/es/light.png" alt="Paleta clara" /></td>
</tr>
<tr>
<td align="center"><sub>Rankings: filtros Performance / Score</sub></td>
<td align="center"><sub>Tema claro: la paleta se adapta al fondo del mapa</sub></td>
</tr>
</table>

### Discord Rich Presence
- Muestra la actividad actual: mapa (`Artist - Title [Difficulty]`, `97.42% · 523x · 214pp`), tiempo transcurrido, y estados de selección/resultados con la portada del mapa.
- **Las imágenes grande y pequeña de actividad usan el logo de Aura / el estado actual.**
- **Suprimir Rich Presence de osu!:** Aura escribe `DiscordRichPresence = 0` en la configuración de osu! (con copia de seguridad y restauración al salir) para mostrar solo la presencia de Aura; al desactivarlo se restaura.
- Application ID por defecto `1584567020026859583`; puedes poner otro en Ajustes.

### Editor de diseño y perfiles
- **Ctrl+Alt+O** (o bandeja → Edit layout): arrastra widgets, redimensiónalos con el tirador, ajusta a la cuadrícula. Mantén **Alt** para una guía al mover; **Shift** para ajustar solo a una línea horizontal; **Alt+Shift** a una vertical.
- **Perfiles** guardan posición/tamaño/visibilidad de widgets para distintas tareas (jugar, streaming, replays).
- El diseño y los perfiles se guardan en `%APPDATA%\dev.vibecoddd.aura\layout.json` (con espejo en localStorage de WebView), así que las actualizaciones no restablecen las posiciones.

### Autoactualización
Aura comprueba GitHub Releases al iniciar (y bajo demanda en Lanzador → Ajustes → Buscar actualizaciones). Si hay una versión nueva, descarga el `.exe` portátil, verifica SHA-256, se reemplaza y reinicia. También puedes descargar `osu-aura-overlay.exe` manualmente (con su SHA-256) para uso portátil.

---

## Instalación

1. Descarga **`osu-aura-setup.exe`** de [Releases](../../releases/latest) y ejecútalo (instalación por usuario, sin permisos de administrador).
2. Inicia osu! y luego Aura. El overlay encuentra osu! automáticamente (`osu!.exe`, registro, `OSU_DIR`, rutas estándar, alternativa `H:\osu!`).
3. Para las funciones de osu! API (búsqueda/perfiles/rankings/chat/descarga de mapas), introduce tus claves OAuth cuando el panel de búsqueda las pida:
   - crea una aplicación OAuth en [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit) con Redirect URI `http://127.0.0.1:17372/callback`;
   - pega **Client ID** y **Client Secret** en Aura; la autorización se hace por un servidor local y los tokens se guardan en `%APPDATA%\dev.vibecoddd.aura\oauth.json` (solo en local).
4. Abre **Lanzador → Ajustes** (`Ctrl+Alt+O`) para elegir diseño, idioma (ruso / inglés), Discord RP y perfil de jugador de osu!.

**Requisitos:** Windows 10/11 x64, osu! stable instalado.

---

## Controles

| Acción | Cómo |
| --- | --- |
| Abrir editor de diseño | `Ctrl+Alt+O` o bandeja → Edit layout |
| Cerrar editor / búsqueda | `Esc` |
| Ajustar al mover | Mantener `Alt` |
| Ajustar solo a línea horizontal | Mantener `Shift` |
| Ajustar solo a línea vertical | Mantener `Alt+Shift` |
| Abrir búsqueda | Clic en la isla o botón de búsqueda |
| Línea de tiempo del Analyzer | Arrastrar/clic en la pista, `←/→` avanzar nota, `Space` play/pausa, `Home/End` |
| Cargar cualquier replay | Analyzer → «Load replay» → elegir `.osr` |

---

## Compilar desde el código

Requiere Node.js 20+, Rust (stable, toolchain MSVC) y Windows Build Tools.

```bat
npm install
npm run tauri build
```

Ejecutable portátil: `src-tauri\target\release\osu-aura-overlay.exe`; instalador: `src-tauri\target\release\bundle\nsis\`.

Estructura del proyecto:
- `src-tauri/src/osu/` — lectura de memoria de osu!.exe (firmas AOB, `Ruleset`, `Beatmap`, gameplay, results);
- `src-tauri/src/pp_engine.rs` — `rosu-pp`: estrellas, PP en vivo/FC, Map PP;
- `src-tauri/src/theme.rs` — paleta, extracción de fondo y audio;
- `src-tauri/src/osu_api.rs` — OAuth 2.0, osu! API v2 (búsqueda, perfiles, rankings, descarga `.osz`) y chat en la isla con `osu_session`;
- `src-tauri/src/analyzer/` — núcleo del Analyzer: parser de mapas/ventanas stable, decodificador legacy de replays, sesión en vivo, estadísticas, historial, detección de tableta, datos de rasgos;
- `src-tauri/src/discord.rs` — Discord Rich Presence por IPC;
- `src-tauri/src/updater.rs` — autoactualización desde GitHub Releases;
- `src-tauri/src/input.rs`, `hub.rs`, `lib.rs` — bucle de estado del overlay, lectura de memoria, ventanas y bandeja;
- `src/` — frontend React + TypeScript + Vite (Dynamic Island, widgets, editor, perfiles, búsqueda, chat, i18n RU/EN, Analyzer / línea de tiempo / rasgos).

---

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center"><sub>Sin afiliación con osu! / ppy. Hecho para osu!standard · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
