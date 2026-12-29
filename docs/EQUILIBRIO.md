# Equilibrio

El simulador juega partidas completas entre cuatro IA y cuenta quién gana, cuánto duran y de dónde sale el Dominio.

```bash
npm run simulate -- 720 3
```

El primer número son las partidas y el segundo, la semilla. Con un nivel detrás, `easy` o `normal`, tres demonios juegan en ese nivel y uno en el más alto; sin él, los cuatro juegan en el más alto. Las partidas recorren los 24 órdenes de turno posibles para que ninguna facción juegue siempre en el mismo puesto.

## Límites

- Cada facción gana entre el 18 % y el 32 % de las partidas.
- La duración media estimada está entre 90 y 120 minutos.

## Resultado

720 partidas con cada semilla:

| Medida | Semilla 3 | Semilla 11 |
| --- | --- | --- |
| Gana Baal | 23,8 % | 20,8 % |
| Gana Mammón | 24,7 % | 23,1 % |
| Gana Belcebú | 24,0 % | 26,5 % |
| Gana Leviatán | 27,5 % | 29,6 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 28,8 / 27,1 / 19,6 / 24,6 % | 29,0 / 28,2 / 20,7 / 22,1 % |
| Rondas, media | 12,4 | 12,4 |
| Minutos estimados, media | 108 | 108 |
| Minutos estimados, 80 % central | 83 a 130 | 84 a 132 |
| Ventaja media del ganador | 5,7 | 5,7 |

De cada 100 de Dominio, 53 salen de misiones secretas, 43 de públicas y 4 del Trono. Cada demonio cumple unas 6 misiones por partida, y quien gana, algo más de 8.

Las secciones «Cartas», «Azufre», «Defensa y giro» y «Edificios» son de versiones anteriores, con otro combate.

## Combate

Hay unas 38 batallas por partida, dos de cada tres entre demonios. Estas duran 2 rondas de media.

| Batallas | Antes | Ahora |
| --- | --- | --- |
| Gana quien ataca | 86 % | 70 % |
| El demonio atacado resiste | 15 % | 27 % |

| Tropa | Parte de las invocadas | Invocadas por demonio | Invocadas por quien gana |
| --- | --- | --- | --- |
| Cerbero | 40 % | 11,6 | 11,6 |
| Coloso | 35 % | 10,2 | 12,5 |
| Diablillo | 25 % | 7,3 | 9,4 |

Ninguna llega a la mitad, que es el límite.

## Cartas

Las cartas se compran a ciegas por 2 azufre y se juegan sin coste. Se fueron las de combate y las rápidas.

| Por demonio y partida | Antes | Ahora |
| --- | --- | --- |
| Cartas jugadas, también las de combate y las rápidas | 8,9 | 3,1 |
| Cartas quemadas | 4,0 | No existe |
| Cartas compradas | No existe | 3,1 |

Ahora las cartas compiten por el azufre con los edificios y las tecnologías: cada demonio investiga 3,4 niveles en vez de algo más de 4, y sobra menos azufre. Desde la ronda 9 quedan 2,3 sin gastar al acabar el turno, en vez de 3,0. Antes de esa ronda quedan 3,2 almas y 0,4 azufre.

Por partida, entre los cuatro, las que más se juegan son Grieta (1,4 veces), Falla (1,2), Vórtice y Seísmo (1,1). Las que menos, Ancla (0,1), Erupción y Eclipse (0,2).

## Azufre

Jugando con personas, el azufre rebosaba mientras las almas escaseaban. La ciudadela pasó de 2 a 1, los filones dan entre 1 y 3 en vez de entre 1 y 4, y Tributo de fuego pide 6 en vez de 8.

| Por turno y demonio, desde la ronda 9 | Antes | Ahora |
| --- | --- | --- |
| Azufre cosechado | 4,9 | 3,5 |
| Azufre sin gastar al acabar el turno | 5,1 | 3,0 |
| Turnos que acaban con 8 azufres o más | 22 % | 10 % |
| Almas sin gastar al acabar el turno | 5,6 | 5,6 |

Con ese recorte y tecnologías de 3, 5 y 8, cada demonio investigaba 4 niveles en vez de 5,5, y solo 0,3 de nivel III en vez de 0,8. Con 3, 4 y 6 investiga 4,1 y 0,6, y sobra aún menos azufre. A cambio, se juegan menos cataclismos, 1,7 en vez de 2,1 por demonio.

La IA gasta en cuanto puede. A una persona que ahorra le sobrará más que en esta tabla.

## Defensa y giro

| Uso | Antes | Ahora |
| --- | --- | --- |
| Bastiones construidos por partida, entre los cuatro | 0,6 | 1,6 |
| Torbellino, veces por partida | 0,16 | 0,72 |
| Rueda trucada, veces por partida | 0,12 | 0,26 |

Rueda trucada llegó a 0,31 antes de recortar el azufre.

Las defensas del Bastión no cambiaron el porcentaje de ataques rechazados entre demonios, que siguió en un 16 %. Con los edificios que defienden su sector es el 19 %. La IA solo ataca lo que puede ganar: si un sector se defiende mejor, busca otro. Lo que cambia es cuánto dura un sector. En 180 partidas, su dueño perdió antes de su turno siguiente el 8 % de los sectores con Bastión y de 3 a 5 tropas, y el 12 % de los que no lo tenían con las mismas tropas. Con 1 o 2 tropas fue el 27 % y el 32 %.

Los sectores vecinos de un Bastión quedan entre medias, el 11 % y el 28 %, sin una diferencia clara. Suelen estar en la frontera, donde hay más ataques, así que esta medida no dice cuánto ayuda la protección.

## Edificios

Casi nadie levantaba Minas ni edificios especiales: costaban más de lo que devolvían. Ahora cuestan 1 azufre menos, hacen efecto al construirse, suman +2 por nivel a la defensa de su sector, y la Mina suma 2 por nivel en vez de multiplicar.

| Construidos por partida, entre los cuatro | Antes | Ahora |
| --- | --- | --- |
| Mina | 0,4 | 1,6 |
| Altar | 0,4 | 0,9 |
| Coliseo | 0,3 | 0,8 |
| Forja | 1,2 | 1,8 |
| Pandemónium | 0,2 | 0,5 |
| Bastión | 2,1 | 1,6 |
| Portal | 2,6 | 2,5 |

Parte de la subida viene de que la IA valora más estos edificios. Para medir si compensan, un demonio jugó de forma distinta a los otros tres en 480 partidas, 120 por asiento. Sin diferencia ganaría el 25 %, con un margen de unos 4 puntos.

| Ese demonio | Gana antes | Gana ahora |
| --- | --- | --- |
| Construye muchas Minas y especiales | 22 % | 24 % |
| No construye Minas ni especiales | 28 % | 28 % |

Construir mucho ya no se penaliza de forma apreciable, pero tampoco da ventaja: pasar de estos edificios sigue siendo una opción igual de buena para la IA.

Con un Coliseo de 2 almas por nivel, desde la ronda 9 sobraban 6,7 almas por turno. Por eso da cartas.

## Niveles de la IA

Un demonio en «Difícil» contra tres del nivel de la fila. Las dos primeras salen de 192 partidas con la semilla 3:

| Los otros tres | Gana el que juega en «Difícil» | Su Dominio | Dominio de los otros | Minutos estimados |
| --- | --- | --- | --- | --- |
| Fácil | 95 % | 22,4 | 7,7 | 104 |
| Normal | 53 % | 18,8 | 13,3, | 112 |
| Difícil | 25 %, por ser cuatro iguales | | | 108 |

El margen de «Normal» es de unos 7 puntos. En «Fácil» la IA pasa por alto el 60 % de sus opciones en cada turno, y en «Normal», el 30 %.

Estos números comparan IA con IA. Cuánto gana una persona en cada nivel no se ha medido.

## Cómo se estima el tiempo

Los minutos son una estimación, sin medir con personas: 25 segundos por turno, 22 por acción, 20 por ronda de batalla y 8 por carta comprada o misión cumplida.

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
| La IA cuenta lo que da un edificio al momento y su defensa | 24 % | 29 % | 22 % | 26 % |
| Cartas a ciegas, sin coste al jugarlas ni cartas de combate, y Mammón las compra por 1 menos | 27 % | 20 % | 24 % | 29 % |
| La IA no gasta en cartas el azufre que pide una misión, y no se repite una carta en curso | 28 % | 19 % | 24 % | 29 % |
| Batallas por rondas con tres tropas y tácticas; Baal sin +1, Belcebú con tope y meta en 22 | 22 % | 24 % | 25 % | 29 % |

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 1440 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Con las misiones, los costes y la meta también se ajustaron:

- Con la meta en 20, la partida duraba 83 minutos. Con 26 duraba 105, y con menos azufre, 102.
- Con tecnologías de 2, 4 y 6 azufre, cada demonio investigaba casi 7 niveles. Con 3, 5 y 8, unos 5, cuando la ciudadela daba 2 azufres.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- Desde la ronda 9 sobran 10 almas al acabar el turno, casi el doble que antes, cuando sobraban 5,5. No se ha corregido.
- Casi nadie construye Bastiones: 0,3 por partida entre los cuatro, cuando antes eran 1,5. Puede que valgan poco o que la IA no sepa valorarlos.
- Quien juega primero o segundo gana casi 3 de cada 10 partidas, y quien juega tercero, 2.
- Cada demonio cambia más de 6 misiones por partida, cuando antes eran 2. La IA lo hace cuando no encuentra nada mejor para una acción.
- Todos investigan Industria I. Guerra I la investigan tres de cada cuatro demonios, y Abismo I, seis de cada diez.
- Las misiones que más se cumplen son Guardia negra, Hueste y Gigantes. Las que menos, Muralla y Avalancha.
- La IA juega poco Ancla, Despertar y Cadena: son cartas para estorbar a otro o preparar el turno siguiente, y la IA no planifica.
- Si divierte, solo lo dicen las partidas con personas.
