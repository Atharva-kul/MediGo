import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { COLORS, FONTS, RADIUS } from '../theme';
import { Profile } from '../types';

interface Props {
  profiles: Profile[];
  activeProfileId: string;
  onSelect: (profileId: string) => void;
}

export function ProfileDock({ profiles, activeProfileId, onSelect }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>ACTING AS (SHARED PHONE)</Text>
      <View style={styles.track}>
        {profiles.map((p) => {
          const active = p.profile_id === activeProfileId;
          return (
            <TouchableOpacity
              key={p.profile_id}
              onPress={() => onSelect(p.profile_id)}
              activeOpacity={0.85}
              style={[styles.pill, active && styles.pillActive]}
            >
              <View style={[styles.avatar, active && styles.avatarActive]}>
                <Text style={[styles.avatarText, active && styles.avatarTextActive]}>
                  {p.avatar_glyph}
                </Text>
              </View>
              <View style={styles.textCol}>
                <Text style={[styles.name, active && styles.nameActive]}>
                  {p.short_name}
                </Text>
                <Text style={[styles.code, active && styles.codeActive]}>
                  {p.member_code} · {active ? 'ACTIVE' : 'SWITCH'}
                </Text>
              </View>
              {active && <View style={styles.activeDot} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  label: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 1.2,
    marginLeft: 4,
  },
  track: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 6,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    gap: 8,
    backgroundColor: 'transparent',
  },
  pillActive: {
    backgroundColor: COLORS.ink,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarActive: {
    backgroundColor: '#27272A',
    borderColor: '#3F3F46',
  },
  avatarText: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
  },
  avatarTextActive: {
    color: COLORS.inkInverse,
  },
  textCol: {
    flex: 1,
  },
  name: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.9,
  },
  nameActive: {
    color: COLORS.inkInverse,
  },
  code: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.6,
  },
  codeActive: {
    color: '#A1A1AA',
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.red,
  },
});
