import { StyleSheet, View } from 'react-native';
import { Experience } from './src/components/Experience';

export default function App() {
  return (
    <View role="main" style={s.main}>
      <Experience />
    </View>
  );
}

const s = StyleSheet.create({ main: { flex: 1, backgroundColor: '#000000' } });
