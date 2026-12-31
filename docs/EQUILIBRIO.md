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

360 partidas con cada semilla:

| Medida | Semilla 3 | Semilla 11 |
| --- | --- | --- |
| Gana Baal | 26,7 % | 30,0 % |
| Gana Mammón | 25,0 % | 24,4 % |
| Gana Belcebú | 25,6 % | 25,8 % |
| Gana Leviatán | 22,8 % | 19,7 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 27,5 / 25,3 / 23,9 / 23,3 % | 28,3 / 20,0 / 23,3 / 28,3 % |
| Rondas, media | 9,0 | 9,0 |
| Minutos estimados, media | 113 | 113 |
| Minutos estimados, 80 % central | 85 a 138 | 88 a 138 |
| Ventaja media del ganador | 5,4 | 5,1 |
| Almas sin gastar al acabar el turno, desde la ronda 9 | 4,2 | 3,5 |
| Azufre sin gastar al acabar el turno, desde la ronda 9 | 4,4 | 4,0 |

El margen de cada porcentaje es de unos 5 puntos. Sumando las dos semillas, ganan Baal el 28 %, Mammón el 25 %, Belcebú el 26 % y Leviatán el 21 %. Por orden de turno, ganan el 27,9, el 22,6, el 23,6 y el 25,8 %.

De cada 100 de Dominio, 44 salen de misiones públicas, 52 de secretas y 4 del Trono. Cada demonio cumple casi 6 misiones por partida, y quien gana, 7,8.

Las secciones «Azufre», «Defensa y giro» y «Edificios» son de versiones anteriores, con otro combate. Las secciones «Combate», «Almas y cartas», «Bastión» y «Niveles de la IA» se midieron con un guardián de fuerza 5 en el Trono. «Pecados» se midió antes de que se pudiera pujar por la rueda, y «Rueda», antes de los poderes. Solo «Resultado» y «Poderes» cuentan los poderes: las demás secciones se midieron con las tecnologías que había antes.

## Poderes

Los poderes sustituyen a las tecnologías. Cada demonio compra 3,2 por partida, y quien gana, 3,6.

Para saber si alguno es demasiado bueno, en 720 partidas cada demonio empezó con uno distinto, al azar y gratis. Si todos valieran lo mismo, cada uno ganaría el 25 %. El margen es de unos 7 puntos, y de casi 1 en el Dominio.

| Poder | Gana quien empieza con él | Dominio frente a la media | Partidas en las que se compra, si sale |
| --- | --- | --- | --- |
| Diezmo | 34 % | +1,3 | 100 % |
| Veta eterna | 29 % | +0,9 | 100 % |
| Diablillos mejores | 27 % | +0,4 | 67 % |
| Leva infernal | 29 % | +0,3 | 100 % |
| Colosos mejores | 24 % | +0,1 | 96 % |
| Cerberos mejores | 25 % | 0,0 | 93 % |
| Conjuro libre | 26 % | 0,0 | 76 % |
| Susurros | 25 % | 0,0 | 72 % |
| Segador | 28 % | −0,1 | 76 % |
| Marcha forzada | 27 % | −0,1 | 74 % |
| Furia | 23 % | −0,2 | 74 % |
| Puertas abiertas | 15 % | −0,3 | 72 % |
| Obra sin descanso | 25 % | −0,3 | 73 % |
| Piel de piedra | 24 % | −0,4 | 73 % |
| Oráculo | 17 % | −0,7 | 75 % |
| Alas negras | 22 % | −1,0 | 74 % |

La última columna sale de las 720 partidas de «Resultado». Todos se compran, y tener uno desde el principio cambia el Dominio en 1 punto, más o menos. Los que más ayudan desde el primer turno son los dos que dan almas o azufre en cada cosecha. Puertas abiertas ganó entre el 23 y el 31 % en otras cinco tandas, así que su 15 % parece azar. Oráculo sí es de los más flojos en todas.

Quien compra Colosos o Diablillos mejores gana cerca del 40 % de las veces. No parece que sea por el poder, que regalado no da ventaja: la IA los compra cuando ya tiene muchas de esas tropas, y seguramente quien las tiene ya va ganando.

Lo que se cambió hasta llegar aquí:

| Poder | Probado | Gana quien empieza con él | Se quedó en |
| --- | --- | --- | --- |
| Piel de piedra | 1 escudo en todas las rondas | 30 y 39 %, en dos tandas | Solo en la primera ronda |
| Alas negras | Cruzar un sector propio | 20 y 17 % | Cruzar todos los propios que haga falta |
| Alas negras | Cruzar un sector cualquiera | 48 % | |
| Alas negras | Cruzar uno propio o sin dueño | 43 % | |
| Alas negras | Lo mismo, solo en la primera marcha del turno | 42 % | |
| Oráculo | 1 carta | 23, 19 y 15 % | 1 carta y 1 alma |
| Veta eterna | 2 azufre | 24 y 31 % | 1 alma y 1 azufre |

La Veta de 2 azufre no ganaba demasiado, pero hacía que sobrara: al acabar el turno, desde la ronda 9, quedaban 7 azufres sin gastar. Con 1 solo azufre se compraba en menos de una de cada cinco partidas.

El primer poder cuesta 4 y no 3 por lo mismo. Aun así sobra algo más de azufre que con las tecnologías, 4,2 en vez de 2,9. Subir 2 el precio con cada poder no lo cambiaba, y se compraban menos: 2,8 por demonio en vez de 3,2.

## Rueda

Las almas puestas en un giro lo cambian. En 720 partidas:

| Por partida, entre los cuatro | |
| --- | --- |
| Pujas | 6,1 |
| Almas puestas | 6,4 |
| Rondas que acaban con pujas | 49 % |
| Rondas con pujas de varios demonios | 12 % |
| Rondas en las que no gira lo anunciado | 40 % |
| Pujas de quien juega 1.º, 2.º, 3.º y 4.º | 28 / 25 / 23 / 24 % |

Quien juega el último ve todas las pujas y puede superarlas, así que podía ganar demasiado. No se ve: gana el 27,5 % y no puja más que los otros. Tampoco cambia la duración ni el reparto entre facciones más de lo que puede cambiar por azar.

Por eso el giro anunciado no empieza con almas a su favor, que era la forma prevista de frenarlo.

Para medir si compensa, un demonio jugó de forma distinta a los otros tres en 192 partidas. Se midió antes de que la IA contara las pujas al valorar Rueda trucada y Ancla. Sin diferencia ganaría el 25 %, con un margen de unos 6 puntos.

| Ese demonio | Los otros tres | Gana |
| --- | --- | --- |
| Puja en cualquier momento del turno | No pujan | 28 % |
| Puja solo con lo que le sobra al acabar | No pujan | 27 % |
| Puja en cualquier momento del turno | Pujan solo con lo que les sobra | 26 % |

Pujar no da una ventaja que se pueda medir: es una opción más. La IA puja en cualquier momento porque así se disputan más giros: en las pruebas, los de varios demonios pasaron del 8 al 13 % de las rondas.

## Pecados

Cada ronda, cada demonio elige un pecado y puede pagar por el de un rival. Eso da más cosas que hacer por turno, así que había que compensarlo. Se compararon dos formas, y la primera también con otro precio, con 120 partidas y la semilla 5:

| Medida | 2 acciones, meta 22 | 2 acciones, meta 22 y pagar 3 almas | 3 acciones, meta 20 |
| --- | --- | --- | --- |
| Gana Baal, Mammón, Belcebú y Leviatán | 30 / 28 / 15 / 27 % | 35 / 17 / 18 / 31 % | 24 / 27 / 28 / 21 % |
| Rondas, media | 11,0 | 11,3 | 9,5 |
| Minutos estimados, media | 109 | 106 | 109 |
| Ventaja media del ganador | 6,2 | 6,8 | 5,4 |
| Almas sin gastar al acabar el turno, desde la ronda 9 | 7,7 | 7,9 | 3,6 |
| Pecados de rivales usados por partida | 26 | 15 | 18 |

El margen de cada porcentaje es de unos 8 puntos. Se eligió 3 acciones y meta 20: es la única en la que todas las facciones quedan dentro de los límites y no sobran almas. A cambio, los pecados de los rivales se usan menos.

Antes de los últimos ajustes de la IA, con 3 acciones y la meta en 22, 48 partidas duraron 117 minutos de media, casi en el límite.

Lo que elige y lo que paga la IA, en las 360 partidas de la semilla 3:

| Pecado | Parte de los elegidos | Parte de los pagados a un rival |
| --- | --- | --- |
| Gula | 20 % | 16 % |
| Envidia | 18 % | 2 % |
| Lujuria | 14 % | 27 % |
| Ira | 15 % | 22 % |
| Avaricia | 14 % | 25 % |
| Pereza | 14 % | 3 % |
| Soberbia | 5 % | 5 % |

Ninguno domina ni sobra. Soberbia se elige poco porque solo sirve cuando hay dos misiones a punto.

## Trono

Casi nadie conquistaba el Trono: con cinco tropas, el máximo por sector, se vencía a su guardián de fuerza 5 entre el 24 y el 36 % de las veces. Con fuerza 3 es entre el 35 y el 54 %, según las tropas.

| Medida | Guardián de fuerza 5 | Guardián de fuerza 3 |
| --- | --- | --- |
| Partidas en las que se conquista | 35 % | 64 % |
| Ronda de la primera conquista, media | 9,5 | 9,0 |
| Veces que da Dominio por partida | 0,8 | 1,8 |
| Parte del Dominio que sale del Trono | 2,7 % | 5,8 % |
| Pandemónium construidos por partida, entre los cuatro | 0,2 | 0,4 |

La columna de fuerza 5 sale de 360 partidas con la semilla 3, y la de fuerza 3, de 1440 partidas anteriores a los pecados.

El ganador saca un punto más de ventaja y la partida dura media ronda menos. No se sabe si además se decide antes: harían falta muchas más partidas. Estas cuentas solo orientan:

| Quién gana | Guardián de fuerza 5 | Guardián de fuerza 3 |
| --- | --- | --- |
| Quien va en cabeza al empezar la ronda 9 | 47 de 79 | 52 de 82 |
| Quien conquista primero el Trono | 21 de 29 | 35 de 52 |
| Quien lo conquista primero sin ir en cabeza | 11 de 19 | 16 de 31 |

Se probó también, con unas 40 partidas por opción:

| Opción | Partidas en las que se conquista |
| --- | --- |
| Fuerza 5 y 3 de Dominio por cosecha | 54 % |
| Fuerza 5 y un premio de 2 de Dominio por la primera conquista | 63 % |
| Fuerza 4 | 64 % |
| Fuerza 4 y el premio | 79 % |
| Fuerza 3 | 72 % |
| Fuerza 3 y el premio | 78 % |
| Fuerza 2 | 77 % |

El margen de esta tabla es de unos 15 puntos, así que no distingue fuerza 3 de fuerza 4. Se eligió 3 porque con ella el mejor ejército de cinco tropas vence más de la mitad de las veces, el 54 %; con fuerza 4 se queda en el 48 %.

El premio se descartó porque daría Dominio por una batalla, y con el guardián en 3 no se ve que haga falta.

## Combate

Hay unas 45 batallas por partida, siete de cada diez entre demonios. Estas duran 2 rondas de media. «Antes» es el combate de una sola tirada.

| Batallas | Antes | Ahora |
| --- | --- | --- |
| Gana quien ataca | 86 % | 69 % |
| El demonio atacado resiste | 15 % | 29 % |

| Tropa | Parte de las invocadas | Invocadas por demonio | Invocadas por quien gana |
| --- | --- | --- | --- |
| Cerbero | 43 % | 12,4 | 12,4 |
| Coloso | 33 % | 9,6 | 11,3 |
| Diablillo | 24 % | 7,0 | 8,7 |

Ninguna llega a la mitad, que es el límite.

## Almas y cartas

Con el combate por rondas sobraban almas. Por eso una carta cuesta ahora 1 alma y 1 azufre, en vez de 2 azufre.

| Por demonio | Antes | Ahora |
| --- | --- | --- |
| Almas sin gastar al acabar el turno, desde la ronda 9 | 9,6 | 6,1 |
| Almas sin gastar al acabar el turno, antes de la ronda 9 | 4,4 | 2,0 |
| Azufre sin gastar al acabar el turno, desde la ronda 9 | 2,0 | 2,4 |
| Cartas compradas por partida | 4,6 | 6,9 |
| Cartas jugadas por partida | 4,1 | 5,6 |

El límite es que sobren 6,5 almas. Empezó en 6, y se aceptó una o dos décimas más para no tocar un reparto de victorias ya parejo.

Las tres formas de pagar una carta, antes de los otros cambios y con 144 partidas cada una:

| Precio | Almas que sobran desde la ronda 9 | Gana quien juega 1.º, 2.º, 3.º y 4.º |
| --- | --- | --- |
| 1 alma y 1 azufre | 5,5 | 21 / 27 / 26 / 26 % |
| 2 almas | 5,4 | 31 / 23 / 22 / 24 % |
| 2 almas y 1 azufre | 6,8 | 32 / 22 / 23 / 23 % |

Con 2 almas, Mammón ganaba el 38 %.

Por partida, entre los cuatro, las cartas que más se juegan son Grieta y Seísmo (2,1 veces). Las que menos, Ancla (0,2), Cadena y Despertar (0,5).

## Bastión

Un Bastión vacío lucha con 2 dados por nivel. Con 1, casi nadie lo construía: 0,3 por partida entre los cuatro. Ahora son 3.

Para medir si compensa, un demonio jugó de forma distinta a los otros tres en 240 partidas. Sin diferencia ganaría el 25 %, con un margen de unos 6 puntos.

| Ese demonio | Los otros tres | Gana |
| --- | --- | --- |
| Construye Bastiones | Casi nunca | 27 % |
| Casi nunca los construye | Sí | 27 % |

Construirlos no perjudica ni da ventaja: es una opción más.

## Azufre

Jugando con personas, el azufre rebosaba mientras las almas escaseaban. La ciudadela pasó de 2 a 1, los filones dan entre 1 y 3 en vez de entre 1 y 4, y Tributo de fuego pide 6 en vez de 8.

| Por turno y demonio, desde la ronda 9 | Antes | Ahora |
| --- | --- | --- |
| Azufre cosechado | 4,9 | 3,5 |
| Azufre sin gastar al acabar el turno | 5,1 | 3,0 |
| Turnos que acaban con 8 azufres o más | 22 % | 10 % |
| Almas sin gastar al acabar el turno | 5,6 | 5,6 |

Entonces había tecnologías en vez de poderes. Con ese recorte y tecnologías de 3, 5 y 8, cada demonio investigaba 4 niveles en vez de 5,5, y solo 0,3 de nivel III en vez de 0,8. Con 3, 4 y 6 investiga 4,1 y 0,6, y sobra aún menos azufre. A cambio, se juegan menos cataclismos, 1,7 en vez de 2,1 por demonio.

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
| Fácil | 91 % | 21,4 | 7,7 | 106 |
| Normal | 52 % | 18,5 | 13,3 | 120 |
| Difícil | 25 %, por ser cuatro iguales | | | 116 |

El margen de «Normal» es de unos 7 puntos. En «Fácil» la IA pasa por alto el 60 % de sus opciones en cada turno, y en «Normal», el 30 %.

Estos números comparan IA con IA. Cuánto gana una persona en cada nivel no se ha medido.

## Cómo se estima el tiempo

Los minutos son una estimación, sin medir con personas: 25 segundos por turno, 22 por acción, 20 por ronda de batalla, 10 por elegir pecado y 8 por carta comprada, misión cumplida o pecado de un rival.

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
| Cartas por 1 alma y 1 azufre, Bastión vacío de 2 dados y la IA calcula qué gana al cambiar de misión | 14 % | 32 % | 25 % | 29 % |
| Baal saquea 2 almas y la IA valora mejor el Bastión | 27 % | 25 % | 25 % | 24 % |
| Guardián del Trono de fuerza 3 | 25 % | 25 % | 24 % | 26 % |
| Siete pecados y meta en 20 | 27 % | 26 % | 24 % | 23 % |
| Pujas por la rueda | 28 % | 27 % | 21 % | 24 % |
| Poderes en vez de tecnologías | 28 % | 25 % | 26 % | 21 % |

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 1440 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Con las misiones, los costes y la meta también se ajustaron:

- Antes de los pecados, con la meta en 21, la partida dura unos 4 minutos menos que con 22, con el mismo reparto de victorias.
- Con la meta en 20, la partida duraba 83 minutos. Con 26 duraba 105, y con menos azufre, 102.
- Con tecnologías de 2, 4 y 6 azufre, cada demonio investigaba casi 7 niveles. Con 3, 5 y 8, unos 5, cuando la ciudadela daba 2 azufres.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA pone las almas justas para que gane un giro. No sube para asustar ni se pone de acuerdo con otro. Cuánto se disputa la rueda entre personas no se sabe.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- Cada demonio cambia 2 misiones por partida. Eran 6,5 cuando la IA lo hacía por no encontrar nada mejor; ahora calcula qué ganaría de media con otra.
- La IA valora cada poder casi igual, tenga la facción que tenga. Una persona puede encontrar parejas que rindan más.
- Las misiones que más se cumplen son Guardia negra, Saqueo, Gigantes y Asedio. Las que menos, Fiebre amarilla, Sed de almas, Al corazón e Imperio.
- La IA juega poco Ancla, Cadena y Tregua: son cartas para estorbar a otro o preparar el turno siguiente, y la IA no planifica.
- Si divierte, solo lo dicen las partidas con personas.
