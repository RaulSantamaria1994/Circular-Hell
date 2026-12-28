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
| Gana Baal | 24,9 % | 22,8 % |
| Gana Mammón | 26,9 % | 26,3 % |
| Gana Belcebú | 23,3 % | 24,3 % |
| Gana Leviatán | 24,9 % | 26,7 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 25,7 / 24,9 / 26,5 / 22,9 % | 27,9 / 26,8 / 22,6 / 22,6 % |
| Rondas, media | 10,7 | 10,8 |
| Minutos estimados, media | 103 | 104 |
| Minutos estimados, 80 % central | 84 a 123 | 84 a 122 |
| Ventaja media del ganador | 6,2 | 6,1 |

De cada 100 de Dominio, 52 salen de misiones públicas, 36 de secretas y 12 del Trono. Cada demonio cumple entre 6 y 7 misiones por partida, y quien gana, algo más de 8. Hay unas 46 batallas por partida, siete de cada diez entre demonios, y quien ataca gana el 87 %: la IA ataca cuando tiene ventaja.

Cada demonio investiga algo más de 5 de los 9 niveles, así que elige.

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

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 1440 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Con las misiones, los costes y la meta también se ajustaron:

- Con la meta en 20, la partida duraba 83 minutos. Con 26, dura 103.
- Con tecnologías de 2, 4 y 6 azufre, cada demonio investigaba casi 7 niveles. Con 3, 5 y 8 investiga unos 5.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- El Bastión se construye poco, 0,1 por jugador y partida, aunque quien gana construye casi el doble. Falta ver si a las personas les compensa.
- La IA completa sobre todo Guerra, 0,5 veces por jugador y partida, y casi nunca Abismo, 0,1. Puede que valore mal los cataclismos sin coste de acción o que la rama sea floja.
- Las misiones que más se cumplen son Columna infernal, Saber prohibido y Saqueo. Las que menos, Caos, Fiebre amarilla y Sed de almas.
- La IA juega poco Despertar, Rueda trucada, Erupción y Soborno: menos de una vez cada dos partidas. Puede que las valore mal o que sean flojas.
- Si divierte, solo lo dicen las partidas con personas.
