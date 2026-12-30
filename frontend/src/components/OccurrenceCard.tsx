import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { COLORS, FONTS, RADIUS } from '../theme';
import { OccurrenceState, Profile } from '../types';

interface Props {
  occurrence: OccurrenceState;
  activeProfile: Profile;
  onAcknowledge: () => void;
  onDismiss: () => void;
  onUndoCurrent: () => void;
  compact?: boolean;
}

const STATUS_STYLE = {
  pending: {
    label: 'PENDING',
    color: COLORS.pending,
    bg: COLORS.pendingSoft,
    border: COLORS.border,
  },
  acknowledged: {
    label: 'ACKNOWLEDGED',
    color: COLORS.ack,
    bg: COLORS.ackSoft,
    border: COLORS.ackBorder,
  },
  dismissed: {
    label: 'DISMISSED',
    color: COLORS.dismiss,
    bg: COLORS.dismissSoft,
    border: COLORS.dismissBorder,
  },
} as const;

export function OccurrenceCard({
  occurrence,
  activeProfile,
  onAcknowledge,
  onDismiss,
  onUndoCurrent,
  compact = false,
}: Props) {
  const st = STATUS_STYLE[occurrence.status];
  const current = occurrence.current_response;
  const isOwnerActive = occurrence.owner_profile_id === activeProfile.profile_id;
  const canActiveProfileUndo =
    current !== null && current.profile_id === activeProfile.profile_id;

  return (
    <View
      style={[
        styles.card,
        !isOwnerActive && styles.cardOtherOwner,
        occurrence.acted_by_other_profile && styles.cardCrossWarning,
      ]}
    >
      {/* Top metadata row */}
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>{occurrence.label.toUpperCase()}</Text>
            <Text style={styles.time}>· {occurrence.scheduled_time}</Text>
          </View>
          <Text style={styles.ownerText}>
            OWNER: <Text style={styles.ownerStrong}>{occurrence.owner_name.toUpperCase()}</Text>
          </Text>
        </View>

        <View
          style={[
            styles.statusBadge,
            { backgroundColor: st.bg, borderColor: st.border },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: st.color }]} />
          <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
        </View>
      </View>

      {/* Unique Occurrence ID chip */}
      <View style={styles.idRow}>
        <Text style={styles.idTag}>ID</Text>
        <Text style={styles.idValue} numberOfLines={1} ellipsizeMode="middle">
          {occurrence.occurrence_id}
        </Text>
        <Text style={styles.slotTag}>{occurrence.slot}</Text>
      </View>

      {/* Cross-profile warning if acted on by the other household member */}
      {occurrence.acted_by_other_profile && current && (
        <View style={styles.warnStrip}>
          <Text style={styles.warnText}>
            LAST ACTED BY {current.profile_name.toUpperCase()} — ONLY THEY CAN UNDO{' '}
            {current.action_id}
          </Text>
        </View>
      )}

      {/* Active response stack rail */}
      {!compact && (
        <View style={styles.stackBox}>
          <View style={styles.stackHeader}>
            <Text style={styles.stackTitle}>
              ACTIVE STACK [{occurrence.active_stack.length}]
            </Text>
            {occurrence.undone_action_ids.length > 0 && (
              <Text style={styles.undoneMeta}>
                UNDONE: {occurrence.undone_action_ids.join(', ')}
              </Text>
            )}
          </View>

          {occurrence.active_stack.length === 0 ? (
            <Text style={styles.stackEmpty}>
              ○ No active response · awaiting notification interaction
            </Text>
          ) : (
            <View style={styles.stackNodes}>
              {occurrence.active_stack.map((node, idx) => {
                const isTop = idx === occurrence.active_stack.length - 1;
                return (
                  <View
                    key={node.action_id}
                    style={[styles.stackNode, isTop && styles.stackNodeTop]}
                  >
                    <View
                      style={[
                        styles.nodeDot,
                        {
                          backgroundColor:
                            node.status === 'acknowledged' ? COLORS.ack : COLORS.dismiss,
                        },
                      ]}
                    />
                    <Text style={[styles.nodeText, isTop && styles.nodeTextTop]}>
                      {node.action_id} · {node.status.slice(0, 3).toUpperCase()} ·{' '}
                      {node.profile_name.split(' ')[0].toUpperCase()}
                    </Text>
                    {isTop && <Text style={styles.topTag}>CURRENT</Text>}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Action buttons */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={onAcknowledge}
          activeOpacity={0.8}
          style={[styles.btn, styles.btnPrimary]}
        >
          <Text style={styles.btnPrimaryText}>ACK</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onDismiss}
          activeOpacity={0.8}
          style={[styles.btn, styles.btnSecondary]}
        >
          <Text style={styles.btnSecondaryText}>DISMISS</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onUndoCurrent}
          activeOpacity={0.8}
          disabled={!current}
          style={[
            styles.btn,
            styles.btnUndo,
            !current && styles.btnDisabled,
            current && !canActiveProfileUndo && styles.btnUndoWarn,
          ]}
        >
          <Text
            style={[
              styles.btnUndoText,
              !current && styles.btnDisabledText,
              current && !canActiveProfileUndo && { color: COLORS.red },
            ]}
            numberOfLines={1}
          >
            {current ? `UNDO ${current.action_id.slice(-5)}` : 'NO UNDO'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  cardOtherOwner: {
    backgroundColor: '#FAFAFB',
  },
  cardCrossWarning: {
    borderColor: COLORS.redBorder,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: 1,
  },
  time: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  ownerText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.7,
  },
  ownerStrong: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: COLORS.borderMuted,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  idTag: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  idValue: {
    flex: 1,
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.inkSecondary,
  },
  slotTag: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  warnStrip: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  warnText: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.red,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  stackBox: {
    backgroundColor: '#FBFBFC',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    padding: 9,
    gap: 6,
  },
  stackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stackTitle: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 0.8,
  },
  undoneMeta: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: COLORS.red,
    flexShrink: 1,
  },
  stackEmpty: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  stackNodes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stackNode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stackNodeTop: {
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  nodeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  nodeText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkSecondary,
  },
  nodeTextTop: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  topTag: {
    fontSize: 7.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkInverse,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    overflow: 'hidden',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 7,
  },
  btn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  btnPrimary: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  btnPrimaryText: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 0.9,
  },
  btnSecondary: {
    backgroundColor: COLORS.bg,
    borderColor: COLORS.ink,
  },
  btnSecondaryText: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.9,
  },
  btnUndo: {
    flex: 1.25,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  btnUndoWarn: {
    backgroundColor: COLORS.redSoft,
    borderColor: COLORS.redBorder,
  },
  btnUndoText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.5,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnDisabledText: {
    color: COLORS.inkMuted,
  },
});
