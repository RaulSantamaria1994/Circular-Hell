# Arquitectura

Circular Hell es una aplicación web que juega en local sin servidor. Un motor de reglas puro lleva la partida, una IA decide por los demonios sin persona y una interfaz en React dibuja lo que ve cada uno. Para jugar a distancia hay además un servidor de salas, con el mismo motor y la misma IA.

## Capas

`ui` → `online` → `ai` → `engine`. Cada capa importa solo de las que tiene a su derecha.

| Capa | Dónde | Qué hace |
| --- | --- | --- |
| `engine` | `src/engine` | Reglas, datos y estado. No conoce la pantalla ni la IA. |
| `ai` | `src/ai` | Elige una acción a partir de la vista de un demonio. |
| `online` | `src/online` | Lleva las salas para jugar a distancia. |
| `ui` | `src/ui` | Dibuja vistas, recoge toques y guarda la partida en el dispositivo. |

`tools/simulate.ts` usa `ai` y `engine` para jugar partidas sin pantalla, y `tools/online-check.ts` juega contra un servidor en marcha.

- Comando: `npm run lint`

El linter rechaza que una capa importe de las que tiene a su izquierda, y que `engine`, `ai` u `online` importen React. También rechaza `Date`, `window` y `document` en el motor. `Math.random` y `crypto` los busca un test en los ficheros del motor.

## Motor

| Función | Qué hace |
| --- | --- |
| `createGame({ seed, factions })` | Crea la partida. |
| `applyAction(state, action)` | Devuelve un estado nuevo, o el motivo del rechazo. No cambia el estado que recibe. |
| `remember(past, before, after)` | Devuelve los estados a los que se puede volver tras una acción. |
| `undo(state, to)` | Vuelve a uno de esos estados y lo anota en la crónica. |
| `legalActions(state)` | Enumera lo que puede hacer quien tiene que decidir. |
| `whyNot(state, action)` | Dice por qué una acción es ilegal, o `null`. |
| `decider(state)` | Dice a quién le toca decidir. |
| `viewFor(state, viewer)` | Recorta el estado a lo que ve un demonio. |

El estado es JSON: se guarda, se envía y se recupera sin pérdida. La semilla del azar vive dentro, así que la misma lista de acciones produce siempre la misma partida.

Cada ronda empieza eligiendo pecado. `state.sins` dice quién tiene cada uno y cuántas almas guarda, y `pickerOf` a quién le toca elegir, que sale de ahí y del Dominio. Mientras alguien elige, `decider` lo devuelve a él y solo `pick` es legal; el primer turno empieza con la última elección. `state.boons` tiene los pecados que quien juega aún puede aprovechar, el suyo y el que haya pagado. `boonFor` dice cuál ahorra una acción.

`state.wheel` es el giro que anuncia la rueda y `state.bids`, las almas puestas en la ronda, en orden. Qué girará lo dice siempre `leadingSpin`: lo usan el motor, la IA y la interfaz. Los dos son públicos.

Una batalla en curso está en `state.battle`: las tropas que marchan, las tácticas de cada bando y las rondas jugadas. Mientras dura, `decider` devuelve a quien le toca elegir táctica y ninguna otra acción es legal. `battle.ts` juega una ronda a partir de dos ejércitos, dos tácticas y la semilla, sin mirar el tablero. `tactics.ts` tiene las caras de los dados y las 15 tácticas, y `combat.ts` calcula qué ejército presenta cada bando, con sus poderes y edificios.

`viewFor` quita las manos y las misiones secretas de los rivales, las tácticas del otro bando, los mazos, los poderes que aún no han salido, la semilla, los giros futuros de la bolsa y el contenido de los sectores ocultos. Comprar una carta anota en la crónica quién compra, no qué carta es.

Los efectos que duran están en `state.effects`, cada uno con quien lo jugó, y se borran al empezar su turno. `areAdjacent` tiene en cuenta Cadena y Puente, así que el resto del motor, la IA y la interfaz no los miran aparte.

Deshacer es volver a un estado anterior guardado. `remember` compara el estado de antes y el de después de cada acción: si cambian el turno, el azar, los mazos o los sectores descubiertos, olvida todo lo guardado. Así una carta o un edificio nuevos no necesitan decir si se pueden deshacer. Por eso la mesa de poderes se repone al acabar el turno: si saliera otro al comprar, la compra no se podría deshacer. Los estados guardados no llevan la crónica, que nunca vuelve atrás.

`state.story` guarda lo que cuenta el final: de dónde ha sacado cada demonio su Dominio y la batalla entre dos demonios con más muertos. `story.ts` lo anota con cada suceso, porque la crónica solo conserva los 80 últimos. Es público: sale de sucesos que ven todos. Las partidas empezadas antes de que existiera no lo llevan, y su final sale sin esa parte.

Los números del juego están en `src/engine/data.ts`. Un test comprueba que [REGLAS.md](REGLAS.md) dice lo mismo.

## IA

`chooseAction(view, skill)` puntúa cada acción legal y se queda con la mejor. Recibe una vista y no el estado, así que no puede hacer trampas. No planifica más allá de la acción que elige.

Para una batalla no hay fórmula corta. `forecast.ts` la juega 40 veces con tácticas al azar y se queda con la media, siempre la misma para el mismo caso. La pantalla usa la misma función con 600 repeticiones para decir cuántas veces se gana. En mitad de una batalla, `tactics.ts` prueba cada táctica de la mano contra lo que podría llevar el rival, sin mirar su mano.

El nivel cambia solo cuántas opciones ve. `src/ai/skill.ts` descarta una parte antes de puntuar: el 60 % en «Fácil», el 30 % en «Normal» y ninguna en «Difícil». Lo descartado sale de un cálculo sobre la vista, sin azar, y no cambia hasta que cambian el turno o las misiones a la vista. Las reglas, los dados y los recursos son los mismos en todos los niveles. El nivel se guarda con la partida.

## Interfaz

- `useMatch.ts` lleva una partida local: aplica acciones, mueve la IA, decide quién mira la pantalla y guarda cada cambio.
- `Board.tsx` dibuja el tablero en SVG. Girar un anillo es una transformación de su grupo. `boardLayout.ts` dice dónde va cada cosa.
- `motion.ts` calcula qué hay que mover con los sucesos nuevos: fichas que marchan, caen o llegan, sectores que se descubren, edificios y la cosecha. El tablero enseña siempre el estado de después y lo que se mueve va encima, sin recoger toques, así que ninguna animación retrasa el juego ni puede dejar una ficha fuera de su sitio. Con una batalla que leer o el dispositivo por pasar, el tablero está tapado y los sucesos esperan. La IA espera a que lleguen sus tropas antes de la primera táctica. Las animaciones son de la hoja de estilos, y con «reducir movimiento» no hay ninguna.
- `useThrow.ts` lleva los dados de una ronda: esperan, se agitan al mantener pulsado el botón, ruedan al soltarlo y caen de uno en uno. El resultado ya lo ha decidido el motor. Hasta que caen, `BattleDialogs.tsx` no enseña nada que dependa de ellos, ni siquiera que la ronda es la última, y el fondo del diálogo tapa del todo la partida, que ya está como queda. Las rondas tiradas de la última batalla se guardan en el dispositivo, para no volver a tirarlas al recargar.
- `Game.tsx` une el tablero, el panel del sector, la mano y los diálogos.
- `BattleDialogs.tsx` dibuja la batalla: la elección de táctica, el resultado de cada ronda y el final. `battleText.ts` tiene los textos de tácticas y dados, y explica qué ha hecho cada uno en una ronda ya jugada. No decide nada: lee el resultado del motor, y un test compara las dos cosas en cientos de rondas.
- `Sins.tsx` dibuja la elección de pecado, lo que queda por aprovechar en el turno y los pecados de los rivales que se pueden usar.
- `Ending.tsx` dibuja el final: la clasificación, la historia de la partida y la revancha.
- `newMatch.ts` crea las partidas de este dispositivo, también la revancha: mismas personas y nivel, con otro tablero y otro orden de turno.
- `turn.ts` calcula cómo queda una partida local tras cada acción y al deshacerla.
- `useMatch.ts` lleva la partida local. Con varias personas, quién tiene el dispositivo no se guarda: al recargar, la partida pide a quién dárselo y la IA espera, para no enseñar lo secreto de nadie. Elegir pecado es público, así que el dispositivo no cambia de manos hasta el primer turno: mientras tanto `gathered` oculta las manos y las misiones secretas de todos.
- `guide.ts` contiene la partida guiada: sus lecciones, qué acción cumple cada una y qué toca hacer ahora. Lo aprendido se guarda con la partida, y deshacer una acción quita lo que enseñó. No limita lo que se puede hacer. `GuidePanel.tsx` la dibuja. Dentro de una batalla, los consejos salen de `battleGuide.ts`, que lee la vista y la ronda, y los enseña `BattleDialogs.tsx`.
- `sound.ts` decide qué suena y qué vibra con cada suceso del motor. Una batalla de quien mira la pantalla suena ronda a ronda, al caer los dados de cada una, y no al llegar el suceso. De los rivales suenan solo batallas, misiones y giros, más bajo, y se callan si aún suena algo.
- `audio.ts` toca las grabaciones de `src/ui/sounds/` con la API de audio del navegador. Las pide con el primer toque y no al abrir la página, y con el sonido apagado no descarga ninguna. Un efecto sin su grabación se queda callado y el juego sigue. El ambiente son cuatro capas que dan vueltas; `tensionOf` dice cuánto falta para el final, y con eso entran los violonchelos y el latido. Los efectos y el ambiente tienen cada uno su volumen, que recuerda el dispositivo.
- `help.ts` explica lo que se ve en la partida: qué hay en un sector, la ficha de cada demonio y la rueda. Escribe a partir de la vista y de los datos, así que no puede contar lo que esa persona no ve, y un edificio nuevo sale sin tocarlo. `HelpPanel.tsx` lo dibuja en desplegables y tiene `Why`, el motivo de un botón apagado. Ningún motivo va en `title`, que con el dedo no se ve.
- `Wheel.tsx` tiene la ventana de la rueda, que cualquiera puede abrir en cualquier momento, y el panel para pujar. El panel va debajo del tablero, que enseña cómo quedaría el giro. Cada toque pone un alma y es una acción aparte, así que se deshacen de una en una.
- `Rules.tsx` enseña las reglas por capítulos. El primero reúne todos los símbolos y sale de `glossary.ts`: un dibujo nuevo sin explicar no compila.
- `art.tsx` reparte los grabados de `src/ui/art/`: el retrato entero de cada demonio, su cara para tamaños pequeños, las tropas y un dibujo por carta, pecado, poder y edificio. Estos últimos van en carpetas y se llaman como lo que ilustran: el juego los junta solo y un test avisa si falta alguno. Son solo tinta sobre transparente (el Coloso trae además el fondo negro), así que valen sobre el papel y sobre el color de cualquier demonio. El fondo de cada ficha es el color de su dado, que es lo que distingue a las tropas en el móvil. Los símbolos de `icons.tsx` quedan para el tablero, para los tamaños pequeños y para todo lo demás. El de un pecado o un edificio va también junto a su nombre, para reconocerlo en el tablero. De dónde sale cada imagen: [CREDITOS.md](CREDITOS.md).
- `text.ts` contiene todos los nombres y textos del juego, y toma los números de los datos.

Las fuentes y las imágenes van dentro de la aplicación, que no pide nada a otros servidores.

`npx vite build --mode single` genera `dist-single/index.html`, un solo fichero que contiene el juego entero.

## Modo online

La pantalla de la partida es la misma en local y a distancia. En local la lleva `useMatch.ts`; a distancia, `useRoom.ts`, que envía acciones y recibe vistas. Las dos devuelven lo mismo, `MatchControls`, y `Game.tsx` no sabe cuál tiene detrás.

| Fichero | Qué hace |
| --- | --- |
| `src/online/protocol.ts` | Los mensajes entre la pantalla y el servidor, y su comprobación. |
| `src/online/room.ts` | Las reglas de la sala: asientos, reloj, ausencias y qué ve cada uno. Es código puro, y recibe la hora y el azar como datos. |
| `src/online/worker.ts` | El servidor en Cloudflare: conexiones, alarma y disco. |
| `src/ui/connection.ts` | Mantiene la conexión: se presenta, comprueba cada 20 segundos que sigue viva y vuelve a entrar si se corta. |
| `src/ui/useRoom.ts` | Convierte lo que dice el servidor en una partida que `Game.tsx` puede dibujar. |
| `src/ui/Online.tsx` | La sala de espera y los avisos de que no se puede entrar. |

La interfaz importa de `src/online` solo los mensajes, y el linter lo comprueba.

Cada sala es un Durable Object, un servidor pequeño con su propio disco. Guarda la sala entera en cada cambio y se duerme entre mensajes, así que una partida sobrevive a un reinicio.

### Entrar

1. `POST /api/rooms` crea la sala y devuelve su código, de 12 caracteres al azar. Quien tiene el código puede entrar. En el enlace va detrás de `#`, que el navegador no envía al abrirlo. La conexión con la sala sí lo lleva en su dirección, y por eso los registros del servidor están apagados.
2. El dispositivo abre un WebSocket en `/api/rooms/CÓDIGO` y se presenta con `hello` y una clave aleatoria que inventa él. No hay cuentas: la clave es lo que permite recuperar el demonio al volver, y el servidor no la envía nunca.
3. Cada persona se sienta con `sit`. Cualquiera sentado empieza la partida con `start`. Un demonio que lleva la IA se puede ocupar también a mitad de partida, pero quien ya ha llevado uno en esa partida solo puede volver al suyo.

### Jugar

El servidor es el único que tiene el estado completo. `parseMessage` descarta lo que no entiende y los campos de más. Después `handle` comprueba que actúa quien devuelve `decider` y que la acción se eligió sobre la última jugada, y la pasa a `applyAction`. Tras cada cambio, cada dispositivo recibe la sala y su `viewFor`. Quien no está sentado ve los asientos y no la partida.

El servidor saca una semilla nueva de 128 bits para repartir y otra para cada acción. En local la semilla es un número de 32 bits, que alguien podría averiguar probando todos hasta dar con su propia mano.

Los estados a los que se puede volver están en la sala, y cada dispositivo sabe solo si puede deshacer. `undo` pasa por las mismas comprobaciones que una acción y no devuelve tiempo. No se deshace lo que juega la IA por ti ni lo que hizo quien ocupaba antes tu asiento.

### Revancha

Con la partida acabada, cualquiera sentado envía `rematch`. La sala vuelve a la espera con el mismo enlace, el mismo nivel de la IA y cada persona en su demonio. Volver al inicio desde el final envía `leave`: el nombre sigue en el final de los demás, y el demonio queda libre si hay revancha. Quien se ha desconectado sin salir conserva el suyo, aunque la IA jugara por él. Sin conexión no se puede dejar libre, y el final avisa antes de salir.

El servidor borra la partida anterior al volver a la espera. Quien aún lee el final lo conserva en su pantalla (`follow`, en `useRoom.ts`) hasta que pide la revancha, sale o empieza la partida nueva.

### Reloj y ausencias

- Un turno dura 3 minutos. Para elegir pecado hay 45 segundos, aparte del turno.
- Quien es atacado tiene 45 segundos para elegir táctica en cada ronda. Mientras tanto, el turno del atacante se para.
- Si alguien se cae en mitad de una batalla, la IA elige por él y la batalla sigue.
- La IA juega por quien agota su tiempo o lleva 20 segundos desconectado cuando le toca. Al volver recupera su demonio, con 30 segundos como mínimo si es su turno. Ese mínimo se da una vez por turno: gastado y sin tiempo, sigue la IA y la persona recupera el mando en el turno siguiente.
- Sin nadie conectado el tiempo se para. A los 7 días la sala se borra. Una sala sin nada pendiente se mira una vez al día, por si un reinicio cortó las conexiones sin avisar.

`dueAt` dice cuándo hay que volver a mirar la sala y `tick` hace lo que toque a esa hora. El servidor pone una sola alarma con ese dato y no usa temporizadores, porque al dormirse los perdería.

### Límites

| Qué | Cuánto | Dónde está |
| --- | --- | --- |
| Crear salas | 10 por minuto | `wrangler.jsonc` |
| Entrar en una sala | 40 veces por minuto | `wrangler.jsonc` |
| Mensajes a una sala | 600 cada 10 minutos | `TRAFFIC`, en `room.ts` |
| Conexiones a una sala | 16 | `worker.ts` |
| Tamaño de un mensaje | 2 KB | `protocol.ts` |

Los dos primeros cuentan por conexión a Internet, así que los comparte toda la casa: con IPv6, donde cada dispositivo tiene su dirección, cuentan los cuatro primeros grupos (`network.ts`). Son aproximados: Cloudflare cuenta en cada ciudad por separado. Al pasarse, la portada pide esperar un minuto, y una conexión rechazada se vuelve a intentar sola.

El tercero cuenta los mensajes de todos y se guarda con la sala, para no olvidarse cuando se duerme: en cada cambio y cada 20 mensajes. Una pausa puede perdonar los últimos 19.

Al pasarse, el servidor corta a quien envía. Quien tenga el enlace puede dejar así fuera a los demás, y mientras tanto la IA juega por ellos. El juego online está pensado para gente que se conoce.

Una partida gasta unas 450 acciones, y pensar una jugada de la IA cuesta unos 9 ms de media y 200 como mucho. El plan gratuito de Cloudflare permite 100.000 escrituras al día, y cada acción gasta dos: la sala y su alarma. Un mensaje que no cambia nada solo gasta cuando toca guardar la cuenta.

Sin cuentas, nada impide que alguien entre con dos navegadores y lleve dos demonios.

Si cambia `STATE_VERSION`, las partidas en curso se borran.

### Comprobarlo

`npm run online` arranca el servidor en el ordenador, sin cuenta. `npm run online:check` juega contra él una partida entera por la red. [PUBLICAR.md](PUBLICAR.md) explica cómo ponerlo en Internet.

El juego en un solo fichero se abre sin servidor, así que no ofrece jugar a distancia.
