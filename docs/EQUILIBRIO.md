# Equilibrio

El simulador juega partidas completas entre cuatro IA y cuenta quién gana, cuánto duran y de dónde sale el Dominio.

```bash
npm run simulate -- 720 3
```

El primer número son las partidas y el segundo, la semilla. Las partidas recorren los 24 órdenes de turno posibles para que ninguna facción juegue siempre en el mismo puesto.

## Límites

- Cada facción gana entre el 18 % y el 32 % de las partidas.
- La duración media estimada está entre 90 y 120 minutos.

## Resultado

720 partidas con cada semilla:

| Medida | Semilla 3 | Semilla 11 |
| --- | --- | --- |
| Gana Baal | 22,9 % | 24,3 % |
| Gana Mammón | 31,8 % | 28,2 % |
| Gana Belcebú | 21,0 % | 23,5 % |
| Gana Leviatán | 24,3 % | 24,0 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 27,1 / 23,8 / 22,2 / 26,9 % | 25,3 / 25,4 / 23,5 / 25,8 % |
| Rondas, media | 10,7 | 10,7 |
| Minutos estimados, media | 101 | 101 |
| Minutos estimados, 80 % central | 83 a 120 | 83 a 119 |
| Ventaja media del ganador | 6,8 | 7,1 |

De cada 100 de Dominio, 50 salen de misiones públicas, 36 de secretas y 14 del Trono. Cada demonio cumple entre 6 y 7 misiones por partida, y quien gana, casi 8. Hay unas 43 batallas por partida, siete de cada diez entre demonios, y quien ataca gana el 84 %.

Cada demonio investiga entre 4 y 5 de los 9 niveles, así que elige.

## Azufre

Jugando con personas, el azufre rebosaba mientras las almas escaseaban. La ciudadela pasó de 2 a 1, los filones dan entre 1 y 3 en vez de entre 1 y 4, y Tributo de fuego pide 6 en vez de 8.

| Por turno y demonio, desde la ronda 9 | Antes | Ahora |
| --- | --- | --- |
| Azufre cosechado | 4,9 | 3,4 |
| Azufre sin gastar al acabar el turno | 5,1 | 2,9 |
| Turnos que acaban con 8 azufres o más | 22 % | 9 % |
| Almas sin gastar al acabar el turno | 5,6 | 5,5 |

Con ese recorte y tecnologías de 3, 5 y 8, cada demonio investigaba 4 niveles en vez de 5,5, y solo 0,3 de nivel III en vez de 0,8. Con 3, 4 y 6 investiga 4,3 y 0,6, y sobra aún menos azufre. A cambio, se juegan menos cataclismos, 1,8 en vez de 2,1 por demonio.

La IA gasta en cuanto puede. A una persona que ahorra le sobrará más que en esta tabla.

## Defensa y giro

| Uso | Antes | Ahora |
| --- | --- | --- |
| Bastiones construidos por partida, entre los cuatro | 0,6 | 1,8 |
| Torbellino, veces por partida | 0,16 | 0,73 |
| Rueda trucada, veces por partida | 0,12 | 0,25 |

Rueda trucada llegó a 0,31 antes de recortar el azufre.

Las defensas del Bastión no cambiaron el porcentaje de ataques rechazados entre demonios, que siguió en un 16 %. Con los edificios que defienden su sector es el 19 %. La IA solo ataca lo que puede ganar: si un sector se defiende mejor, busca otro. Lo que cambia es cuánto dura un sector. En 180 partidas, su dueño perdió antes de su turno siguiente el 9 % de los sectores con Bastión y de 3 a 5 tropas, y el 12 % de los que no lo tenían con las mismas tropas. Con 1 o 2 tropas fue el 26 % y el 32 %.

Los sectores vecinos de un Bastión se perdieron casi igual que los que lo tienen: el 8 % y el 26 %. En una medida anterior no se notaba diferencia, así que conviene tomarlo con cautela.

## Edificios

Casi nadie levantaba Minas ni edificios especiales: costaban más de lo que devolvían. Ahora cuestan 1 azufre menos, hacen efecto al construirse, suman +2 por nivel a la defensa de su sector, y la Mina suma 2 por nivel en vez de multiplicar.

| Construidos por partida, entre los cuatro | Antes | Ahora |
| --- | --- | --- |
| Mina | 0,4 | 1,2 |
| Altar | 0,4 | 0,9 |
| Coliseo | 0,3 | 0,8 |
| Forja | 1,2 | 1,7 |
| Pandemónium | 0,2 | 0,4 |
| Bastión | 2,1 | 1,8 |
| Portal | 2,6 | 2,4 |

Parte de la subida viene de que la IA valora más estos edificios. Para medir si compensan, un demonio jugó de forma distinta a los otros tres en 480 partidas, 120 por asiento. Sin diferencia ganaría el 25 %, con un margen de unos 4 puntos.

| Ese demonio | Gana antes | Gana ahora |
| --- | --- | --- |
| Construye muchas Minas y especiales | 22 % | 25 % |
| No construye Minas ni especiales | 28 % | 28 % |

Construir mucho ya no se penaliza de forma apreciable, pero tampoco da ventaja: pasar de estos edificios sigue siendo una opción igual de buena para la IA.

Con un Coliseo de 2 almas por nivel, desde la ronda 9 sobraban 6,7 almas por turno. Por eso da cartas.

## Cómo se estima el tiempo

Los minutos son una estimación, sin medir con personas: 25 segundos por turno, 22 por acción, 25 por batalla y 8 por carta quemada o misión cumplida.

## Qué se probó

Victorias de Baal, Mammón, Belcebú y Leviatán en cada paso:

| Cambio | Baal | Mammón | Belcebú | Leviatán |
| --- | --- | --- | --- | --- |
| Primera versión, con la meta en 20 y Belcebú cobrando por cualquier muerte | 20 % | 25 % | 41 % | 14 % |
| Meta en 16, Bastión +3 y Belcebú cobrando 1 alma por batalla | 15 % | 32 % | 30 % | 23 % |
| Baal ataca con +2 en vez de +1 | 17 % | 33 % | 27 % | 23 % |
| Baal vuelve a +1 y saquea 1 alma; Leviatán gana 1 alma al girar | 17 % | 28 % | 28 % | 27 % |
| Belcebú cobra solo por sus muertes | 22 % | 26 % | 25 % | 27 % |
| Mejorar es una acción, sin cartas de mejora; edificios especiales de 4 y 5 azufre | 28 % | 25 % | 27 % | 20 % |
| Edificios especiales de 3 y 4 azufre | 27 % | 25 % | 25 % | 24 % |
| Profanación crea ruinas, en lugar de cambiar pozos por filones | 26 % | 25 % | 27 % | 22 % |
| Dominio solo por misiones y Trono; tecnologías y tropas especiales | 26 % | 34 % | 19 % | 21 % |
| Mammón cosecha 1 azufre más, sin el alma | 27 % | 20 % | 27 % | 26 % |
| Mammón gana además el doble al quemar cartas | 25 % | 27 % | 24 % | 24 % |
| La IA calcula bien Grieta al perseguir misiones | 24 % | 27 % | 24 % | 26 % |
| Bastión +4 y +6, protección a los vecinos, y cartas y misiones de defensa y giro | 25 % | 24 % | 26 % | 25 % |
| La IA calcula bien Represalia, Rueda trucada y Resistencia | 25 % | 25 % | 25 % | 25 % |
| Ciudadela de 1 azufre y filones de 1 a 3 | 25 % | 26 % | 24 % | 24 % |
| Tecnologías de 3, 4 y 6 azufre | 25 % | 28 % | 23 % | 23 % |
| Edificios más baratos, con efecto inmediato y Mina de +2 por nivel | 25 % | 28 % | 24 % | 24 % |
| Edificios que defienden su sector y Coliseo que da cartas | 24 % | 30 % | 22 % | 24 % |

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 1440 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Con las misiones, los costes y la meta también se ajustaron:

- Con la meta en 20, la partida duraba 83 minutos. Con 26 duraba 105, y con menos azufre, 102.
- Con tecnologías de 2, 4 y 6 azufre, cada demonio investigaba casi 7 niveles. Con 3, 5 y 8, unos 5, cuando la ciudadela daba 2 azufres.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- Mammón gana el 30 % de media, el que más. Está dentro del límite, pero cerca del borde.
- Quien gana construye casi el doble de Bastiones que la media. No se sabe si gana por eso o si los construye porque va ganando.
- Que el atacado robase una carta se probó en 192 partidas: los ataques rechazados subían al 17 % y Leviatán bajaba al 17 % de victorias. No se incluyó.
- La IA completa Industria 0,3 veces por jugador y partida, Guerra 0,2 y casi nunca Abismo, menos de 0,1. Puede que valore mal los cataclismos sin coste de acción o que la rama sea floja.
- Las misiones que más se cumplen son Columna infernal, Asedio, Hueste y Saqueo. Las que menos, Caos, Muralla y Avalancha.
- La IA juega poco Erupción, Rueda trucada, Engranaje, Despertar, Soborno, Profanación e Inercia: menos de una vez cada dos partidas. Puede que las valore mal o que sean flojas.
- Si divierte, solo lo dicen las partidas con personas.
