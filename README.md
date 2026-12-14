# La vitrina de Messi

Una vitrina 3D que se abre con el scroll y deja ver de cerca los 19 trofeos de Lionel Messi. Hecha con Expo (React Native Web), three.js y GSAP.

## Arrancar

```
npm install
npm run web
```

## Compilar

```
npx expo export --platform web
```

La web queda en `dist/`.

## Cambiar textos

Los títulos, datos, descripciones y preguntas de los trofeos están en `src/data/trophies.ts`. Los rótulos y la ficha están en `src/components/`. Las medidas y la línea de tiempo se explican en `docs/diseno.md`.

## Preguntas

Cada trofeo empieza apagado. Al pulsarlo sale de la balda a oscuras y hace una pregunta abierta; al responder (vale cualquier texto) se enciende y se abre su ficha. La pregunta de cada uno está en el campo `question` de `src/data/trophies.ts`. La respuesta no se guarda ni se envía a ningún sitio, y lo respondido se pierde al recargar.

El orden de la lista (botas, balones, Champions y Mundial) es el de Tab, Anterior/Siguiente y el contador.

## Créditos

Ver `CREDITOS.md` (modelos 3D y licencias).

## Publicar

Cada cambio en `main` se compila y se publica solo en GitHub Pages (`.github/workflows/pages.yml`). En Settings > Pages, la fuente tiene que ser «GitHub Actions». Si cambias el nombre del repositorio, cambia también `baseUrl` en `app.json`.
