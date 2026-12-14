import { StyleSheet, Text, View } from 'react-native';
import { TROPHIES } from '../data/trophies';
import { C, MARGEN, SANS, SERIF, web } from '../theme';
import { ENTRADILLA, TITULO } from './Hero';

// sin WebGL: lista legible de los 19 trofeos
export function Fallback() {
  return (
    <View style={s.page}>
      <Text role="heading" aria-level={1} style={s.h1}>
        {TITULO}
      </Text>
      <Text style={s.lead}>{ENTRADILLA}</Text>
      <View role="list" style={s.list}>
        {TROPHIES.map((t) => (
          <View key={t.id} role="listitem" style={s.item}>
            <Text role="heading" aria-level={2} style={s.title}>
              {t.title}
            </Text>
            <Text style={s.fact}>{t.fact}</Text>
            <Text style={s.desc}>{t.description}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: web({ paddingHorizontal: MARGEN, paddingVertical: 'clamp(32px, 8vh, 80px)', gap: 24, maxWidth: 900 }),
  h1: web({ fontFamily: SERIF, fontWeight: '400', color: C.hueso, fontSize: 'clamp(44px, 8vw, 96px)', lineHeight: '0.98', letterSpacing: '-0.02em' }),
  lead: web({ fontFamily: SANS, color: C.hueso, fontSize: 20, lineHeight: '1.45' }),
  list: web({ gap: 32, marginTop: 24 }),
  item: web({ gap: 6 }),
  title: web({ fontFamily: SERIF, fontWeight: '400', color: C.hueso, fontSize: 28, lineHeight: '1.1' }),
  fact: web({ fontFamily: SANS, fontWeight: '600', color: C.laton, fontSize: 17 }),
  desc: web({ fontFamily: SANS, color: C.hueso, fontSize: 17, lineHeight: '1.55', maxWidth: '46ch' }),
});
