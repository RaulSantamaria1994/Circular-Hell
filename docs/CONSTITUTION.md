# Constitución

## Objetivo

Circular Hell es un juego de mesa 4X digital para cuatro demonios, pensado para quien disfruta de los juegos de estrategia y no quiere estudiar un manual. Tiene éxito si una persona nueva entiende su turno en cinco minutos, si una partida de cuatro dura entre 90 y 120 minutos y si al terminar apetece jugar otra.

## Alcance

Entra:

- Partidas de cuatro demonios en un mismo dispositivo: de una a cuatro personas, y la IA lleva los demonios que falten.
- Ordenador y móvil con la misma aplicación web.
- Tablero de anillos concéntricos que giran, exploración, conquista, misiones, tecnologías, edificios, cartas y combate con dados.
- Partidas online entre personas que se conocen: una sala con enlace, en directo y con reloj. La IA juega por quien falta.
- Un motor de reglas separado de la pantalla, el mismo en el dispositivo y en el servidor.

Queda fuera:

- Cuentas, emparejar a desconocidos, clasificaciones y chat.
- Partidas online por turnos a lo largo de días.
- Aplicaciones de tienda para iOS y Android.
- Partidas con menos o más de cuatro demonios.

## Principios

- La regla más corta gana. Una regla nueva entra si crea una decisión interesante y se explica en una o dos frases.
- `docs/REGLAS.md` manda: si el código y las reglas no coinciden, uno de los dos se corrige en el mismo cambio.
- El motor es puro y determinista: con el mismo estado y la misma acción da el mismo resultado, y el azar sale de una semilla guardada en el estado.
- El motor decide qué es legal. La pantalla y la IA eligen entre acciones legales y no aplican reglas propias.
- La IA y la pantalla de cada persona ven solo lo que ese demonio puede ver.
- En una partida online decide el servidor. No se fía de nada que le llegue, y no envía a nadie lo que su demonio no puede ver.
- Del jugador se guarda lo mínimo: el apodo y una clave aleatoria de su dispositivo, que se borran con la sala.
- Los costes, valores y cantidades viven en un solo fichero de datos.
- Un cambio de equilibrio se justifica con el simulador, con su resultado antes y después.
- Todo se puede jugar con el dedo en una pantalla de 360 píxeles de ancho y con ratón en un ordenador.
- La documentación y los comentarios del código no citan issues ni pull requests.
