# Equilibrio

El simulador juega partidas completas entre cuatro IA y cuenta quién gana, cuánto duran y de dónde sale el Dominio.

```bash
npm run simulate -- 720 3
```

El primer número son las partidas y el segundo, la semilla. Las partidas recorren los 24 órdenes de turno posibles para que ninguna facción juegue siempre en el mismo puesto.

## Límites

- Cada facción gana entre el 18 % y el 32 % de las partidas.
- La duración media estimada está entre 60 y 90 minutos.

## Resultado

720 partidas con cada semilla:

| Medida | Semilla 3 | Semilla 11 |
| --- | --- | --- |
| Gana Baal | 26,0 % | 27,1 % |
| Gana Mammón | 25,8 % | 25,6 % |
| Gana Belcebú | 26,1 % | 25,8 % |
| Gana Leviatán | 22,1 % | 21,5 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 24,4 / 25,0 / 27,1 / 23,5 % | 23,3 / 22,6 / 24,0 / 30,0 % |
| Rondas, media | 8,4 | 8,5 |
| Minutos estimados, media | 75 | 76 |
| Minutos estimados, 80 % central | 61 a 89 | 62 a 90 |
| Ventaja media del ganador | 6,2 | 5,8 |

De cada 100 de Dominio, 56 salen de batallas, 33 del Trono, el Pandemónium y los Altares, y 10 del Coliseo. Hay unas 39 batallas por partida, tres de cada cuatro entre demonios, y quien ataca gana el 83 %: la IA ataca cuando tiene ventaja.

## Cómo se estima el tiempo

Los minutos son una estimación, sin medir con personas: 25 segundos por turno, 22 por acción, 25 por batalla y 8 por carta quemada.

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

Algunos pasos cambiaron además otros costes, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla. Las filas salen de tandas de 240 a 960 partidas: una diferencia de 3 o 4 puntos puede ser azar.

Al abaratar los edificios especiales y añadir Profanación, el Trono y los edificios pasaron de dar el 35 % del Dominio al 43 %.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- El Bastión se construye poco, menos de 0,1 por jugador y partida, y el Portal de nivel II casi nunca. Falta ver si a las personas les compensan.
- La IA juega poco Despertar, Rueda trucada, Erupción y Soborno: menos de una vez cada dos partidas. Puede que las valore mal o que sean flojas.
- Si divierte, solo lo dicen las partidas con personas.
