// una sola condición para la disposición vertical (título arriba, mueble abajo)
export const isPortrait = (w: number, h: number) => w / h < 1.1 || w < 820;
