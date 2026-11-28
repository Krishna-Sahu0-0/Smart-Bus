import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../utils/constants';

export default function Header({ title, subtitle, tone = 'light' }) {
  const titleColor = tone === 'ink' ? colors.ink : colors.white;
  const subtitleColor = tone === 'ink' ? colors.muted : colors.muted;
  return <View style={styles.wrap}><Text style={[styles.title, { color: titleColor }]}>{title}</Text><Text style={[styles.subtitle, { color: subtitleColor }]}>{subtitle}</Text></View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  title: { color: colors.white, fontSize: 22, lineHeight: 28, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 16, fontWeight: '700' },
});