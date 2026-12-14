import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TROPHIES, answered } from '../data/trophies';
import { AnswerField } from './AnswerField';
import { C, MARGEN, SANS, SERIF, reduced, web } from '../theme';

interface Props {
  openId: string | null;
  instant: boolean;
  portrait: boolean;
  onClose: () => void;
  onStep: (dir: 1 | -1) => void;
  onUnlock: (id: string) => void;
}

const bt = (name: string) => ({ dataSet: { vitrina: 'boton ' + name } }) as object;

export function Ficha({ openId, instant, portrait, onClose, onStep, onUnlock }: Props) {
  const [shown, setShown] = useState<string | null>(null); // trofeo que se pinta
  const [on, setOn] = useState(false); // entrada o salida
  const [swap, setSwap] = useState(false); // fundido corto al cambiar de trofeo
  const root = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLElement | null>(null);
  const [, bump] = useState(0);
  const [note, setNote] = useState(''); // anuncio al desbloquear
  const [kb, setKb] = useState(0); // alto del teclado en móvil
  const locked = shown !== null && !answered.has(shown);

  // entrada, cambio y salida
  useEffect(() => {
    if (openId) {
      if (shown && shown !== openId && instant) setShown(openId);
      else if (shown && shown !== openId) {
        setSwap(true);
        const t = setTimeout(() => (setShown(openId), setSwap(false)), reduced ? 0 : 100);
        return () => clearTimeout(t);
      }
      if (!shown) setShown(openId);
      const r = requestAnimationFrame(() => setOn(true));
      return () => cancelAnimationFrame(r);
    }
    setOn(false);
    const t = setTimeout(() => setShown(null), reduced ? 0 : 180);
    return () => clearTimeout(t);
  }, [openId, shown, instant]);

  // foco en Cerrar al abrir la ficha o al desbloquear; con el código, lo toma el campo
  const mounted = shown !== null;
  useEffect(() => {
    const a = document.activeElement;
    if (mounted && !locked && (!a || a === document.body || !root.current?.contains(a))) closeBtn.current?.focus({ preventScroll: true });
  }, [mounted, locked]);
  useEffect(() => setNote(''), [shown]);

  // con el teclado de móvil abierto, el panel sube para que el campo siga visible
  useEffect(() => {
    const vv = window.visualViewport;
    if (!openId || !vv) return;
    const upd = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    upd();
    vv.addEventListener('resize', upd);
    vv.addEventListener('scroll', upd);
    return () => {
      vv.removeEventListener('resize', upd);
      vv.removeEventListener('scroll', upd);
      setKb(0);
    };
  }, [openId]);

  // acierto: se enciende el trofeo y el panel pasa a la ficha con un fundido corto
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const success = (id: string, title: string) => {
    onUnlock(id);
    setSwap(true);
    timer.current = setTimeout(() => (setSwap(false), setNote(title), bump((n) => n + 1)), reduced ? 0 : 120);
  };

  // Escape y trampa de foco
  useEffect(() => {
    if (!openId) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab' && root.current) {
        const f = Array.from(root.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, [tabindex="0"]'));
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i === f.length - 1 ? 0 : i + 1;
        e.preventDefault();
        f[next].focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [openId, onClose]);

  if (!shown) return null;
  const idx = TROPHIES.findIndex((t) => t.id === shown);
  const t = TROPHIES[idx];
  const panel = portrait ? [s.panelV, locked ? { height: 'auto', maxHeight: '64%', bottom: kb } : null] : s.panelH;
  const anim = {
    opacity: on && !swap ? 1 : 0,
    transform: [{ translateY: on ? 0 : 12 }],
    transitionProperty: 'opacity, transform',
    transitionDuration: swap ? '100ms' : on ? '350ms' : '180ms',
    transitionTimingFunction: 'var(--ease-out)',
  };

  return (
    <View
      ref={root as any}
      role="dialog"
      aria-modal={true}
      aria-labelledby="ficha-titulo"
      pointerEvents="box-none"
      style={s.root}
      {...({ dataSet: { vitrina: 'ficha' } } as object)}
    >
      <View pointerEvents="box-none" style={[s.fill, web(anim)]}>
        <Pressable
          ref={closeBtn as any}
          role="button"
          onPress={onClose}
          style={s.close}
          {...bt('secundario')}
        >
          <Text style={s.btnText}>Cerrar</Text>
        </Pressable>
        {!locked && (
          <Text style={[s.help, portrait ? s.helpV : s.helpH]} pointerEvents="none">
            Arrastra para girarlo
          </Text>
        )}
        <Text aria-live="polite" style={s.sr}>
          {note}
        </Text>
        <View style={panel} {...({ dataSet: { vitrina: 'panel' } } as object)}>
          <View style={s.scroll}>
            {locked ? (
              <>
                <Text id="ficha-titulo" role="heading" aria-level={2} style={s.question}>
                  {t.question}
                </Text>
                <AnswerField key={t.id} question={t.question} onSuccess={() => success(t.id, t.title)} />
              </>
            ) : (
              <>
                <Text id="ficha-titulo" role="heading" aria-level={2} style={s.title}>
                  {t.title}
                </Text>
                <Text style={s.fact}>{t.fact}</Text>
                <Text style={s.desc}>{t.description}</Text>
              </>
            )}
          </View>
          <View style={s.nav}>
            <Pressable role="button" onPress={() => onStep(-1)} style={s.navBtn} {...bt('secundario')}>
              <Text style={s.btnText}>Anterior</Text>
            </Pressable>
            <Text style={s.count} aria-live="polite">
              {idx + 1} de {TROPHIES.length}
            </Text>
            <Pressable role="button" onPress={() => onStep(1)} style={s.navBtn} {...bt('secundario')}>
              <Text style={s.btnText}>Siguiente</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const panelBase = {
  position: 'absolute',
  gap: 16,
} as const;

const s = StyleSheet.create({
  root: web({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 5 }),
  fill: web({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }),
  panelH: web({
    ...panelBase,
    top: 0,
    bottom: 0,
    right: 0,
    width: '50%',
    justifyContent: 'center',
    paddingLeft: 'clamp(16px, 3vw, 48px)',
    paddingRight: MARGEN,
    paddingVertical: 'calc(clamp(20px, 5vw, 72px) + 56px)',
  }),
  panelV: web({
    ...panelBase,
    left: 0,
    right: 0,
    bottom: 0,
    height: '46%',
    paddingHorizontal: MARGEN,
    paddingTop: 8,
    paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
  }),
  sr: web({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }),
  scroll: web({ flexShrink: 1, minHeight: 0, gap: 16, padding: 6, margin: -6, overflow: 'auto', overscrollBehavior: 'contain' }),
  close: web({ position: 'absolute', top: MARGEN, right: MARGEN, minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center', zIndex: 2, color: C.hueso }),
  help: web({ position: 'absolute', fontFamily: SANS, fontSize: 14, color: C.ceniza }),
  helpH: web({ left: MARGEN, bottom: MARGEN }),
  helpV: web({ left: MARGEN, bottom: 'calc(46% + 8px)' }),
  question: web({ fontFamily: SERIF, fontWeight: '400', color: C.hueso, fontSize: 'clamp(22px, 2.4vw, 34px)', lineHeight: '1.15' }),
  title: web({ fontFamily: SERIF, fontWeight: '400', color: C.hueso, fontSize: 'clamp(28px, 3.6vw, 54px)', lineHeight: '1.05', letterSpacing: '-0.01em' }),
  fact: web({ fontFamily: SANS, fontWeight: '600', color: C.laton, fontSize: 18, lineHeight: '1.35' }),
  desc: web({ fontFamily: SANS, color: C.hueso, fontSize: 17, lineHeight: '1.55', maxWidth: '46ch' }),
  nav: web({ flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8, flexWrap: 'wrap' }),
  navBtn: web({ minHeight: 44, minWidth: 44, paddingHorizontal: 4, justifyContent: 'center', color: C.hueso }),
  btnText: web({ fontFamily: SANS, fontWeight: '600', fontSize: 17, color: 'inherit' }),
  count: web({ fontVariant: ['tabular-nums'], fontFamily: SANS, fontSize: 15, color: C.ceniza, minWidth: 64, textAlign: 'center' }),
});
