import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import { COLORS, FONTS, RADIUS } from '../theme';
import { ProfileSummary, StateStats } from '../types';

interface Props {
  summaries: ProfileSummary[];
  stats: StateStats;
  activeProfileId: string;
  dotFontLoaded: boolean;
}

export function GlyphRing({ summaries, stats, activeProfileId, dotFontLoaded }: Props) {
  const s1 = summaries[0];
  const s2 = summaries[1];

  const ratio1 =
    s1 && s1.total_occurrences > 0
      ? (s1.acknowledged_count + s1.dismissed_count) / s1.total_occurrences
      : 0;
  const ratio2 =
    s2 && s2.total_occurrences > 0
      ? (s2.acknowledged_count + s2.dismissed_count) / s2.total_occurrences
      : 0;

  const size = 152;
  const center = size / 2;
  const rOuter = 62;
  const rInner = 46;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;

  const activeTotal =
    stats.acknowledged_occurrences + stats.dismissed_occurrences;
  const allTotal = activeTotal + stats.pending_occurrences;

  return (
    <View style={styles.card}>
      {/* Subtle Nothing dot-matrix backdrop */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="dotGrid" width={14} height={14} patternUnits="userSpaceOnUse">
              <Circle cx={2} cy={2} r={0.95} fill={COLORS.dotGrid} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width="100%" height="100%" fill="url(#dotGrid)" opacity={0.55} />
        </Svg>
      </View>

      <View style={styles.topRow}>
        <View style={styles.eyebrowPill}>
          <View style={styles.redDot} />
          <Text style={styles.eyebrowText}>SHARED PHONE · TWO PROFILES</Text>
        </View>
        <Text style={styles.clockLabel}>08:00 · AM-01</Text>
      </View>

      <View style={styles.body}>
        {/* Concentric Nothing Glyph Ring */}
        <View style={styles.ringWrap}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            {/* Outer decorative segmented ticks */}
            <Circle
              cx={center}
              cy={center}
              r={72}
              stroke={COLORS.border}
              strokeWidth={1}
              strokeDasharray="2 7"
              fill="none"
            />
            {/* Outer track (Profile 1) */}
            <Circle
              cx={center}
              cy={center}
              r={rOuter}
              stroke="#ECECEF"
              strokeWidth={8}
              fill="none"
            />
            <Circle
              cx={center}
              cy={center}
              r={rOuter}
              stroke={COLORS.ink}
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(ratio1 * cOuter, ratio1 > 0 ? 10 : 0)} ${cOuter}`}
              rotation={-90}
              origin={`${center}, ${center}`}
              fill="none"
            />
            {/* Inner track (Profile 2) */}
            <Circle
              cx={center}
              cy={center}
              r={rInner}
              stroke="#ECECEF"
              strokeWidth={7}
              fill="none"
            />
            <Circle
              cx={center}
              cy={center}
              r={rInner}
              stroke={COLORS.red}
              strokeWidth={7}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(ratio2 * cInner, ratio2 > 0 ? 10 : 0)} ${cInner}`}
              rotation={-90}
              origin={`${center}, ${center}`}
              fill="none"
            />
          </Svg>

          <View style={styles.ringCenter}>
            <Text
              style={[
                styles.ringValue,
                dotFontLoaded && { fontFamily: FONTS.dot, fontSize: 24 },
              ]}
            >
              {activeTotal}/{allTotal}
            </Text>
            <Text style={styles.ringCaption}>RESPONDED</Text>
          </View>
        </View>

        {/* Right telemetry column */}
        <View style={styles.telemetry}>
          {summaries.map((s, idx) => {
            const isSelected = s.profile.profile_id === activeProfileId;
            const ringColor = idx === 0 ? COLORS.ink : COLORS.red;
            return (
              <View
                key={s.profile.profile_id}
                style={[styles.memberStat, isSelected && styles.memberStatActive]}
              >
                <View style={styles.memberHeader}>
                  <View style={[styles.swatch, { backgroundColor: ringColor }]} />
                  <Text style={styles.memberName}>{s.profile.short_name}</Text>
                  <Text style={styles.memberCode}>{s.profile.member_code}</Text>
                </View>
                <View style={styles.memberMetrics}>
                  <Text style={styles.metricItem}>
                    ACK <Text style={styles.metricBold}>{s.acknowledged_count}</Text>
                  </Text>
                  <Text style={styles.metricDot}>·</Text>
                  <Text style={styles.metricItem}>
                    DIS <Text style={styles.metricBold}>{s.dismissed_count}</Text>
                  </Text>
                  <Text style={styles.metricDot}>·</Text>
                  <Text style={styles.metricItem}>
                    PEN <Text style={styles.metricBold}>{s.pending_count}</Text>
                  </Text>
                </View>
              </View>
            );
          })}

          <View style={styles.miniStats}>
            <View style={styles.miniBox}>
              <Text style={styles.miniVal}>{stats.applied}</Text>
              <Text style={styles.miniLbl}>OK</Text>
            </View>
            <View style={[styles.miniBox, stats.rejected > 0 && styles.miniBoxRed]}>
              <Text style={[styles.miniVal, stats.rejected > 0 && { color: COLORS.red }]}>
                {stats.rejected}
              </Text>
              <Text style={[styles.miniLbl, stats.rejected > 0 && { color: COLORS.red }]}>
                REJ
              </Text>
            </View>
            <View style={styles.miniBox}>
              <Text style={styles.miniVal}>{stats.ignored}</Text>
              <Text style={styles.miniLbl}>DUP</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  redDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.red,
  },
  eyebrowText: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.ink,
    letterSpacing: 0.9,
    fontWeight: '700',
  },
  clockLabel: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.8,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  ringWrap: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringValue: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  ringCaption: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 1.4,
    marginTop: 2,
  },
  telemetry: {
    flex: 1,
    gap: 8,
  },
  memberStat: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  memberStatActive: {
    borderColor: COLORS.ink,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  swatch: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  memberName: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.8,
    flex: 1,
  },
  memberCode: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  memberMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metricItem: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  metricBold: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  metricDot: {
    fontSize: 9,
    color: COLORS.border,
  },
  miniStats: {
    flexDirection: 'row',
    gap: 6,
  },
  miniBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
    alignItems: 'center',
  },
  miniBoxRed: {
    backgroundColor: COLORS.redSoft,
    borderColor: COLORS.redBorder,
  },
  miniVal: {
    fontSize: 13,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
  },
  miniLbl: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.8,
  },
});
