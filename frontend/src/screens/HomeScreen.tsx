import React, { useCallback, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuditBanner } from '../components/AuditBanner';
import { DotMatrixHeader } from '../components/DotMatrixHeader';
import { GlyphRing } from '../components/GlyphRing';
import { OccurrenceCard } from '../components/OccurrenceCard';
import { useAuth } from '../context/AuthContext';
import { replaySequenceLocal } from '../lib/engine';
import { COLORS, FONTS, RADIUS } from '../theme';
import {
  ActionRecord,
  ActionType,
  Occurrence,
  OccurrenceState,
  ProcessedEntry,
  Profile,
} from '../types';

function makeActionId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).slice(-4)}${Math.random()
    .toString(36)
    .slice(2, 5)}`;
}

export function HomeScreen({ dotFontLoaded }: { dotFontLoaded: boolean }) {
  const { user, authMethod, signOut } = useAuth();
  const [rawSequence, setRawSequence] = useState<ActionRecord[]>([]);
  const [lastEntry, setLastEntry] = useState<ProcessedEntry | null>(null);

  // Authenticated user's isolated profile strictly bound to their JWT UUID
  const activeProfile: Profile = useMemo(
    () => ({
      profile_id: user?.id ?? 'unauth',
      name: user?.username ?? 'User',
      short_name: (user?.username ?? 'USER').slice(0, 8).toUpperCase(),
      member_code: (user?.id ?? '0000').slice(0, 6).toUpperCase(),
      avatar_glyph: (user?.username ?? 'U').slice(0, 1).toUpperCase(),
      accent: COLORS.ink,
    }),
    [user],
  );

  // Strictly scope reminders to the signed-in user UUID (plus one read-only locked example)
  const scopedData = useMemo(() => {
    const uid = activeProfile.profile_id;
    const otherProfile: Profile = {
      profile_id: 'other_restricted_user',
      name: 'Other Member',
      short_name: 'LOCKED',
      member_code: 'RESTRICTED',
      avatar_glyph: '×',
      accent: COLORS.inkMuted,
    };
    const occurrences: Occurrence[] = [
      {
        occurrence_id: `occ_morning_${uid.slice(0, 8)}_20261230`,
        owner_profile_id: uid,
        label: 'Morning',
        scheduled_time: '08:00',
        date: '2026-12-30',
        slot: 'AM-01',
        channel: 'USER-LOCKED',
      },
      {
        occurrence_id: `occ_afternoon_${uid.slice(0, 8)}_20261230`,
        owner_profile_id: uid,
        label: 'Afternoon',
        scheduled_time: '13:00',
        date: '2026-12-30',
        slot: 'PM-01',
        channel: 'USER-LOCKED',
      },
      {
        occurrence_id: `occ_evening_${uid.slice(0, 8)}_20261230`,
        owner_profile_id: uid,
        label: 'Evening',
        scheduled_time: '20:00',
        date: '2026-12-30',
        slot: 'PM-02',
        channel: 'USER-LOCKED',
      },
    ];
    return { profiles: [activeProfile, otherProfile], occurrences };
  }, [activeProfile]);

  const snapshot = useMemo(
    () =>
      replaySequenceLocal({
        dataset_name: 'MediGo Protected Workspace',
        notice: 'Authenticated user-scoped notification tracker only.',
        profiles: scopedData.profiles,
        occurrences: scopedData.occurrences,
        raw_sequence: rawSequence,
      }),
    [scopedData, rawSequence],
  );

  const dispatchAction = useCallback(
    (
      occurrence: OccurrenceState,
      actionType: ActionType,
      targetActionId: string | null = null,
    ) => {
      // Strict client-side user isolation guard (mirrored by server JWT ownership checks)
      if (occurrence.owner_profile_id !== activeProfile.profile_id) {
        setLastEntry({
          sequence: rawSequence.length + 1,
          action_id: 'blocked',
          profile_id: activeProfile.profile_id,
          profile_name: activeProfile.name,
          occurrence_id: occurrence.occurrence_id,
          occurrence_label: occurrence.label,
          action_type: actionType,
          target_action_id: targetActionId,
          received_at: new Date().toISOString(),
          decision: 'rejected',
          reason_code: 'ACCESS_RESTRICTED',
          explanation: `Access denied: only the owner UUID can modify ${occurrence.occurrence_id}.`,
          resulting_status: occurrence.status,
          resulting_action_id: occurrence.current_response?.action_id ?? null,
        });
        return;
      }

      const prefix =
        actionType === 'acknowledge'
          ? 'ack'
          : actionType === 'dismiss'
            ? 'dis'
            : 'undo';
      const nextSeq = [
        ...rawSequence,
        {
          sequence: rawSequence.length + 1,
          action_id: makeActionId(prefix),
          profile_id: activeProfile.profile_id,
          occurrence_id: occurrence.occurrence_id,
          action_type: actionType,
          target_action_id: targetActionId,
          received_at: new Date().toISOString(),
        },
      ];
      const nextSnap = replaySequenceLocal({
        dataset_name: 'MediGo Protected Workspace',
        notice: 'Authenticated user-scoped notification tracker only.',
        profiles: scopedData.profiles,
        occurrences: scopedData.occurrences,
        raw_sequence: nextSeq,
      });
      setRawSequence(nextSeq);
      setLastEntry(nextSnap.event_log[nextSnap.event_log.length - 1] ?? null);
    },
    [activeProfile, rawSequence, scopedData],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.shell}>
        <DotMatrixHeader
          digest={snapshot.state_digest}
          eventCount={snapshot.stats.total_events}
          dotFontLoaded={dotFontLoaded}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Authenticated Identity & Restriction Strip */}
          <View style={styles.sessionCard}>
            <View style={styles.sessionLeft}>
              <View style={styles.verifiedDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionUser}>@{activeProfile.name}</Text>
                <Text style={styles.sessionMeta} numberOfLines={1} ellipsizeMode="middle">
                  UUID: {activeProfile.profile_id} · VIA {(authMethod ?? 'JWT').toUpperCase()}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={signOut} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>LOCK</Text>
            </TouchableOpacity>
          </View>

          <AuditBanner entry={lastEntry} onDismiss={() => setLastEntry(null)} />

          <GlyphRing
            summaries={snapshot.profile_summaries.slice(0, 1)}
            stats={snapshot.stats}
            activeProfileId={activeProfile.profile_id}
            dotFontLoaded={dotFontLoaded}
          />

          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <View>
                <Text style={styles.sectionTitle}>YOUR REMINDERS</Text>
                <Text style={styles.sectionSub}>
                  RESTRICTED TO UUID {activeProfile.profile_id.slice(0, 8)}…
                </Text>
              </View>
              <View style={styles.isolatePill}>
                <Text style={styles.isolateText}>USER-LOCKED</Text>
              </View>
            </View>

            <View style={styles.cardList}>
              {snapshot.occurrences.map((occ) => (
                <OccurrenceCard
                  key={occ.occurrence_id}
                  occurrence={occ}
                  activeProfile={activeProfile}
                  onAcknowledge={() => dispatchAction(occ, 'acknowledge')}
                  onDismiss={() => dispatchAction(occ, 'dismiss')}
                  onUndoCurrent={() => {
                    if (occ.current_response) {
                      dispatchAction(occ, 'undo', occ.current_response.action_id);
                    }
                  }}
                />
              ))}
            </View>
          </View>

          <View style={styles.noticeCard}>
            <Text style={styles.noticeDot}>●</Text>
            <Text style={styles.noticeText}>
              NOTIFICATION RESPONSES ONLY · NO MEDICINE INFERENCE · NO MEDICAL ADVICE
            </Text>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  shell: {
    flex: 1,
    backgroundColor: COLORS.bg,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 14,
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  sessionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  verifiedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  sessionUser: {
    fontSize: 12.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 0.8,
  },
  sessionMeta: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: '#A1A1AA',
    marginTop: 1,
  },
  logoutBtn: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logoutText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.9,
  },
  section: { gap: 10 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 1.2,
  },
  sectionSub: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.7,
    marginTop: 1,
  },
  isolatePill: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  isolateText: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.red,
    letterSpacing: 0.8,
  },
  cardList: { gap: 10 },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderMuted,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  noticeDot: { fontSize: 8, color: COLORS.red },
  noticeText: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 0.7,
    textAlign: 'center',
  },
});
