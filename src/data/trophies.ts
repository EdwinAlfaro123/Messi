import type { TrophyKind } from '../three/trophies';

export interface Trophy {
  id: string;
  kind: TrophyKind;
  shelf: 0 | 1 | 2 | 3;
  x: number;
  year: string;
  title: string;
  fact: string;
  description: string;
  question: string;
}

// trofeos ya respondidos en esta sesión (solo en memoria)
export const answered = new Set<string>();

// Orden de Tab, Anterior/Siguiente y contador: botas, balones, Champions y Mundial.
export const TROPHIES: Trophy[] = [
  { id: 'bota-2010', kind: 'bota', shelf: 3, x: -1.35, year: '2010', title: 'Bota de Oro 2010', fact: '34 goles en Liga', description: 'La primera. Igualó los 34 goles de Ronaldo Nazário en la Liga 96-97.', question: '¿Qué hiciste por primera vez y te salió mejor de lo que esperabas?' },
  { id: 'bota-2012', kind: 'bota', shelf: 3, x: -0.81, year: '2012', title: 'Bota de Oro 2012', fact: '50 goles en Liga', description: 'El récord de la Liga en una temporada. Sigue en pie.', question: '¿Cuál es tu récord personal, aunque solo lo sepas tú?' },
  { id: 'bota-2013', kind: 'bota', shelf: 3, x: -0.27, year: '2013', title: 'Bota de Oro 2013', fact: '46 goles en Liga', description: 'Marcó en 21 jornadas seguidas. Fue el primero en ganar la Bota de Oro dos años consecutivos.', question: '¿Qué haces todos los días sin fallar?' },
  { id: 'bota-2017', kind: 'bota', shelf: 3, x: 0.27, year: '2017', title: 'Bota de Oro 2017', fact: '37 goles en Liga', description: 'El Madrid ganó aquella Liga, pero el máximo goleador de Europa jugaba en el Camp Nou.', question: '¿Cuándo hiciste algo muy bien y aun así no ganaste?' },
  { id: 'bota-2018', kind: 'bota', shelf: 3, x: 0.81, year: '2018', title: 'Bota de Oro 2018', fact: '34 goles en Liga', description: 'La quinta. El Barça ganó la Liga con una sola derrota.', question: '¿A quién le pasarías el balón en un momento difícil?' },
  { id: 'bota-2019', kind: 'bota', shelf: 3, x: 1.35, year: '2019', title: 'Bota de Oro 2019', fact: '36 goles en Liga', description: 'La sexta y la tercera seguida. Ningún otro futbolista tiene seis.', question: '¿Qué repetirías tres veces seguidas sin cansarte?' },
  { id: 'balon-2009', kind: 'balon', shelf: 1, x: -1.2, year: '2009', title: 'Balón de Oro 2009', fact: '473 puntos', description: 'El primero, con 22 años. Sacó 240 puntos a Cristiano Ronaldo, que quedó segundo.', question: '¿Qué logro tuyo merece un premio?' },
  { id: 'balon-2010', kind: 'balon', shelf: 1, x: -0.4, year: '2010', title: 'Balón de Oro 2010', fact: '22,65 % de los votos', description: 'El año del podio de La Masia: segundo fue Iniesta y tercero, Xavi. Los tres se habían formado en el Barça.', question: '¿Con qué dos amigos compartirías un podio?' },
  { id: 'balon-2011', kind: 'balon', shelf: 1, x: 0.4, year: '2011', title: 'Balón de Oro 2011', fact: '47,88 % de los votos', description: 'El tercero seguido. Hasta entonces solo lo había conseguido Michel Platini, entre 1983 y 1985.', question: '¿A quién admiras tanto que te gustaría igualar?' },
  { id: 'balon-2012', kind: 'balon', shelf: 1, x: 1.2, year: '2012', title: 'Balón de Oro 2012', fact: '41,60 % de los votos', description: 'En 2012 marcó 91 goles entre el Barça y Argentina. Nadie había ganado cuatro Balones de Oro hasta ese día.', question: '¿Cuál ha sido el mejor año de tu vida y por qué?' },
  { id: 'balon-2015', kind: 'balon', shelf: 2, x: -1.2, year: '2015', title: 'Balón de Oro 2015', fact: '41,33 % de los votos', description: 'Lo recuperó tras dos años de Cristiano Ronaldo. Venía de ganar la Liga, la Copa y la Champions.', question: '¿Qué perdiste una vez y conseguiste recuperar?' },
  { id: 'balon-2019', kind: 'balon', shelf: 2, x: -0.4, year: '2019', title: 'Balón de Oro 2019', fact: '686 puntos', description: 'El más ajustado de los ocho: ganó a Virgil van Dijk por siete puntos.', question: '¿Qué has conseguido por muy poco?' },
  { id: 'balon-2021', kind: 'balon', shelf: 2, x: 0.4, year: '2021', title: 'Balón de Oro 2021', fact: '613 puntos', description: 'El año de la Copa América en Maracaná, su primer gran título con Argentina. Lewandowski se quedó a 33 puntos.', question: '¿Qué esperaste durante años hasta que por fin llegó?' },
  { id: 'balon-2023', kind: 'balon', shelf: 2, x: 1.2, year: '2023', title: 'Balón de Oro 2023', fact: '462 puntos', description: 'El octavo, por el Mundial de Catar. Lo recogió siendo jugador del Inter Miami, el primero de la liga estadounidense en ganarlo.', question: '¿Qué te gustaría que recordaran de ti?' },
  { id: 'champions-2006', kind: 'champions', shelf: 0, x: -1.28, year: '2006', title: 'Champions League 2006', fact: 'Barcelona 2, Arsenal 1', description: 'La primera. Tenía 18 años y vio la final de París desde fuera: se había lesionado en octavos contra el Chelsea y no llegó a tiempo.', question: '¿Qué momento importante te perdiste y te habría gustado vivir?' },
  { id: 'champions-2009', kind: 'champions', shelf: 0, x: -0.64, year: '2009', title: 'Champions League 2009', fact: 'Barcelona 2, Manchester United 0', description: 'Final de Roma. Marcó el segundo gol de cabeza, con 1,70 de altura y entre los centrales del United. Ese año el Barça ganó también la Liga y la Copa.', question: '¿Cuándo sorprendiste a todos haciendo algo que nadie esperaba?' },
  { id: 'champions-2011', kind: 'champions', shelf: 0, x: 0.64, year: '2011', title: 'Champions League 2011', fact: 'Barcelona 3, Manchester United 1', description: 'Final de Wembley, otra vez contra el United. Marcó el 2-1 con un disparo desde fuera del área y fue elegido mejor jugador del partido.', question: '¿A qué lugar volverías mañana mismo?' },
  { id: 'champions-2015', kind: 'champions', shelf: 0, x: 1.28, year: '2015', title: 'Champions League 2015', fact: 'Barcelona 3, Juventus 1', description: 'Final de Berlín, con Suárez y Neymar a su lado. Los tres sumaron 122 goles esa temporada, y el Barça cerró su segundo triplete.', question: '¿Quiénes son las dos personas que mejor te acompañan?' },
  { id: 'mundial-2022', kind: 'mundial', shelf: 0, x: 0, year: '2022', title: 'Mundial de Catar', fact: 'Argentina 3, Francia 3 (4-2 en penaltis)', description: 'Le faltaba este. Marcó siete goles en el torneo, dos de ellos en la final de Lusail, y le dieron el Balón de Oro del Mundial. Fue la tercera copa de Argentina, 36 años después de la de Maradona.', question: '¿Qué sueño te falta por cumplir?' },
];
