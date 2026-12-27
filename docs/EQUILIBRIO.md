# Equilibrio

El simulador juega partidas completas entre cuatro IA y cuenta quién gana, cuánto duran y de dónde sale el Dominio.

```bash
npm run simulate -- 960 3
```

El primer número son las partidas y el segundo, la semilla. Las partidas recorren los 24 órdenes de turno posibles para que ninguna facción juegue siempre en el mismo puesto.

## Límites

- Cada facción gana entre el 18 % y el 32 % de las partidas.
- La duración media estimada está entre 60 y 90 minutos.

## Resultado

960 partidas con cada semilla:

| Medida | Semilla 3 | Semilla 11 |
| --- | --- | --- |
| Gana Baal | 21,8 % | 21,0 % |
| Gana Mammón | 26,4 % | 26,1 % |
| Gana Belcebú | 25,3 % | 24,7 % |
| Gana Leviatán | 26,6 % | 28,1 % |
| Gana quien juega 1.º, 2.º, 3.º y 4.º | 25,4 / 24,5 / 23,1 / 27,0 % | 25,7 / 25,8 / 24,1 / 24,4 % |
| Rondas, media | 8,2 | 8,2 |
| Minutos estimados, media | 71 | 71 |
| Minutos estimados, 80 % central | 59 a 87 | 59 a 87 |
| Ventaja media del ganador | 4,5 | 4,6 |

El Dominio sale en un 52 % de batallas, en un 27 % de mejoras y en un 21 % del Trono y los Altares. Hay unas 39 batallas por partida, tres de cada cuatro entre demonios, y quien ataca gana el 85 %: la IA ataca cuando tiene ventaja.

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

Algunos pasos cambiaron además costes y almas iniciales, así que la diferencia entre dos filas no se debe solo a lo que nombra la tabla.

## Qué no dice el simulador

- La IA no pacta ni se alía contra quien va ganando, y las personas sí.
- La IA no busca combinaciones de varios turnos. Una facción puede rendir más en manos expertas.
- El Bastión se construye poco: 0,1 por jugador y partida. Falta ver si a las personas les compensa.
- Si divierte, solo lo dicen las partidas con personas.
