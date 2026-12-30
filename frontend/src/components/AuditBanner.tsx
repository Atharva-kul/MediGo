import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { COLORS, FONTS, RADIUS } from '../theme';
import { ProcessedEntry } from '../types';

interface Props {
  entry: ProcessedEntry | null;
  customNotice?: { title: string; message: string; tone: 'ok' | 'error' } | null;
  onDismiss: () => void;
}

export function AuditBanner({ entry, customNotice, onDismiss }: Props) {
  if (!entry && !customNotice) return null;

  if (customNotice) {
    const isErr = customNotice.tone === 'error';
    return (
      <View
        style={[
          styles.banner,
          {
            backgroundColor: isErr ? COLORS.redSoft : COLORS.surface,
            borderColor: isErr ? COLORS.redBorder : COLORS.ink,
          },
        ]}
      >
        <View style={styles.header}>
          <View
            style={[
              styles.badge,
              { backgroundColor: isErr ? COLORS.red : COLORS.ink },
            ]}
          >
            <Text style={styles.badgeText}>{customNotice.title}</Text>
          </View>
          <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.message, isErr && { color: '#7F1D1D' }]}>
          {customNotice.message}
        </Text>
      </View>
    );
  }

  if (!entry) return null;

  const palette =
    entry.decision === 'rejected'
      ? { bg: COLORS.redSoft, border: COLORS.redBorder, chip: COLORS.red, text: '#7F1D1D' }
      : entry.decision === 'ignored'
        ? {
            bg: COLORS.ignoredSoft,
            border: COLORS.ignoredBorder,
            chip: COLORS.ignored,
            text: COLORS.inkSecondary,
          }
        : { bg: COLORS.ackSoft, border: COLORS.ackBorder, chip: COLORS.ink, text: COLORS.ink };

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.chipRow}>
          <View style={[styles.badge, { backgroundColor: palette.chip }]}>
            <Text style={styles.badgeText}>{entry.decision.toUpperCase()}</Text>
          </View>
          <Text style={styles.reasonCode}>
            {entry.reason_code} · SEQ #{entry.sequence}
          </Text>
        </View>
        <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={styles.close}>✕</Text>
        </TouchableOpacity>
      </View>
      <Text style={[styles.message, { color: palette.text }]}>{entry.explanation}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 0.8,
  },
  reasonCode: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: COLORS.ink,
    fontWeight: '600',
    flexShrink: 1,
  },
  close: {
    fontSize: 12,
    color: COLORS.inkMuted,
    fontWeight: '700',
  },
  message: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.ink,
  },
});
