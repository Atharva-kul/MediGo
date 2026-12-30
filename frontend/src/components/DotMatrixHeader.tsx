import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { COLORS, FONTS, RADIUS } from '../theme';

interface Props {
  digest: string;
  eventCount: number;
  dotFontLoaded: boolean;
}

export function DotMatrixHeader({ digest, eventCount, dotFontLoaded }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.brandRow}>
        <View style={styles.glyphBox}>
          <Svg width={18} height={18} viewBox="0 0 18 18">
            <Circle cx={4} cy={4} r={1.8} fill={COLORS.ink} />
            <Circle cx={9} cy={4} r={1.8} fill={COLORS.ink} />
            <Circle cx={14} cy={4} r={1.8} fill={COLORS.red} />
            <Circle cx={4} cy={9} r={1.8} fill={COLORS.ink} />
            <Circle cx={9} cy={9} r={1.8} fill={COLORS.inkMuted} />
            <Circle cx={14} cy={9} r={1.8} fill={COLORS.ink} />
            <Circle cx={4} cy={14} r={1.8} fill={COLORS.ink} />
            <Circle cx={9} cy={14} r={1.8} fill={COLORS.ink} />
            <Circle cx={14} cy={14} r={1.8} fill={COLORS.ink} />
          </Svg>
        </View>
        <View>
          <Text
            style={[
              styles.brand,
              dotFontLoaded && { fontFamily: FONTS.dot, letterSpacing: 1.5, fontSize: 19 },
            ]}
          >
            MEDIGO
          </Text>
          <Text style={styles.subtitle}>
            ISOLATION ENGINE · #{digest.slice(0, 6).toUpperCase()}
          </Text>
        </View>
      </View>

      <View style={styles.statusPill}>
        <View style={styles.pulseDot} />
        <Text style={styles.statusText}>
          LOCAL · {String(eventCount).padStart(2, '0')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderMuted,
    backgroundColor: COLORS.bg,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  glyphBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: 3,
    lineHeight: 20,
  },
  subtitle: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 1.1,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.red,
  },
  statusText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.ink,
    letterSpacing: 0.8,
    fontWeight: '600',
  },
});
