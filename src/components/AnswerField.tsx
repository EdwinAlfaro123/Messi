import { useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { C, SANS, web } from '../theme';

interface Props {
  question: string;
  onSuccess: () => void;
}

// La respuesta no se guarda ni se envía: solo cuenta que haya escrito algo
export function AnswerField({ question, onSuccess }: Props) {
  const [value, setValue] = useState('');
  const [empty, setEmpty] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const errId = useId();

  // foco al abrir o al venir de otro campo; si el foco ya está en un botón de la ficha, se respeta
  useEffect(() => {
    const a = document.activeElement;
    const dlg = area.current?.closest('[role="dialog"]');
    if (!a || !dlg?.contains(a) || a.tagName === 'TEXTAREA') area.current?.focus({ preventScroll: true });
  }, []);

  const send = () => {
    if (!value.trim()) {
      setEmpty(true);
      area.current?.focus({ preventScroll: true });
      return;
    }
    onSuccess();
  };

  return (
    <div>
      <textarea
        ref={area}
        data-vitrina="respuesta"
        rows={3}
        maxLength={500}
        aria-label={question}
        aria-describedby={errId}
        placeholder="Escribe lo que quieras"
        value={value}
        onChange={(e) => (setValue(e.target.value), setEmpty(false))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        style={{
          display: 'block', boxSizing: 'border-box', width: '100%', resize: 'none', margin: 0, padding: 12,
          border: '1px solid #5c5447', borderRadius: 0, background: 'transparent', color: C.hueso,
          font: `17px/1.4 ${SANS}`,
        }}
      />
      <div id={errId} role="alert" style={{ minHeight: 24, margin: '8px 0', fontFamily: SANS, fontSize: 16, color: C.hueso }}>
        {empty ? 'Escribe algo antes de responder.' : ''}
      </div>
      <Pressable role="button" onPress={send} style={s.btn} {...({ dataSet: { vitrina: 'boton primario' } } as object)}>
        <Text style={s.btnText}>Responder</Text>
      </Pressable>
    </div>
  );
}

const s = StyleSheet.create({
  btn: web({ alignSelf: 'flex-start', backgroundColor: C.laton, minHeight: 48, paddingHorizontal: 28, borderRadius: 999, justifyContent: 'center' }),
  btnText: web({ fontFamily: SANS, fontWeight: '600', fontSize: 17, color: '#000000' }),
});
