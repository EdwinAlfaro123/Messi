import type { TextStyle, ViewStyle } from 'react-native';

export const C = { negro: '#000000', hueso: '#EFE7D8', ceniza: '#A89D8C', laton: '#D8A94E' };
export const SERIF = 'Young Serif, Georgia, serif';
export const SANS = "'Hanken Grotesk Variable', system-ui, sans-serif";
export const MARGEN = 'clamp(20px, 5vw, 72px)';

// react-native-web acepta clamp(), svh y cadenas que los tipos de RN no admiten
export const web = (s: Record<string, unknown>) => s as ViewStyle & TextStyle;

export const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
