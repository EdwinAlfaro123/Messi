import { StyleSheet, Text, View } from 'react-native';
import { C, MARGEN, SANS, SERIF, web } from '../theme';

const STOPS = ['Seis Botas de Oro', 'Ocho Balones de Oro', 'Cuatro Champions', 'Un Mundial', 'Elige un trofeo'];

// enlaces que siguen pulsables aunque el rótulo no reciba clics
const link = (href: string) => ({ href, hrefAttrs: { target: '_blank', rel: 'noopener' } }) as object;

// rótulos de parada: se muestran y ocultan desde la línea de tiempo (opacidad)
export function Captions({ setRef }: { setRef: (i: number, el: HTMLElement | null) => void }) {
  return (
    <>
      {STOPS.map((t, i) => (
        <View
          key={t}
          ref={((el: HTMLElement | null) => setRef(i, el)) as any}
          pointerEvents="none"
          style={s.box}
        >
          <Text role="heading" aria-level={2} style={s.title}>
            {t}
          </Text>
          {i === 4 && (
            <>
              <Text style={s.support} {...({ dataSet: { vitrina: 'apoyo-raton' } } as object)}>
                Pasa el ratón por encima para iluminarlo y pulsa para responder a su pregunta.
              </Text>
              <Text style={s.support} {...({ dataSet: { vitrina: 'apoyo-tactil' } } as object)}>
                Pulsa uno para responder a su pregunta.
              </Text>
              <Text style={s.legal}>
                Homenaje hecho por aficionados, sin relación con los organizadores. Modelo del Mundial:{' '}
                <Text {...link('https://sketchfab.com/3d-models/world-cup-trophy-c4ae2dd470194a81b856ad84620d8beb')} style={s.link}>
                  World Cup Trophy
                </Text>
                , de waimus, adaptado (
                <Text {...link('https://creativecommons.org/licenses/by-sa/4.0/')} style={s.link}>
                  CC BY-SA 4.0
                </Text>
                ). Bota de Oro: zkiumix.
              </Text>
            </>
          )}
        </View>
      ))}
    </>
  );
}

const s = StyleSheet.create({
  box: web({
    position: 'absolute',
    left: MARGEN,
    right: MARGEN,
    bottom: MARGEN,
    opacity: 0,
    visibility: 'hidden',
    gap: 10,
  }),
  title: web({ fontFamily: SERIF, fontWeight: '400', color: C.hueso, fontSize: 'clamp(28px, 4.2vw, 56px)', lineHeight: '1.05', letterSpacing: '-0.01em' }),
  support: web({ fontFamily: SANS, color: C.ceniza, fontSize: 17, lineHeight: '1.4' }),
  link: web({ color: C.ceniza, textDecorationLine: 'underline', pointerEvents: 'auto' }),
  legal: web({ fontFamily: SANS, color: C.ceniza, fontSize: 13, lineHeight: '1.45', maxWidth: '64ch', marginTop: 6 }),
});
