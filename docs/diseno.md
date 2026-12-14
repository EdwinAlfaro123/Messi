# La vitrina de Messi: diseño y contratos

Página de una sola escena. Una vitrina de nogal sobre negro se abre con el scroll (pin + scrub), se encienden sus luces balda a balda y la cámara recorre los 19 trofeos. Al pulsar uno, sale de la balda hacia el visitante, se puede girar y se lee su ficha.

## Referencias visuales

- Vitrina de dos puertas en nogal macizo con tiras LED cálidas en cada balda (Artemest) y cornisa de vitrina de club.
- Sala de museo a oscuras: negro puro, la única luz sale del mueble. Sin cajas, sin degradados decorativos, sin bordes de color.
- Placa de trofeo: letra con serifa pesada, dato corto.

## Tokens

| Nombre | Valor | Uso |
| --- | --- | --- |
| negro | `#000000` | fondo, siempre puro |
| hueso | `#EFE7D8` | texto principal |
| ceniza | `#A89D8C` | texto secundario |
| latón | `#D8A94E` | foco de teclado y botón principal |
| nogal | `#4A2C1A` | madera |
| bombilla | `#FFD6A0` | luz de la vitrina |

Tipografía: Young Serif 400 (títulos y años) y Hanken Grotesk Variable (texto y botones). Sin mayúsculas sostenidas, sin etiquetas encima de los títulos, sin «·» ni «→».
Curvas CSS: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`.

## Sistema de coordenadas (three.js, +Y arriba, +Z hacia la cámara)

- Mueble: ancho exterior 3,6 (x de -1,8 a 1,8), fondo 0,9 (z de -0,45 a 0,45), suelo en y=0, alto total 4,42.
- Interior útil: x de -1,62 a 1,62.
- Superficie de cada balda (y donde se apoya el trofeo), de arriba abajo, índice 0 a 3: `[3.02, 2.12, 1.22, 0.36]`. Techo interior en y=4,12. Grosor de balda 0,05.
- Trofeo: origen en el centro de su base, mirando a +Z. Se coloca en z=0,02.
- Altura máxima: mundial 0,92; champions 0,80; balón 0,64; bota 0,56. Ancho máximo: champions 0,58; balón 0,50; bota 0,48; mundial 0,36.
- Bisagras de las puertas: x=±1,8, z=0,45. Cerradas ocupan y de 0,30 a 4,16 y se juntan en x=0.

## Contratos entre módulos

```ts
// src/three/trophies.ts
// loadTrophyModels('shelf') antes de crear materiales o trofeos; 'viewer' se carga en reposo.
// Mientras viewerReady() sea false, buildTrophy(..., 'viewer', ...) devuelve la versión shelf.
export function loadTrophyModels(detail: 'shelf' | 'viewer'): Promise<void>;
export function viewerReady(): boolean;
export type TrophyKind = 'mundial' | 'champions' | 'balon' | 'bota';
export interface TrophyMaterials { all: THREE.MeshStandardMaterial[]; /* + los que haga falta */ }
export function createTrophyMaterials(env: THREE.Texture): TrophyMaterials; // material.envMap = env en todos
export function buildTrophy(kind: TrophyKind, detail: 'shelf' | 'viewer', mats: TrophyMaterials): THREE.Group; // geometrías en caché por kind+detail

// src/three/environment.ts
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture; // sala oscura con tiras cálidas, PMREM

// src/three/cabinet.ts
export interface Cabinet {
  group: THREE.Group;
  setDoors(left: number, right: number): void;     // 0 cerrada, 1 abierta
  setTrophyLight(index: number, value: number): void; // 0 apagado, 1 encendido (uno por trofeo)
  dispose(): void;
}
export function createCabinet(env: THREE.Texture, slots: Slot[]): Cabinet;

// src/data/trophies.ts
export interface Trophy { id: string; kind: TrophyKind; shelf: 0|1|2|3; x: number; year: string; title: string; fact: string; description: string; question: string; }
export const answered: Set<string>; // trofeos respondidos en esta sesión
export const TROPHIES: Trophy[];
```

## Datos (orden de izquierda a derecha)

| id | balda | x | año | título | dato | descripción |
| --- | --- | --- | --- | --- | --- | --- |
| champions-2006 | 0 | -1.28 | 2006 | Champions League 2006 | Barcelona 2, Arsenal 1 | La primera. Tenía 18 años y vio la final de París desde fuera: se había lesionado en octavos contra el Chelsea y no llegó a tiempo. |
| champions-2009 | 0 | -0.64 | 2009 | Champions League 2009 | Barcelona 2, Manchester United 0 | Final de Roma. Marcó el segundo gol de cabeza, con 1,70 de altura y entre los centrales del United. Ese año el Barça ganó también la Liga y la Copa. |
| mundial-2022 | 0 | 0 | 2022 | Mundial de Catar | Argentina 3, Francia 3 (4-2 en penaltis) | Le faltaba este. Marcó siete goles en el torneo, dos de ellos en la final de Lusail, y le dieron el Balón de Oro del Mundial. Fue la tercera copa de Argentina, 36 años después de la de Maradona. |
| champions-2011 | 0 | 0.64 | 2011 | Champions League 2011 | Barcelona 3, Manchester United 1 | Final de Wembley, otra vez contra el United. Marcó el 2-1 con un disparo desde fuera del área y fue elegido mejor jugador del partido. |
| champions-2015 | 0 | 1.28 | 2015 | Champions League 2015 | Barcelona 3, Juventus 1 | Final de Berlín, con Suárez y Neymar a su lado. Los tres sumaron 122 goles esa temporada, y el Barça cerró su segundo triplete. |
| balon-2009 | 1 | -1.2 | 2009 | Balón de Oro 2009 | 473 puntos | El primero, con 22 años. Sacó 240 puntos a Cristiano Ronaldo, que quedó segundo. |
| balon-2010 | 1 | -0.4 | 2010 | Balón de Oro 2010 | 22,65 % de los votos | El año del podio de La Masia: segundo fue Iniesta y tercero, Xavi. Los tres se habían formado en el Barça. |
| balon-2011 | 1 | 0.4 | 2011 | Balón de Oro 2011 | 47,88 % de los votos | El tercero seguido. Hasta entonces solo lo había conseguido Michel Platini, entre 1983 y 1985. |
| balon-2012 | 1 | 1.2 | 2012 | Balón de Oro 2012 | 41,60 % de los votos | En 2012 marcó 91 goles entre el Barça y Argentina. Nadie había ganado cuatro Balones de Oro hasta ese día. |
| balon-2015 | 2 | -1.2 | 2015 | Balón de Oro 2015 | 41,33 % de los votos | Lo recuperó tras dos años de Cristiano Ronaldo. Venía de ganar la Liga, la Copa y la Champions. |
| balon-2019 | 2 | -0.4 | 2019 | Balón de Oro 2019 | 686 puntos | El más ajustado de los ocho: ganó a Virgil van Dijk por siete puntos. |
| balon-2021 | 2 | 0.4 | 2021 | Balón de Oro 2021 | 613 puntos | El año de la Copa América en Maracaná, su primer gran título con Argentina. Lewandowski se quedó a 33 puntos. |
| balon-2023 | 2 | 1.2 | 2023 | Balón de Oro 2023 | 462 puntos | El octavo, por el Mundial de Catar. Lo recogió siendo jugador del Inter Miami, el primero de la liga estadounidense en ganarlo. |
| bota-2010 | 3 | -1.35 | 2010 | Bota de Oro 2010 | 34 goles en Liga | La primera. Igualó los 34 goles de Ronaldo Nazário en la Liga 96-97. |
| bota-2012 | 3 | -0.81 | 2012 | Bota de Oro 2012 | 50 goles en Liga | El récord de la Liga en una temporada. Sigue en pie. |
| bota-2013 | 3 | -0.27 | 2013 | Bota de Oro 2013 | 46 goles en Liga | Marcó en 21 jornadas seguidas. Fue el primero en ganar la Bota de Oro dos años consecutivos. |
| bota-2017 | 3 | 0.27 | 2017 | Bota de Oro 2017 | 37 goles en Liga | El Madrid ganó aquella Liga, pero el máximo goleador de Europa jugaba en el Camp Nou. |
| bota-2018 | 3 | 0.81 | 2018 | Bota de Oro 2018 | 34 goles en Liga | La quinta. El Barça ganó la Liga con una sola derrota. |
| bota-2019 | 3 | 1.35 | 2019 | Bota de Oro 2019 | 36 goles en Liga | La sexta y la tercera seguida. Ningún otro futbolista tiene seis. |

## Textos de la interfaz

- Título (h1, solo para lectores de pantalla): «La vitrina de Messi»
- Paradas: «Seis Botas de Oro», «Ocho Balones de Oro», «Cuatro Champions», «Un Mundial», final «Elige un trofeo»; apoyo del final: «Pasa el ratón por encima para iluminarlo y pulsa para responder a su pregunta.» (táctil: «Pulsa uno para responder a su pregunta.»)
- Ficha: botones «Cerrar», «Anterior», «Siguiente»; ayuda «Arrastra para girarlo»
- Pie (solo al final): «Homenaje hecho por aficionados, sin relación con los organizadores. Modelo del Mundial: World Cup Trophy, de waimus, adaptado (CC BY-SA 4.0). Bota de Oro: zkiumix.» Con enlaces en «World Cup Trophy» y «CC BY-SA 4.0».
- Título de la pestaña: «La vitrina de Messi». Descripción: «Abre la vitrina y mira de cerca los 19 trofeos de Lionel Messi en 3D.»

## Línea de tiempo (pin + scrub, 10 unidades = 100 % del recorrido)

| Elemento | Papel | Empieza | Dura | Movimiento |
| --- | --- | --- | --- | --- |
| Título y botón | apoyo | 0,3 | 0,9 | se funden y suben 24 px |
| Cámara | guía | 0,2 | 2,8 | de la vitrina cerrada a frontal y centrada |
| Puerta izquierda | protagonista | 0,7 | 2,4 | abre |
| Puerta derecha | protagonista | 0,85 | 2,4 | abre, un pelo después |
| Luces de balda 0 a 3 | efecto | 1,5 / 1,85 / 2,1 / 2,3 | 0,7 | se encienden al abrirse la puerta |
| Cámara a balda 0 | guía | 3,4 | 1,1 | pausa hasta 5,1 |
| Cámara a baldas 1 y 2 | guía | 5,1 | 1,1 | pausa hasta 6,8 |
| Cámara a balda 3 | guía | 6,8 | 1,0 | pausa hasta 8,3 |
| Cámara a vista completa | guía | 8,3 | 1,2 | final y pausa |
| Rótulos | apoyo | con cada parada | 0,35 | fundido corto |

## Pregunta abierta

Pulsar un trofeo lo saca de la balda iluminado y baja a silueta en 300 ms mientras aparece su pregunta (campo `question`) con un cuadro de texto y «Responder». Vale cualquier texto con algún carácter que no sea espacio; vacío: «Escribe algo antes de responder.». La respuesta no se guarda. Al responder, el trofeo se enciende en 600 ms, se activan arrastre y autogiro y el panel pasa a la ficha. Lo respondido vive en `answered` (memoria) hasta recargar.

## Luz y orden

La vitrina se abre apagada. Cada trofeo tiene sus materiales (`envMapIntensity` 0,04 + 0,96·luz) y su luz, que sube con el ratón, el foco o el dedo (~220 ms) y baja (~350 ms). El orden de `TROPHIES` es: botas, balones, Champions y Mundial. Con Tab llegan los 19 desde el principio; al enfocar uno que no se ve, la página se desplaza a su parada.
