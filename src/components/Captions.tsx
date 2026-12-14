import { StyleSheet, Text, View } from 'react-native';
import { C, MARGEN, SANS, SERIF, web } from '../theme';

const STOPS = ['Un Mundial y cuatro Champions', 'Ocho Balones de Oro', 'Seis Botas de Oro', 'Elige un trofeo'];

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
          {i === 3 && (
            <>
              <Text style={s.support}>Pulsa cualquiera para verlo de cerca.</Text>
              <Text style={s.legal}>
                Homenaje hecho por aficionados, sin relación con los organizadores. Los trofeos son modelos 3D propios.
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
  legal: web({ fontFamily: SANS, color: C.ceniza, fontSize: 13, lineHeight: '1.45', maxWidth: '64ch', marginTop: 6 }),
});
