# Pulso Flight — estado del proyecto
Fecha: 18/12/2026. Versión 0.1 alpha. Repositorio independiente de Pulso Arcade.
## Entrega
- index.html: juego web estático con Three.js r128, PeerJS 1.5.4 y QRCodeJS 1.0.0 desde CDN.
- Host Chrome + HDMI; dos roles de celular por QR: stick (orientación, calibración, zona muerta y curva expo) y acelerador táctil (timón, tren, aerofreno, freno, pausa).
- Teclado alternativo. Pista, vuelo libre, terreno procedural, cabina SVG/HUD, indicadores, audio sintetizado, FPS y RTT. Física simplificada a paso fijo de 120 Hz; no es JSBSim ni un modelo certificado de F-16.
- Si se pierde señal de un mando ya conectado, pausa; reconexión manual por botón.
## Pruebas ejecutadas
- Smoke tests de física: reposo sin potencia, despegue a potencia plena y giro en vuelo: 3/3 correctos en entorno JS.
- Sintaxis del script de navegador: válida.
- No se ejecutó el render con Chromium ni la conexión real: el entorno no resolvió DNS de GitHub/CDN. FPS, sensor físico, audio, aterrizaje y red quedan sin validar.
## Publicación
GitHub Pages desde main / (root), HTTPS. Si no está habilitado: Settings > Pages > Deploy from a branch > main > / (root) > Save. El conector GitHub no expone configuración de Pages y Vercel no devolvió equipos disponibles. No afirmar que está publicado hasta comprobarlo.
## Próximas prioridades
1. Probar en PC/HDMI y dos teléfonos, calibración y signos de los ejes; ajustar ergonomía, tasa de paquetes y latencia. Añadir test de desconexión/reconexión y de aterrizaje.
2. Eliminar dependencias públicas de señalización con una opción local HTTPS, si es viable sin empeorar instalación. No asumir RTT ni 60 FPS medidos.
3. Mejorar física, controles fly-by-wire simplificados, suelo y límites del mundo; sustituir HUD SVG por cabina 3D, terreno realista y cielo.
4. Head tracking webcam, sonido muestreado, clima, opciones de accesibilidad y rendimiento.
## Decisiones
Juego original, no DCS ni compras. Priorizar inmersión y 1080p/60 FPS como objetivo, no garantía. No tocar GutierrezFranco/pulso-arcade. Mantener cambios pequeños, testeables y documentados.
