# OpoTest TIC

Plataforma de **tests de aprendizaje continuo** para las oposiciones TIC de la Administración (A1, A2 GSI y C1 TAI). Servidor en Python autoalojado en una Raspberry Pi, con web y app Android, que combina un banco de preguntas, el temario indexado y generación de preguntas con IA.

## Qué hace

- **Tests configurables** por temario, bloque, tema, escala y origen, con corrección al momento o al final y penalización por fallo como en el examen real.
- **Repaso inteligente (FSRS)**: cada fallada vuelve justo antes de que se olvide, con intervalos que crecen al acertar y retención objetivo configurable.
- **Simulacro de examen**: 100 preguntas repartidas por bloques, cuenta atrás de 90 minutos, corrección automática al agotarse el tiempo y nota por bloque.
- **Fichas de conceptos**: la IA convierte cada fallada en una tarjeta con el dato clave, generada en lotes en segundo plano y repasada con FSRS.
- **Mapa de temas**: dominio y olvido por tema en una cuadrícula de colores; los tests rápidos priorizan los temas débiles.
- **Supuesto práctico**: catálogo de supuestos extraído por IA de los PDF de preparación, redacción con cuenta atrás y fotos de diagramas, y corrección con los criterios oficiales del INAP (rúbrica de 50 puntos) apoyada en soluciones de referencia y apuntes indexados.
- **Leyes por artículos**: descarga del texto consolidado vigente desde la API de datos abiertos del BOE, troceo por artículos y preguntas literales generadas por IA con cita del artículo.
- **Precarga continua y glosario**: con el PC encendido se precargan explicaciones con esquema y definiciones de términos, que se muestran subrayados en el enunciado y las opciones; pantalla de estado con barras de progreso y pausa.
- **Bloqueo de escalas**: excluir de golpe todas las preguntas de A1, A2 o C1.
- **Copias de seguridad y actualización desde la app**: copia nocturna de la base de datos (con envío opcional a otro equipo por SSH y restauración en un toque) y actualización del servidor con `git pull` desde Ajustes.
- **IA local opcional**: la Raspberry puede delegar parte del trabajo de IA en un modelo de Ollama en un PC con GPU a través de Tailscale, con Gemini como respaldo automático.
- **Modo 5 minutos y widget de Android** con el progreso del día y acceso directo a una sesión corta.
- **Revisión con tres fuentes** en cada pregunta: fragmentos del temario con las palabras resaltadas, resultados de búsqueda y una explicación generada por IA que valida la respuesta del banco.
- **Preguntas nuevas con IA (Gemini)** a partir del temario y de tus fallos, centradas en los temas que peor llevas. Cada pregunta generada pasa por un segundo modelo que la resuelve a ciegas y descarta las ambiguas o demasiado fáciles.
- **Dificultad adaptativa**: el nivel de las preguntas de IA sube o baja según tu rendimiento.
- **Temario buscable**: indexación de PDFs, con OCR para los escaneados, procesado en segundo plano a baja prioridad.
- **Estadísticas**: actividad diaria, temas más fallados, resultados por bloque y escala, rachas y franja horaria de mejor rendimiento.

## Capturas

<table>
  <tr>
    <td align="center"><img src="docs/capturas/hoy.png" width="200" alt="Hoy: objetivo diario de preguntas y accesos rápidos a repaso, preguntas nuevas y test rápido"></td>
    <td align="center"><img src="docs/capturas/test.png" width="200" alt="Nuevo test: filtros por temario, escala y origen, y generación de preguntas con IA"></td>
    <td align="center"><img src="docs/capturas/pregunta.png" width="200" alt="Pregunta corregida con explicación y fuentes del temario, internet e IA"></td>
    <td align="center"><img src="docs/capturas/repaso.png" width="200" alt="Repaso espaciado de las preguntas falladas"></td>
  </tr>
  <tr>
    <td align="center">Hoy</td>
    <td align="center">Nuevo test</td>
    <td align="center">Pregunta corregida</td>
    <td align="center">Repaso espaciado</td>
  </tr>
</table>

## Arquitectura

```
 Temario (PDF) ──► OCR / extracción de texto ──┐
 Banco de preguntas ──► importador ────────────┤
                                               ▼
                         Servidor Python (Raspberry Pi)
                         ├─ API (Starlette) + SPA web
                         ├─ lógica de tests y repaso espaciado
                         ├─ generación y revisión con Gemini
                         └─ SQLite
                                   │  Tailscale
                                   ▼
                     App Android (Java): web + avisos nativos
```

## Tecnologías

- **Backend**: Python 3, Starlette, SQLite.
- **IA**: API de Gemini para generación, revisión y explicación de preguntas.
- **Procesado de documentos**: poppler y Tesseract OCR (español).
- **Frontend**: SPA en HTML, CSS y JavaScript sin frameworks.
- **App**: Android nativo en Java, con servicio de sondeo y notificaciones.
- **CI/CD**: GitHub Actions compila y publica la APK.
- **Infraestructura**: Raspberry Pi, servicios `systemd`, Tailscale.

## Estructura

```
server/
  app.py        API y rutas
  logic.py      tests, puntuación y repaso espaciado
  gemini.py     generación y revisión con IA
  ingest.py     indexación y OCR del temario
  importer.py   carga del catálogo y del banco de preguntas
  web/          interfaz web
android/        app Android
pi/, pc/        scripts de instalación
```

## Datos

El banco de preguntas de origen externo **no se incluye** en el repositorio, porque no es contenido propio. El importador lo carga si existe `server/data/preguntas_preparatic.json`; si no está, omite ese paso y el resto de la importación continúa.

## Puesta en marcha

La guía completa (instalación del servidor en la Raspberry, temario, APK) está en [INSTALACION.md](INSTALACION.md).
