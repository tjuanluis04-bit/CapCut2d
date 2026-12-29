# CONTROL_DE_PROGRESO.md

1. Nombre del proyecto: CapaCut 2D (`capacut-2d`)
2. Objetivo general: Editor táctil offline en Android para recortar imágenes con pincel en capas PNG con canal alfa y exportar recursos listos para animación 2D.
3. Arquitectura seleccionada: Alternativa A — Aplicación web (HTML, CSS, JS, Canvas 2D, IndexedDB) empaquetada como APK con Capacitor.
4. Estructura actual de archivos:
   - CONTROL_DE_PROGRESO.md
   - package.json
   - capacitor.config.json
   - .github/workflows/build.yml
   - www/manifest.json
   - www/index.html
   - www/css/variables.css
   - www/css/base.css
   - www/css/layout.css
   - www/css/components.css
   - www/js/theme.js
   - www/js/router.js
   - www/js/app.js
   - www/js/storage/db.js
   - www/js/engine/history-manager.js
   - www/js/engine/layer-manager.js
   - www/js/engine/brush-engine.js
   - www/js/engine/exporter.js
5. Etapas totales: 10 (Etapa 0 a Etapa 9)
6. Etapas completadas: Etapa 0, Etapa 1, Etapa 2, Etapa 3, Etapa 4, Etapa 5, Etapa 6, Etapa 7, Etapa 8
7. Etapa actual: Etapa 8 (cerrada)
8. Archivos creados:
   - Etapa 1: CONTROL_DE_PROGRESO.md, package.json, capacitor.config.json, www/manifest.json
   - Etapa 2: www/index.html, www/css/variables.css, www/css/base.css, www/css/layout.css, www/css/components.css, www/js/theme.js, www/js/router.js, www/js/app.js
   - Etapa 3: www/js/storage/db.js, www/js/engine/history-manager.js, www/js/engine/layer-manager.js, www/js/engine/brush-engine.js
   - Etapa 4: www/js/engine/exporter.js
   - Etapa 8: .github/workflows/build.yml
9. Archivos modificados: CONTROL_DE_PROGRESO.md
10. Funcionalidades implementadas: Editor completo con IndexedDB, pincel cortar/restaurar, lazo, refinado de borde, pivots X/Y, exportación PNG/JSON/respaldo y workflow de compilación APK en GitHub Actions.
11. Funcionalidades verificadas: Estructura del workflow y rutas de salida verificadas estáticamente; la existencia del APK final depende de la primera ejecución exitosa en GitHub Actions.
12. Problemas detectados: El APK `release` sin firmar (`app-release-unsigned.apk`) no se puede instalar directamente en Android sin firma previa; para pruebas e instalación directa se debe usar `debug` (`app-debug.apk`) o configurar firma.
13. Problemas resueltos: Configuración automatizada de Capacitor Android y `minSdkVersion = 24` en CI.
14. Tareas pendientes:
    - Auditoría final del proyecto (Etapa 9).
15. Próxima acción exacta: Ejecutar la auditoría final (Etapa 9) y revisar el reporte de estado real.
16. Decisiones que no deben modificarse:
    - Procesamiento 100 % local/offline sin subida de imágenes a servidores.
    - Carpeta web principal en `www/` con `webDir: "www"`.
    - Mantener compatibilidad con edición manual en Spck Editor.
17. Dependencias y versiones relevantes:
    - `@capacitor/core`: `^6.0.0`
    - `@capacitor/cli`: `^6.0.0`
    - `@capacitor/android`: `^6.0.0`
    - Node.js `20`, JDK `21` (Temurin), Android minSdkVersion `24`.
