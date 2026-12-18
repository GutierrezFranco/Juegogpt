# Pulso Flight — estado actual
Fecha: 18/12/2026. v0.2.

## Cambios y feedback real
Usuario confirmó que ambos teléfonos se conectaban y que el cabeceo respondía bien en v0.1, pero el alabeo estaba invertido. También reportó selección de texto, acelerador poco realista y gráficos demasiado básicos.
- Se conserva el signo de cabeceo y se invierte SOLO el alabeo del sensor. También hay inversión individual, zona muerta y sensibilidad configurables.
- Mando izquierdo: palanca vertical táctil con retención, topes y zona AB; alternativa por movimiento (mantener botón, inclinar, soltar para fijar), indicadores de tren y aerofreno confirmados por el host; timón y freno por pulsación sostenida.
- Bloqueo de selección, callout de iOS y menú contextual en los mandos. Wake Lock cuando está disponible; audio de clic y vibración solo donde el navegador lo permite.
- Cabina original modelada en 3D, instrumentos de textura dinámica, HUD, relieve montañoso procedural, agua, cielo con nubes procedurales, pista detallada, árboles instanciados y luces. No son imágenes fijas ni datos geográficos reales. Sonido sintetizado en capas, no grabaciones reales.
- Física de jet ficticio: sustentación, resistencia, gravedad, velocidad, ángulo de ataque, contacto con pista, alabeo por tasa, respuesta de motor y consumo de combustible simplificados. No pretende reproducir un F-16 ni sirve para instrucción real.
- Archivos separados: index.html/style.css, physics.js, controls.js, scene.js, main.js, tests/. Librerías locales copiadas de Pulso Arcade (sin modificar ese repo); PeerJS continúa como señalización gratuita externa. No requiere comprar módulos ni software.

## Pruebas
Ejecutar desde raíz:
- node tests/smoke.cjs (9 comprobaciones de despegue, reposo, giro, aterrizaje, impacto, frenado y ejes/sensores).
- node tests/scene-smoke.cjs (ensamblado real de geometrías de Three.js con renderizador simulado, llamadas de actualización de instrumentos y cámara).
- node --check en los cuatro módulos.
Se pasaron las pruebas anteriores. El entorno no tiene un binario Chromium operativo, por lo que no se ha validado el render WebGL ni el rendimiento real. Tampoco se midieron RTT de teléfonos, audio real, ni el nuevo movimiento de acelerador; el usuario debe probarlos. Los signos se verificaron frente a la matemática v0.1 y al feedback físico, no en un iPhone en este entorno.

## Uso
GitHub Pages de Juegogpt, desde main. Abrir https://gutierrezfranco.github.io/Juegogpt/?v=02 y escanear ambos QR NUEVOS; cerrar versiones previas en los celulares. Conectar y calibrar. En acelerador por movimiento, dar permiso adicional y mantener el botón de ajuste mientras se inclina.
Teclado alternativo: W/S potencia; ↓/↑ subir/bajar nariz, ←/→ alabeo, Q/E timón, G tren, B aerofreno, espacio freno, R reiniciar, Esc pausa. F11 o botón pantalla completa.
No se confirma publicación hasta que Pages termine el despliegue.

## Próximas etapas
1. Prueba de usuario v0.2, ajustar sensibilidad/marcha y aspecto en su RTX 4050. Revisar FPS y latencia.
2. Head tracking por webcam y mirada libre; calibración de amplificación y suavizado.
3. Mejorar gráficos: texturas, terreno realista estilo Sierras, nubes y materiales, detalles de cabina, sonido muestreado.
4. Sesión LAN robusta sin señalización pública, modelos de vuelo y escenarios originales más completos.
