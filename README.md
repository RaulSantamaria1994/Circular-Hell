# Circular Hell

Juego de mesa 4X digital para cuatro demonios en un infierno de anillos que giran. Se juega en el navegador, en ordenador y en móvil, de una a cuatro personas en el mismo dispositivo. La IA lleva los demonios que falten, en tres niveles de dificultad. Suena a mesa, con un ambiente de lava y fuego, y vibra en los móviles que lo permiten; el botón «Sonido» cambia el volumen o lo calla todo.

## Requisitos

- Node.js 22.18 o posterior.

## Arrancar el juego

```bash
npm ci
```

```bash
npm run dev
```

Abre la dirección que muestra la terminal. Para jugar desde un móvil de la misma red, arranca con `npm run dev -- --host` y abre en él la dirección «Network».

La portada ofrece una partida guiada para aprender a jugar.

## Jugar a distancia

```bash
npm run online
```

Abre `http://localhost:8787`, pulsa «Jugar a distancia» y abre el enlace de la sala en otro navegador. Una ventana privada cuenta como otra persona; dos pestañas de la misma ventana, no.

Para entrar desde otros dispositivos de la misma red, arranca con `npm run online -- --ip 0.0.0.0` y abre en ellos la dirección del ordenador, con el puerto 8787.

Para jugar por Internet hay que publicarlo: [docs/PUBLICAR.md](docs/PUBLICAR.md) explica cómo, con una cuenta gratuita de Cloudflare.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca el juego en modo desarrollo. |
| `npm run build` | Comprueba los tipos y genera la aplicación en `dist/`. |
| `npm test` | Ejecuta los tests. |
| `npm run lint` | Comprueba el código, los tipos y las fronteras entre capas. |
| `npm run format:check` | Comprueba el formato. |
| `npm run simulate -- 720 3` | Juega 720 partidas entre IA con la semilla 3 y resume el equilibrio. |
| `npm run online` | Genera la aplicación y arranca el servidor de salas en el ordenador, en `http://localhost:8787`. |
| `npm run online:check` | Juega contra ese servidor una partida entera por la red. |
| `npm run simulate -- 384 3 easy` | Mide un demonio en el nivel más alto contra tres en `easy` o `normal`. |

## Documentación

- [Reglas del juego](docs/REGLAS.md)
- [Constitución: objetivo, alcance y principios](docs/CONSTITUTION.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Publicar el juego](docs/PUBLICAR.md)
- [Equilibrio](docs/EQUILIBRIO.md)
- [Créditos de las ilustraciones y las letras](docs/CREDITOS.md)
- [Cómo trabajan los agentes](AGENTS.md)

## Desarrollo

El proyecto usa [delivery-workflow](https://github.com/venturars/delivery-workflow), instalado con APM y declarado en `apm.yml`. Sus scripts de issues y pull requests necesitan un fichero `.env` con `FORGE_TOKEN`, que no se sube al repositorio.
