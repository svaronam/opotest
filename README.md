<p align="center"><img src="docs/icono-1024.png" width="96" alt="Icono de OpoTest: terminal con «A1» y franja rojigualda"></p>

# OpoTest TIC

Plataforma de **estudio para las oposiciones TIC de la Administración** (A1, A2 GSI y C1 TAI), hecha a medida y autoalojada: un servidor en Python en una Raspberry Pi, una web y una app Android. Combina un banco de preguntas, el temario indexado, el BOE consolidado y dos motores de IA (Gemini en la nube y un modelo local en un portátil con GPU) para que cada día sepas qué estudiar y no se te olvide lo que ya sabes.

## Capturas

<table>
  <tr>
    <td align="center"><img src="docs/capturas/hoy.png" width="180" alt="Hoy: calendario de constancia, objetivo diario y sesión del día"></td>
    <td align="center"><img src="docs/capturas/pregunta.png" width="180" alt="Pregunta corregida con acceso al temario, internet e IA"></td>
    <td align="center"><img src="docs/capturas/buscar.png" width="180" alt="Buscador global en preguntas, fichas, definiciones, leyes y temario"></td>
    <td align="center"><img src="docs/capturas/progreso.png" width="180" alt="Progreso con nota estimada como en el examen"></td>
    <td align="center"><img src="docs/capturas/vf.png" width="180" alt="Modo verdadero o falso"></td>
  </tr>
  <tr>
    <td align="center">Hoy</td><td align="center">Pregunta corregida</td><td align="center">Buscador</td><td align="center">Nota estimada</td><td align="center">Verdadero o falso</td>
  </tr>
</table>

## Qué hace

**Estudio diario**
- **Sesión del día**: un botón que encadena las falladas pendientes, las fichas más urgentes y preguntas nuevas de tus temas flojos, con el tamaño justo para 15, 25 o 45 minutos. Se puede dejar a medias y seguir.
- **Modo infinito**: un test sin final que va cargando lotes adaptativos (falladas, temas débiles, nuevas y leyes).
- **Repaso espaciado con FSRS** para las falladas y las fichas, con retención objetivo configurable.
- **Calendario de constancia** estilo GitHub con la racha de días estudiando; se conserva aunque se reinicien las estadísticas.
- **Verdadero o falso** para ratos muertos, construido a partir del banco.

**Exámenes**
- **Simulacro GSI** con reparto por bloques, cuenta atrás, penalización de −1/3 y nota por bloque.
- **Nota estimada** con la fórmula del examen, solo con preguntas vistas por primera vez, y su evolución semanal.
- **Supuesto práctico** (Bloque III): catálogo extraído por IA de los materiales de preparación, redacción cronometrada con fotos de diagramas y corrección con la rúbrica del INAP (50 puntos) apoyada en soluciones de referencia.
- **Leyes por artículos**: texto consolidado vigente desde la API de datos abiertos del BOE (23 normas) y preguntas literales que citan norma y artículo.

**IA**
- **Preguntas nuevas con Gemini** centradas en tus fallos; un segundo modelo las resuelve a ciegas y descarta las ambiguas o fáciles. La dificultad se adapta a tu rendimiento.
- **IA local con Ollama** (qwen2.5:14b en una RTX 4080 por Tailscale) que precarga explicaciones, esquemas, definiciones y fichas sin gastar cuota, y cubre a Gemini cuando se agota. Se enciende y se apaga desde la app.
- **Explicaciones con esquema**: grafos dibujados con Mermaid, con la opción correcta en verde y las falsas en rojo.
- **Glosario**: términos difíciles subrayados en enunciado y opciones, y «¿Qué es?» al seleccionar texto (integrado en el menú de selección de Android).
- **Control de calidad**: «Esta pregunta está mal» la retira al momento y la IA la revisa (la devuelve, la corrige o la descarta); limpieza automática de duplicados.

**Consulta**
- **Buscador global** en preguntas, fichas, definiciones, artículos de leyes y temario, sin tildes ni orden de palabras.
- **Temario** indexado con FTS5 y OCR para los escaneados; lectura en texto limpio (sin cabeceras ni pies) y visor PDF continuo con zoom.

**Operación**
- **Actualización desde la app**: el servidor hace `git pull` del repositorio y la APK se descarga e instala sola. Solo se instalan versiones que han pasado la prueba automática, y se puede volver a la anterior con un toque.
- **Copias de seguridad** nocturnas con envío opcional por SSH y restauración desde Ajustes.
- **Avisos de salud** al móvil si el portátil deja de responder, Gemini no contesta, falla la copia o queda poco disco.
- **Pantalla de novedades** tras cada actualización, generada a partir de los commits.

## Arquitectura

```
 Temario (PDF) ─► OCR / texto ─┐      BOE datos abiertos ─► leyes por artículos
 Banco de preguntas ───────────┤                │
                               ▼                ▼
                 Servidor Python en la Raspberry Pi (systemd)
                 ├─ API Starlette + web SPA (JS sin frameworks)
                 ├─ tests, FSRS, sesión, simulacros, supuestos
                 ├─ SQLite + FTS5
                 └─ IA: Gemini ◄─► Ollama en el portátil (Tailscale)
                               │  Tailscale
                               ▼
        App Android (Java): WebView, widget, avisos y autoactualización

 GitHub Actions: prueba de humo del servidor + compilación y firma de la APK
```

## Tecnologías

- **Backend**: Python 3, Starlette, SQLite con FTS5.
- **IA**: Gemini API (con gestor de cuota y reintentos) y Ollama en local con salida JSON estructurada.
- **Documentos**: poppler, Tesseract OCR, pdf.js, Mermaid.
- **Frontend**: SPA en HTML, CSS y JavaScript sin frameworks.
- **App**: Android nativo en Java, sin librerías (WebView, widget, DownloadManager e instalador del sistema).
- **CI/CD**: GitHub Actions con prueba de humo del servidor y publicación de la APK firmada (clave en GitHub Secrets).
- **Infraestructura**: Raspberry Pi 3, `systemd`, Tailscale.

## Estructura

```
server/
  app.py           API y rutas
  logic.py         tests, puntuación y estadísticas
  srs.py           repaso espaciado (FSRS)
  sesion.py        sesión del día, modo infinito y nota estimada
  gemini.py        cliente de IA (Gemini y reparto con la IA local)
  local_ai.py      Ollama en el PC
  supuestos.py     supuesto práctico y corrección
  leyes.py         BOE por artículos
  glosario.py      definiciones y subrayado
  calidad.py       preguntas reportadas y duplicados
  buscador.py      búsqueda global
  updater.py       actualización desde GitHub
  backup.py        copias de seguridad
  tests/smoke.py   prueba de humo que ejecuta GitHub Actions
  web/             interfaz web
android/           app Android
pi/, pc/           scripts de instalación
```

## Datos

El banco de preguntas de origen externo y los PDF del temario **no se incluyen** en el repositorio, porque no son contenido propio. El importador carga el banco si existe `server/data/preguntas_preparatic.json`; si no está, omite ese paso y el resto funciona igual.

## Puesta en marcha

La guía completa (instalación del servidor en la Raspberry, temario, APK) está en [INSTALACION.md](INSTALACION.md).
