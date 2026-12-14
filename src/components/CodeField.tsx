import { useEffect, useId, useRef, useState } from 'react';
import { reduced, C, SERIF, SANS } from '../theme';

interface Props {
  code: string;
  onSuccess: () => void;
}

const SLOT = 56;
const GAP = 14;
const SHAKE = [0, -8, 8, -5, 5, 0].map((x) => ({ transform: `translateX(${x}px)` }));

// un solo input real; los cuatro huecos son solo dibujo
export function CodeField({ code, onSuccess }: Props) {
  const [value, setValue] = useState('');
  const [bad, setBad] = useState(false);
  const [focus, setFocus] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const errId = useId();

  // foco al abrir o al venir de otro campo; si el foco ya está en un botón de la ficha, se respeta
  useEffect(() => {
    const a = document.activeElement;
    const dlg = input.current?.closest('[role="dialog"]');
    if (!a || !dlg?.contains(a) || a.tagName === 'INPUT') input.current?.focus({ preventScroll: true });
    return () => clearTimeout(timer.current);
  }, []);

  const change = (raw: string) => {
    clearTimeout(timer.current);
    const v = raw.replace(/\D/g, '').slice(0, 4);
    if (v) setBad(false);
    setValue(v);
    if (v.length < 4) return;
    if (v === code) return onSuccess();
    // se ve la cuarta cifra un instante, luego se vacía
    timer.current = setTimeout(() => {
      setBad(true);
      setValue('');
      if (!reduced) row.current?.animate(SHAKE, { duration: 250, easing: 'ease-out' });
    }, 140);
  };

  return (
    <div>
      <div ref={row} style={{ position: 'relative', display: 'flex', gap: GAP, width: SLOT * 4 + GAP * 3 }}>
        {[0, 1, 2, 3].map((i) => {
          const active = focus && i === Math.min(value.length, 3);
          return (
            <div key={i} aria-hidden="true" style={{ width: SLOT, height: 76, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }}>
              <span style={{ fontFamily: SERIF, fontSize: 48, lineHeight: '56px', height: 56, color: C.hueso }}>{value[i] ?? ''}</span>
              <span style={{ alignSelf: 'stretch', marginTop: 8, height: active ? 4 : 2, background: active || value[i] ? C.hueso : C.ceniza }} />
            </div>
          );
        })}
        <input
          ref={input}
          data-vitrina="codigo"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-label="Código de cuatro cifras"
          aria-describedby={errId}
          aria-invalid={bad}
          value={value}
          onChange={(e) => change(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            change(e.clipboardData.getData('text'));
          }}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, padding: 0, border: 0, outline: 'none', background: 'transparent', color: 'transparent', caretColor: 'transparent', font: `16px ${SANS}`, cursor: 'text' }}
        />
      </div>
      <div id={errId} role="alert" style={{ minHeight: 24, marginTop: 12, fontFamily: SANS, fontSize: 16, color: C.hueso }}>
        {bad ? 'Ese código no es. Prueba otra vez.' : ''}
      </div>
    </div>
  );
}
