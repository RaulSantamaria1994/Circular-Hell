# Circular Hell

Juego de mesa 4X digital para cuatro demonios en un infierno de anillos que giran.

Objetivo, alcance y principios: [docs/CONSTITUTION.md](docs/CONSTITUTION.md).

## Documentos

- [README.md](README.md): requisitos, comandos y cómo arrancar el juego.
- [docs/CONSTITUTION.md](docs/CONSTITUTION.md): objetivo, alcance y principios.
- [docs/REGLAS.md](docs/REGLAS.md): reglas completas del juego y sus valores.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): capas, fronteras y modo online.
- [docs/PUBLICAR.md](docs/PUBLICAR.md): cómo se publica en Internet, cuánto aguanta y qué guarda.
- [docs/CREDITOS.md](docs/CREDITOS.md): de quién es cada imagen y cada letra.
- [docs/EQUILIBRIO.md](docs/EQUILIBRIO.md): método y resultados de la simulación.

## Comandos

- Lint: `npm run lint`
- Formato: `npm run format:check`
- Tests: `npm test`
- Instalar: `npm ci`

## Cómo se trabaja

Flujo `delivery-workflow` en team mode, con `main` como rama base. Cada tarea tiene issue, rama y pull request en borrador; el merge lo hace la persona.

## Idioma

Documentación, issues, interfaz y respuestas en español. Código, títulos de issues y pull requests, y commits en inglés.

<!-- delivery-workflow:context7 -->
## Context7

Antes de escribir código o configuración con estas librerías, consulta su documentación actual con Context7 (use context7) y respeta la versión que usa el proyecto:

- react
- vite
- vitest
- biome

Context7 envía el nombre de la librería y la pregunta a un servicio de terceros: no incluyas secretos, datos personales ni código privado en una consulta.
<!-- /delivery-workflow:context7 -->
