import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, MARGEN, SANS, SERIF, reduced, web } from '../theme';

interface Props {
  portrait: boolean;
  setRef: (el: HTMLElement | null) => void;
  onOpen: () => void;
}

export const TITULO = 'La vitrina de Messi';
export const ENTRADILLA = 'Ocho Balones de Oro, seis Botas de Oro, cuatro Champions y un Mundial.';

export function Hero({ portrait, setRef, onOpen }: Props) {
  const place = reduced
    ? { position: 'relative', paddingTop: 'clamp(32px, 8vh, 80px)', paddingBottom: 'clamp(20px, 4vh, 40px)', maxWidth: 900 }
    : portrait
      ? { position: 'absolute', zIndex: 1, top: 0, left: 0, right: 0, paddingTop: 'clamp(32px, 9vh, 80px)' }
      : { position: 'absolute', zIndex: 1, top: 0, bottom: 0, left: 0, width: '46%', justifyContent: 'center' };
  return (
    <View ref={setRef as any} pointerEvents="box-none" style={[s.box, web(place)]}>
      <Text role="heading" aria-level={1} style={s.h1}>
        {TITULO}
      </Text>
      <Text style={s.lead}>{ENTRADILLA}</Text>
      <Pressable
        role="button"
        onPress={onOpen}
        style={s.btn}
        {...({ dataSet: { vitrina: 'boton primario' } } as object)}
      >
        <Text style={s.btnText}>Abrir la vitrina</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  box: web({ paddingHorizontal: MARGEN, gap: 24 }),
  h1: web({
    fontFamily: SERIF,
    fontWeight: '400',
    color: C.hueso,
    fontSize: 'clamp(44px, 8vw, 96px)',
    lineHeight: '0.98',
    letterSpacing: '-0.02em',
    textWrap: 'balance',
  }),
  lead: web({ fontFamily: SANS, color: C.hueso, fontSize: 'clamp(17px, 1.6vw, 22px)', lineHeight: '1.45', maxWidth: '36ch' }),
  btn: web({
    alignSelf: 'flex-start',
    backgroundColor: C.laton,
    minHeight: 52,
    paddingHorizontal: 30,
    borderRadius: 999,
    justifyContent: 'center',
  }),
  btnText: web({ fontFamily: SANS, fontWeight: '600', fontSize: 17, color: '#000000' }),
});
