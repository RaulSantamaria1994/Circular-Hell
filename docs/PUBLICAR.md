# Publicar el juego

Circular Hell se publica en Cloudflare con el plan gratuito. Cloudflare lee este repositorio, genera el juego y lo sirve en una dirección pública. No hace falta la terminal ni guardar claves en el repositorio.

## La primera vez

1. Crea una cuenta en <https://dash.cloudflare.com/sign-up>. Si te ofrece planes, elige el gratuito.
2. En **Workers & Pages**, pulsa **Create application** y elige **GitHub**.
3. Autoriza a Cloudflare en GitHub. Dale acceso solo al repositorio `Circular-Hell`, y elígelo en la lista.
4. Rellena la configuración:

   | Campo | Valor |
   | --- | --- |
   | Nombre | `circular-hell` |
   | Rama de producción (*Git branch*) | `main` |
   | *Build command* | `npm run build` |
   | *Deploy command* | `npx wrangler deploy` |

5. Pulsa **Save and Deploy** y espera a que termine.
6. En el Worker, abre **Settings**, **Build**, **Branch control** y desmarca **Enable Preview Builds**. Así solo se publica `main`.

El juego queda en `https://circular-hell.SUBDOMINIO.workers.dev`. El subdominio es de tu cuenta y lo ve quien juega: si no te gusta, cámbialo en **Workers & Pages**, junto a **Your subdomain**, antes de repartir enlaces.

El nombre tiene que ser `circular-hell`, como en `wrangler.jsonc`.

## Comprobar que funciona

1. Abre la dirección en el ordenador y pulsa «Jugar a distancia».
2. Manda el enlace a un móvil con la wifi apagada, y entra.
3. Sentaos los dos, empezad y jugad un turno cada uno.

Con el repositorio en tu ordenador, esto juega una partida entera contra el servidor publicado. Déjalo un minuto entre dos pasadas, por los límites:

```bash
npm run online:check -- https://circular-hell.SUBDOMINIO.workers.dev
```

## Publicar un cambio

Cada fusión en `main` se publica sola. Las partidas en curso se cortan unos segundos y siguen. Si el cambio sube `STATE_VERSION`, se borran: fusiona cuando no haya nadie jugando.

Si la generación falla, sigue publicada la versión anterior. El motivo está en **Deployments**, **View build history**.

## Volver atrás

En GitHub, abre la pull request que causó el problema, pulsa **Revert** y fusiona la que se crea. Se publica igual que cualquier cambio.

## Cuánto aguanta

El plan gratuito permite 100.000 escrituras al día, unas 150 partidas a distancia. Al pasarse, las salas dejan de funcionar hasta las 00:00 UTC y no se cobra nada. Jugar en un solo dispositivo no gasta de ese cupo.

Los límites por minuto están en [ARCHITECTURE.md](ARCHITECTURE.md#límites). Evitan accidentes y abusos sencillos, pero no a alguien decidido a gastar el cupo del día.

## Qué se guarda

- En Cloudflare, por cada sala: los apodos, una clave aleatoria de cada dispositivo y la partida. Se borra a los 7 días de irse la última persona.
- En los registros de Cloudflare: nada. Están apagados porque llevarían los códigos de las salas. Para investigar un fallo, abre los registros en directo del Worker y repítelo: muestran lo que pasa en ese momento.
- La dirección de Internet de cada persona sirve para contar los límites, y el juego no la guarda. Cloudflare la ve, como cualquier servidor.

## Retirarlo

En el Worker, abre **Settings**, **Domains & Routes** y desactiva `workers.dev`: nadie puede entrar y las salas se conservan. Para que no se vuelva a activar con el cambio siguiente, desconecta también el repositorio en **Settings**, **Builds**. Borrar el Worker borra además todas las salas.
