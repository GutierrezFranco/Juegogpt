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

## v0.4 — inmersión visual
- Nuevo terreno ficticio de valle, sierras (altura máxima muestreada 1995 m), embalse irregular y superficies con ruido a varias escalas; se conserva la ubicación y altura de pista y se usa el mismo heightfield para visuales y colisiones. El modelo aerodinámico y los controles estabilizados se mantienen.
- 4 texturas aéreas originales generadas como atlas por ImageGen y recortadas/optimizadas a archivos JPG (512 px): `assets/woodland.jpg`, `assets/granite.jpg`, `assets/meadow.jpg`, `assets/fields.jpg`. Se mezclan por pendiente, altitud y biomas, a escalas de mundo; si falla la carga se usan texturas temporales procedurales. No son imágenes satelitales de una región real. Prompt: atlas cuadrado 2×2, ortográfico fotográfico aéreo de bosque templado, granito con matorral, pradera seca/verde y cultivos; sin horizonte, textos, logos ni activos de juegos.
- Nubes volumétricas raymarched en cajas 3D independientes del avión, varias escalas/altitudes, viento visual, luz interna, sombras aproximadas sobre terreno y cirrus de gran altura. Tres opciones visuales de cobertura; no se simula meteorología física ni turbulencia meteorológica.
- Materiales con bump map, entorno de reflexión generado, iluminación direccional más contrastada, cúpula curva translúcida, paneles y etiquetas, mandos visibles animados según estado, elementos de pista, vehículos y más árboles/edificios. Campo visual configurable; límite de resolución interna por calidad para evitar renderizar 4K nativo sin querer.
- Sonido WebAudio sintetizado (ventilador, turbina, escape, poscombustión, viento, rodadura, tren, alerta de pérdida), atenuación de cabina respecto a exterior. No son grabaciones reales.
- Situación «Explorar las sierras»: empieza orientado al lago, ~980 m de altura. No exige completar objetivos. El mapa y recuperación original permanecen.
- Validación: `node tests/smoke.cjs`, `node tests/scene-smoke.cjs`, `node tests/host-smoke.cjs` y sintaxis. Se comprobaron maniobras, estabilidad, terreno, aproximación, posición real de nubes, deriva y selección de cielo/FOV. Se compiló y enlazó GLSL de terreno, agua, cielo, nube y cúpula con Mesa GLES llvmpipe. Se renderizaron muestras del paisaje (los shaders reales de entorno y geometría de Three, sin mallas PBR de cabina/pista/vegetación) en 960×540 y se ajustó contraste y nubes según ellas. El render completo WebGL y los FPS en Victus, el sonido en hardware y la conexión de teléfonos reales siguen pendientes de confirmación.
- Desarrollo reproducible opcional en Linux Mesa EGL: `node tests/export-shaders.cjs /tmp/shaders.json /tmp/preview.json scenic`, `python3 tests/gles-preview.py /tmp/shaders.json /tmp/preview.json /tmp/preview.jpg`. El último comando requiere numpy/Pillow si se quiere imagen; con solo el primer argumento hace compilación y enlace. El archivo JSON de vista previa puede pesar decenas de MB y no se publica.
- Webcam/head tracking, terreno cartográfico real, instrumentación completa y misiones originales permanecen para etapas siguientes; no se promete fidelidad a simuladores comerciales.

## v0.4.1 — hotfix WebGL2 de terreno invisible
El usuario mostró capturas reales de Chrome con la v0.4 a 52–53 FPS, nubes y objetos visibles pero terreno completamente ausente. Se reprodujo el error exacto compilando el shader con GLSL ES 3.00 (WebGL2): `illegal use of reserved word 'patch'`. Ese identificador era admitido por la prueba anterior GLSL ES 1.00, no por WebGL2. Se reemplazó por `biomePatch`. Se agregó prueba automática de compilación/enlace de los cinco shaders en ES 1.00 y ES 3.00 (`python3 tests/gles-preview.py /tmp/shaders.json --webgl2`). Ambas pasan. Se agregó modo terreno compatible manual y automático: si Three marca el shader como no compilable, se restaura un material estándar con textura y vértices coloreados sobre la misma geometría y altura. Test simula el fallo y comprueba el cambio. También se ajustó el acabado de paneles a colores sRGB convertidos a lineal, reduciendo reflejos excesivos, y se mejoró la lectura del HUD. La prueba real de la versión corregida sigue pendiente en el equipo del usuario.
