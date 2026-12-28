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
| Gana Baal | 25,0 % | 25,7 % |
| Gana Mammón | 26,8 % | 30,0 % |
| Gana Belcebú | 24,7 % | 21,3 % |
| Gana Leviatán | 23,5 % | 23,1 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 26,3 / 25,8 / 24,2 / 23,8 % | 24,7 / 24,4 / 24,6 / 26,3 % |
| Rondas, media | 10,9 | 10,9 |
| Minutos estimados, media | 102 | 102 |
| Minutos estimados, 80 % central | 82 a 122 | 83 a 123 |
| Ventaja media del ganador | 6,8 | 7,0 |

De cada 100 de Dominio, 49 salen de misiones públicas, 36 de secretas y 15 del Trono. Cada demonio cumple entre 6 y 7 misiones por partida, y quien gana, casi 8. Hay unas 46 batallas por partida, siete de cada diez entre demonios, y quien ataca gana el 86 %.

Cada demonio investiga entre 4 y 5 de los 9 niveles, así que elige.

## Azufre

Jugando con personas, el azufre rebosaba mientras las almas escaseaban. La ciudadela pasó de 2 a 1, los filones dan entre 1 y 3 en vez de entre 1 y 4, y Tributo de fuego pide 6 en vez de 8.

| Por turno y demonio, desde la ronda 9 | Antes | Ahora |
| --- | --- | --- |
| Azufre cosechado | 4,9 | 3,1 |
| Azufre sin gastar al acabar el turno | 5,1 | 2,6 |
| Turnos que acaban con 8 azufres o más | 22 % | 7 % |
| Almas sin gastar al acabar el turno | 5,6 | 5,4 |

Con ese recorte y tecnologías de 3, 5 y 8, cada demonio investigaba 4 niveles en vez de 5,5, y solo 0,3 de nivel III en vez de 0,8. Con 3, 4 y 6 investiga 4,4 y 0,6, y sobra aún menos azufre. A cambio, se construyen menos edificios, 2,4 en vez de 2,8 por demonio contando mejoras, y se juegan menos cataclismos, 1,6 en vez de 2,1.

La IA gasta en cuanto puede. A una persona que ahorra le sobrará más que en esta tabla.

## Defensa y giro

| Uso | Antes | Ahora |
| --- | --- | --- |
| Bastiones construidos por partida, entre los cuatro | 0,6 | 2,1 |
| Torbellino, veces por partida | 0,16 | 0,63 |
| Rueda trucada, veces por partida | 0,12 | 0,19 |

Rueda trucada llegó a 0,31 antes de recortar el azufre.

Las defensas nuevas no cambian el porcentaje de ataques rechazados entre demonios, que sigue en un 16 %. La IA solo ataca lo que puede ganar: si un sector se defiende mejor, busca otro. Lo que cambia es cuánto dura un sector. En 180 partidas, su dueño perdió antes de su turno siguiente el 11 % de los sectores con Bastión y de 3 a 5 tropas, y el 15 % de los que no tenían Bastión con las mismas tropas. Con 1 o 2 tropas fue el 28 % y el 34 %.

En los sectores vecinos de un Bastión no se nota diferencia. Suelen estar en la frontera, donde hay más ataques, así que esta medida no dice cuánto ayuda la protección.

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

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 1440 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Con las misiones, los costes y la meta también se ajustaron:

- Con la meta en 20, la partida duraba 83 minutos. Con 26 duraba 105, y con menos azufre, 102.
- Con tecnologías de 2, 4 y 6 azufre, cada demonio investigaba casi 7 niveles. Con 3, 5 y 8, unos 5, cuando la ciudadela daba 2 azufres.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- Quien gana construye casi el doble de Bastiones que la media. No se sabe si gana por eso o si los construye porque va ganando.
- Que el atacado robase una carta se probó en 192 partidas: los ataques rechazados subían al 17 % y Leviatán bajaba al 17 % de victorias. No se incluyó.
- La IA completa Industria 0,3 veces por jugador y partida, Guerra 0,2 y casi nunca Abismo, menos de 0,1. Puede que valore mal los cataclismos sin coste de acción o que la rama sea floja.
- Las misiones que más se cumplen son Columna infernal, Asedio, Hueste y Saqueo. Las que menos, Caos, Maravillas y Muralla.
- La IA juega poco Erupción, Rueda trucada, Engranaje, Despertar, Soborno e Inercia: menos de una vez cada dos partidas. Puede que las valore mal o que sean flojas.
- Si divierte, solo lo dicen las partidas con personas.
