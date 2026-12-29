# Arquitectura

Circular Hell es una aplicación web sin servidor. Un motor de reglas puro lleva la partida, una IA decide por los demonios sin persona y una interfaz en React dibuja lo que ve cada uno.

## Capas

`ui` → `ai` → `engine`. Cada capa importa solo de las que tiene a su derecha.

| Capa | Dónde | Qué hace |
| --- | --- | --- |
| `engine` | `src/engine` | Reglas, datos y estado. No conoce la pantalla ni la IA. |
| `ai` | `src/ai` | Elige una acción a partir de la vista de un demonio. |
| `ui` | `src/ui` | Dibuja vistas, recoge toques y guarda la partida en el dispositivo. |

`tools/simulate.ts` usa `ai` y `engine` para jugar partidas sin pantalla.

- Comando: `npm run lint`

El linter rechaza que `engine` importe de `ai`, de `ui` o de React, y que `ai` importe de `ui` o de React. También rechaza `Date`, `window` y `document` en el motor. `Math.random` y `crypto` los busca un test en los ficheros del motor.

## Motor

| Función | Qué hace |
| --- | --- |
| `createGame({ seed, factions })` | Crea la partida. |
| `applyAction(state, action)` | Devuelve un estado nuevo, o el motivo del rechazo. No cambia el estado que recibe. |
| `legalActions(state)` | Enumera lo que puede hacer quien tiene que decidir. |
| `whyNot(state, action)` | Dice por qué una acción es ilegal, o `null`. |
| `decider(state)` | Dice a quién le toca decidir, también en mitad de una batalla. |
| `viewFor(state, viewer)` | Recorta el estado a lo que ve un demonio. |

El estado es JSON: se guarda, se envía y se recupera sin pérdida. La semilla del azar vive dentro, así que la misma lista de acciones produce siempre la misma partida.

`viewFor` quita las manos y las misiones secretas de los rivales, los mazos, la semilla, los giros futuros de la bolsa, el contenido de los sectores ocultos y la carta que ha elegido quien ataca.

Los números del juego están en `src/engine/data.ts`. Un test comprueba que [REGLAS.md](REGLAS.md) dice lo mismo.

## IA

`chooseAction(view, skill)` puntúa cada acción legal y se queda con la mejor. Recibe una vista y no el estado, así que no puede hacer trampas. No planifica más allá de la acción que elige.

El nivel cambia solo cuántas opciones ve. `src/ai/skill.ts` descarta una parte antes de puntuar: el 60 % en «Fácil», el 30 % en «Normal» y ninguna en «Difícil». Lo descartado sale de un cálculo sobre la vista, sin azar, y no cambia hasta que cambian el turno o las misiones a la vista. Las reglas, los dados y los recursos son los mismos en todos los niveles. El nivel se guarda con la partida.

## Interfaz

- `useMatch.ts` lleva la partida: aplica acciones, mueve la IA, decide quién mira la pantalla y guarda cada cambio.
- `Board.tsx` dibuja el tablero en SVG. Girar un anillo es una transformación de su grupo.
- `Game.tsx` une el tablero, el panel del sector, la mano y los diálogos.
- `guide.ts` contiene la partida guiada: sus lecciones, qué acción cumple cada una y qué toca hacer ahora. Lo aprendido se guarda con la partida. No limita lo que se puede hacer. `GuidePanel.tsx` la dibuja.
- `sound.ts` decide qué suena y qué vibra con cada suceso del motor, y genera los sonidos con la API de audio del navegador. No hay ficheros de audio. El aviso de que te atacan lo pide `useMatch.ts`, porque el motor no anota que espera tu carta. De los rivales suenan solo batallas, misiones y giros, más bajo, y se callan si aún suena algo. El dispositivo recuerda si está apagado.
- `text.ts` contiene todos los nombres y textos del juego, y toma los números de los datos.

Las fuentes van dentro de la aplicación, que no pide nada a otros servidores.

`npx vite build --mode single` genera `dist-single/index.html`, un solo fichero que contiene el juego entero.

## Camino al modo online

El motor no cambia. Lo nuevo es un servidor que:

1. Guarda el estado completo y es el único que lo tiene.
2. Recibe acciones, comprueba que quien las envía es quien devuelve `decider` y las pasa a `applyAction`.
3. Envía a cada persona su `viewFor` después de cada cambio.
4. Mueve con `chooseAction` los demonios sin persona o sin conexión.

En la interfaz cambia `useMatch.ts`, que pasa a enviar acciones y recibir vistas. El tablero, los paneles y la mano ya trabajan con vistas.

Quedan por decidir las cuentas, las salas, el tiempo por turno y qué pasa si alguien se va.
