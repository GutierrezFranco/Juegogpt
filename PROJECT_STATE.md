# Pulso Flight — v0.3
18/12/2026 — proyecto original de simulación de vuelo en navegador.

## Objetivo
Una experiencia inmersiva original para HP Victus RTX 4050 conectada por HDMI al TV, con ambos celulares como mandos. Sin compras ni instalaciones obligatorias; no copiar assets, cabinas o juegos existentes. El feedback fue que v0.2 se sentía demasiado arcade, parecía lento, no permitía maniobras completas, retractaba tren en tierra, se perdía la pista y había que estrellarse para volver.

## Cambios de v0.3
- Nueva física de jet ficticio: estado de velocidad en tres dimensiones, orientación por cuaternión, fuerzas aerodinámicas y gravedad, resistencia, empuje con poscombustión y respuesta de momento/inercia. Integración a 120 Hz, sin topes Euler. Controles de tasa y asistencia de ángulo de ataque simplificadas, no un modelo validado de F-16. Límites de fuerza por jugabilidad. Velocidad indicada, real y Mach.
- Alabeo continuo, inversión, loop y giros sostenidos. Se conserva calibración de sensores de v0.2 y posibilidad de invertir ejes.
- Bloqueo de retracción del tren en tierra; transición de 1.8 segundos; despegue, contacto y frenado con condiciones de velocidad, posición, actitud y tren. Impactos terminan vuelo con aviso.
- Navegación: mapa dinámico orientado al norte, pista y trayectoria de aproximación, posición del avión, rumbo y distancia a base, altura sobre terreno, TAS km/h y Mach. HUD con indicaciones a base y vector de trayectoria.
- Selección de escenario: despegue, vuelo libre, rasante, acrobacia, aproximación con tren abajo y descenso. Reiniciar y regresar directamente a aproximación por mando izquierdo; R repite último escenario.
- Nueva escena de 64 x 64 km de terreno procedural por tiles con LOD, texturas, campos, sierras, lago, caminos, pueblo y vegetación densa cerca de pista. Se añade avión exterior original, tren móvil y efecto de poscombustión, cámara de persecución. Mirada libre por mouse, teclado y botones del mando derecho. No son datos reales de Córdoba ni assets fotorrealistas.
- Sonido sintetizado en capas de v0.2; no grabaciones definitivas. Sigue PeerJS por señalización externa, no servicio LAN autónomo. No webcam/head tracking automático todavía. Sin compras ni instalaciones.

## Pruebas reproducibles
- `node tests/smoke.cjs`: 17 checks, reposo, despegue (346 m al cabo de 22 s con input de prueba), giro, limitaciones de tren, transición, aterrizaje, contacto sin tren, frenado, roll completo a ambos lados, loop completo, ruta de retorno, aproximación, vuelo 60 s (TAS 1279 km/h simulado), sensores.
- `node tests/scene-smoke.cjs`: geometría real de Three.js, texturas y cámara renderizadas mediante mock; posición y cuaternión (incluida inversión) y cámara exterior. No valida WebGL, FPS ni calidad visual real.
- `node --check` en módulos JS.
- Aún no validado el aspecto final ni funcionamiento de v0.3 en RTX 4050/iPhone reales; se requieren pruebas físicas. No certificación, no simulador de instrucción.

## Uso
https://gutierrezfranco.github.io/Juegogpt/?v=03 — esperar despliegue GitHub Pages. Reabrir en Chrome y escanear los QR nuevos.
W/S potencia; ↓/↑ cabeceo; ←/→ alabeo; Q/E timón; G tren; B aerofreno; espacio freno; R reinicia; C cámara; J/L/I/K mirada; 0 centrar; Esc pausa; F11 pantalla completa.
En celular derecho, calibrar en posición cómoda; en izquierdo, subir potencia y confirmar tren. Para practicar aterrizaje elegir aproximación desde menú o control izquierdo. 

## v0.3.1 — estabilidad y diagnóstico
- Respuesta al feedback: oscilación vertical y temblor. Eliminada vibración sinusoidal constante (opcional buffet pequeño solo durante pérdida, desactivado por defecto).
- Filtrado de ejes de celulares en host con histéresis cerca del centro y filtro temporal independiente de FPS, conservando signos y sensibilidad. El teclado no pasa por ese filtro.
- Interpolación de posición y cuaternión entre pasos físicos de 120 Hz para un render más uniforme. No se cambian los coeficientes del avión ni se fuerza un horizonte fijo.
- Prueba de estabilidad sin mandos: inicia vuelo libre, potencia fija, entradas neutras, asistencia activada, sin vibración; conserva los mandos conectados y permite salir seleccionando otra situación. Panel opcional con ejes crudos y aplicados, actitud, tasa de cabeceo, velocidad vertical y tiempo de frame.
- Tests previos más nuevas comprobaciones de ruido, liberación del joystick, independencia de FPS, estabilidad neutral, cámara y ciclo completo de modo diagnóstico (`node tests/host-smoke.cjs`). En la prueba numérica de vuelo libre a mando neutro, tasa máxima de cabeceo después de 3 s: 0.029°/s; no implica que el vuelo o pantalla física real estén validados.
- Pendiente: confirmar en la Victus y celulares reales, localizar cualquier temblor restante con los valores de diagnóstico y luego comenzar salto gráfico. No se agregaron gráficos ni head tracking en este parche.
