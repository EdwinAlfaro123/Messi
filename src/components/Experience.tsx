import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { TROPHIES } from '../data/trophies';
import type { Stage } from '../three/stage';
import { isPortrait } from '../layout';
import { C, SANS, reduced, web } from '../theme';
import { Captions } from './Captions';
import { Fallback } from './Fallback';
import { Ficha } from './Ficha';

const layer = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

export function Experience() {
  const { width, height } = useWindowDimensions();
  const portrait = isPortrait(width, height);
  const [ready, setReady] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [instant, setInstant] = useState(false);

  const stage = useRef<Stage | null>(null);
  const els = useRef({
    stage: null as HTMLElement | null,
    scene: null as HTMLElement | null,
    caps: [] as (HTMLElement | null)[],
    layer: null as HTMLElement | null,
    label: null as HTMLElement | null,
    grab: null as HTMLElement | null,
    canvas: null as HTMLCanvasElement | null,
    btns: [] as (HTMLButtonElement | null)[],
  });
  const e = els.current;

  useEffect(() => {
    const { canvas, stage: stageEl, scene, label, grab } = e;
    if (!canvas || !stageEl || !scene || !label || !grab) return;
    let dead = false;
    let s: Stage | null = null;
    import('../three/stage')
      .then(({ createStage }) => {
        if (dead) return;
        s = createStage(
          {
            canvas,
            stage: stageEl,
            scene,
            captions: e.caps as HTMLElement[],
            buttons: e.btns as HTMLButtonElement[],
            label,
            grab,
            reduced,
          },
          {
            onReady: () => setReady(true),
            onViewer: (id, quick) => (setInstant(!!quick), setOpenId(id)),
            onUnsupported: () => setUnsupported(true),
          },
        );
        stage.current = s;
      })
      .catch(() => !dead && setUnsupported(true));
    return () => {
      dead = true;
      s?.dispose();
      stage.current = null;
    };
  }, [e]);

  // con la ficha abierta: página sin scroll, el resto inerte y el foco vuelve al botón al cerrar
  const wasOpen = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    const inert = [e.layer, ...e.caps];
    inert.forEach((n) => n && ((n as any).inert = !!openId));
    if (openId) {
      root.style.overflow = 'hidden';
      const stop = (ev: TouchEvent) => {
        if (!(ev.target as HTMLElement).closest?.('[data-vitrina~="panel"]')) ev.preventDefault();
      };
      document.addEventListener('touchmove', stop, { passive: false });
      wasOpen.current = true;
      return () => {
        root.style.overflow = '';
        document.removeEventListener('touchmove', stop);
      };
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      stage.current?.restoreFocus();
    }
  }, [openId, e]);

  const close = useCallback(() => stage.current?.close(), []);
  const step = useCallback((d: 1 | -1) => stage.current?.step(d), []);

  if (unsupported) return <Fallback />;

  return (
    <View style={s.wrap}>
      <View
        ref={((n: HTMLElement | null) => (e.stage = n)) as any}
        style={[s.stage, reduced ? s.stageFlow : s.stagePin]}
      >
        <Text role="heading" aria-level={1} style={s.sr}>
          La vitrina de Messi
        </Text>
        <View ref={((n: HTMLElement | null) => (e.scene = n)) as any} style={reduced ? s.sceneFlow : s.scenePin}>
          <canvas
            ref={(n) => {
              e.canvas = n;
            }}
            style={{
              ...layer,
              display: 'block',
              opacity: ready ? 1 : 0,
              transition: reduced ? 'none' : 'opacity 600ms var(--ease-out)',
            }}
          />
          <div ref={(n) => void (e.layer = n)} style={{ ...layer, pointerEvents: 'none' }}>
            {TROPHIES.map((t, i) => (
              <button
                key={t.id}
                ref={(n) => void (e.btns[i] = n)}
                type="button"
                aria-label={t.title}
                data-vitrina="trofeo"
                data-on="0"
              />
            ))}
            <div
              ref={(n) => void (e.label = n)}
              data-vitrina="etiqueta"
              aria-hidden="true"
              style={{
                fontFamily: SANS,
                fontSize: 14,
                fontWeight: 500,
                color: C.hueso,
                background: '#000',
                padding: '4px 8px',
              }}
            />
          </div>
          <div ref={(n) => void (e.grab = n)} style={{ ...layer, touchAction: 'none', pointerEvents: 'none' }} />
          <div
            style={{ ...layer, pointerEvents: 'none', opacity: openId ? 0 : 1, transition: reduced ? 'none' : 'opacity 150ms var(--ease-out)' }}
          >
            <Captions setRef={(i, n) => (e.caps[i] = n)} />
          </div>
        </View>
        <Ficha openId={openId} instant={instant} portrait={portrait} onClose={close} onStep={step}
          onUnlock={(id) => stage.current?.unlock(id)} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sr: web({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }),
  wrap: web({ display: 'block', backgroundColor: C.negro }),
  stage: web({ position: 'relative', backgroundColor: C.negro }),
  stagePin: web({ height: '100svh', overflow: 'hidden' }),
  stageFlow: web({ minHeight: '100svh' }),
  scenePin: web({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }),
  sceneFlow: web({ position: 'relative', height: '100svh' }),
});
