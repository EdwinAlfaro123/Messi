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

Los títulos, datos y descripciones de los trofeos están en `src/data/trophies.ts`. Los textos de la portada, los rótulos y la ficha están en `src/components/`. Las medidas y la línea de tiempo se explican en `docs/diseno.md`.
