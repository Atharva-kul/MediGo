import {
  ActionRecord,
  ActiveResponse,
  DecisionStatus,
  Occurrence,
  OccurrenceState,
  OccurrenceStatus,
  ProcessedEntry,
  Profile,
  ProfileSummary,
  ScenarioStep,
  StateSnapshot,
} from '../types';

const STATUS_MAP: Record<'acknowledge' | 'dismiss', OccurrenceStatus> = {
  acknowledge: 'acknowledged',
  dismiss: 'dismissed',
};

function simpleDigest(occurrences: OccurrenceState[], eventLog: ProcessedEntry[]): string {
  const payload = JSON.stringify({
    occurrences: occurrences.map((o) => ({
      id: o.occurrence_id,
      status: o.status,
      cur: o.current_response?.action_id ?? null,
      stack: o.active_stack.map((a) => a.action_id),
      undone: o.undone_action_ids,
    })),
    log: eventLog.map((e) => [e.sequence, e.action_id, e.decision, e.reason_code]),
  });
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function replaySequenceLocal(params: {
  dataset_name: string;
  notice: string;
  profiles: Profile[];
  occurrences: Occurrence[];
  raw_sequence: ActionRecord[];
}): StateSnapshot {
  const { dataset_name, notice, profiles, occurrences, raw_sequence } = params;
  const profileMap = new Map(profiles.map((p) => [p.profile_id, p]));
  const occurrenceMap = new Map(occurrences.map((o) => [o.occurrence_id, o]));

  const stacks = new Map<string, ActiveResponse[]>();
  const undoneByOcc = new Map<string, string[]>();
  const historyCounts = new Map<string, number>();

  for (const occ of occurrences) {
    stacks.set(occ.occurrence_id, []);
    undoneByOcc.set(occ.occurrence_id, []);
    historyCounts.set(occ.occurrence_id, 0);
  }

  const seenRegistry = new Map<string, ProcessedEntry>();
  const undoneOrigin = new Map<string, string>();
  const activeOrigin = new Map<string, string>();
  const eventLog: ProcessedEntry[] = [];
  const profileCounts = new Map<
    string,
    { applied: number; rejected: number; ignored: number }
  >(profiles.map((p) => [p.profile_id, { applied: 0, rejected: 0, ignored: 0 }]));

  for (const rec of raw_sequence) {
    const profile = profileMap.get(rec.profile_id);
    const occ = occurrenceMap.get(rec.occurrence_id);
    const profileName = profile?.name ?? rec.profile_id;
    const occLabel = occ?.label ?? rec.occurrence_id;

    const recordEntry = (
      decision: DecisionStatus,
      reason_code: string,
      explanation: string,
      resulting_status: OccurrenceStatus | null = null,
      resulting_action_id: string | null = null,
      trackAsSeen = true,
    ) => {
      const entry: ProcessedEntry = {
        sequence: rec.sequence,
        action_id: rec.action_id,
        profile_id: rec.profile_id,
        profile_name: profileName,
        occurrence_id: rec.occurrence_id,
        occurrence_label: occLabel,
        action_type: rec.action_type,
        target_action_id: rec.target_action_id ?? null,
        received_at: rec.received_at,
        decision,
        reason_code,
        explanation,
        resulting_status,
        resulting_action_id,
      };
      eventLog.push(entry);
      if (trackAsSeen && !seenRegistry.has(rec.action_id)) {
        seenRegistry.set(rec.action_id, entry);
      }
      const counts = profileCounts.get(rec.profile_id);
      if (counts) counts[decision] += 1;
    };

    if (seenRegistry.has(rec.action_id)) {
      const first = seenRegistry.get(rec.action_id)!;
      const undoneNote = undoneOrigin.has(rec.action_id)
        ? ' (its original effect has since been undone)'
        : '';
      const st = occ ? stacks.get(occ.occurrence_id) ?? [] : [];
      recordEntry(
        'ignored',
        'DUPLICATE_ACTION_ID',
        `Action ID '${rec.action_id}' was already processed at seq #${first.sequence} as ${first.decision.toUpperCase()}${undoneNote}. Duplicate IDs are ignored to keep replay deterministic.`,
        occ ? (st[st.length - 1]?.status ?? 'pending') : null,
        occ ? (st[st.length - 1]?.action_id ?? null) : null,
        false,
      );
      continue;
    }

    if (!profile) {
      recordEntry(
        'rejected',
        'UNKNOWN_PROFILE',
        `Profile '${rec.profile_id}' does not exist in this household setup.`,
      );
      continue;
    }

    if (!occ) {
      recordEntry(
        'rejected',
        'UNKNOWN_OCCURRENCE',
        `Reminder occurrence '${rec.occurrence_id}' does not exist.`,
      );
      continue;
    }

    const stack = stacks.get(occ.occurrence_id)!;

    if (rec.action_type === 'acknowledge' || rec.action_type === 'dismiss') {
      const newStatus = STATUS_MAP[rec.action_type];
      const prev = stack[stack.length - 1] ?? null;
      stack.push({
        action_id: rec.action_id,
        profile_id: profile.profile_id,
        profile_name: profile.name,
        action_type: rec.action_type,
        status: newStatus as 'acknowledged' | 'dismissed',
        sequence: rec.sequence,
        received_at: rec.received_at,
      });
      activeOrigin.set(rec.action_id, occ.occurrence_id);
      historyCounts.set(occ.occurrence_id, (historyCounts.get(occ.occurrence_id) ?? 0) + 1);

      const owner = profileMap.get(occ.owner_profile_id);
      const ownerNote =
        owner && owner.profile_id !== profile.profile_id
          ? ` Note: this occurrence belongs to ${owner.name}, so only ${profile.name} can undo '${rec.action_id}'.`
          : '';
      const msg = prev
        ? `${profile.name} updated '${occ.label}' (${occ.occurrence_id}) from ${prev.status.toUpperCase()} (${prev.action_id}) to ${newStatus.toUpperCase()} (${rec.action_id}). Prior response remains preserved.${ownerNote}`
        : `${profile.name} marked '${occ.label}' (${occ.occurrence_id}) as ${newStatus.toUpperCase()} (was PENDING).${ownerNote}`;

      recordEntry('applied', `APPLIED_${rec.action_type.toUpperCase()}`, msg, newStatus, rec.action_id);
      continue;
    }

    // Undo rules
    const current = stack[stack.length - 1] ?? null;
    const currentStatus: OccurrenceStatus = current?.status ?? 'pending';
    const currentId = current?.action_id ?? null;

    if (!rec.target_action_id || !rec.target_action_id.trim()) {
      recordEntry(
        'rejected',
        'MISSING_TARGET_ACTION',
        `Undo rejected on '${occ.label}' (${occ.occurrence_id}): target_action_id is required to identify the current response.`,
        currentStatus,
        currentId,
      );
      continue;
    }

    const targetId = rec.target_action_id.trim();

    if (!current) {
      if (undoneOrigin.has(targetId)) {
        recordEntry(
          'rejected',
          'TARGET_ALREADY_UNDONE',
          `Undo rejected: action '${targetId}' was already undone earlier. '${occ.label}' is currently PENDING.`,
          'pending',
          null,
        );
      } else {
        recordEntry(
          'rejected',
          'NO_ACTIVE_RESPONSE',
          `Undo rejected: '${occ.label}' (${occ.occurrence_id}) is PENDING and has no active response to reverse.`,
          'pending',
          null,
        );
      }
      continue;
    }

    if (targetId !== current.action_id) {
      let reason = 'TARGET_NOT_CURRENT';
      let msg = `Undo rejected: '${targetId}' does not match current response '${current.action_id}' on '${occ.label}'.`;
      if (undoneOrigin.has(targetId)) {
        reason = 'TARGET_ALREADY_UNDONE';
        msg = `Undo rejected: '${targetId}' was already undone earlier. Current response is '${current.action_id}' (${current.status.toUpperCase()} by ${current.profile_name}).`;
      } else if (stack.slice(0, -1).some((a) => a.action_id === targetId)) {
        reason = 'NOT_CURRENT_RESPONSE';
        msg = `Undo rejected: '${targetId}' is an earlier response on '${occ.label}', not the current response '${current.action_id}'. Undo the current response first.`;
      } else if (activeOrigin.has(targetId) && activeOrigin.get(targetId) !== occ.occurrence_id) {
        reason = 'TARGET_WRONG_OCCURRENCE';
        msg = `Undo rejected: '${targetId}' belongs to occurrence '${activeOrigin.get(targetId)}', not '${occ.occurrence_id}'.`;
      }
      recordEntry('rejected', reason, msg, currentStatus, currentId);
      continue;
    }

    if (current.profile_id !== profile.profile_id) {
      recordEntry(
        'rejected',
        'PROFILE_MISMATCH',
        `Undo rejected: current response '${current.action_id}' on '${occ.label}' belongs to ${current.profile_name}, not ${profile.name}.`,
        currentStatus,
        currentId,
      );
      continue;
    }

    const popped = stack.pop()!;
    undoneByOcc.get(occ.occurrence_id)!.push(popped.action_id);
    undoneOrigin.set(popped.action_id, occ.occurrence_id);
    activeOrigin.delete(popped.action_id);
    historyCounts.set(occ.occurrence_id, (historyCounts.get(occ.occurrence_id) ?? 0) + 1);

    const restored = stack[stack.length - 1] ?? null;
    const restoredStatus: OccurrenceStatus = restored?.status ?? 'pending';
    const restoredId = restored?.action_id ?? null;
    const msg = restored
      ? `${profile.name} undid '${popped.action_id}' (${popped.status.toUpperCase()}) on '${occ.label}'. Restored previous active response '${restored.action_id}' (${restored.status.toUpperCase()}). All other occurrences untouched.`
      : `${profile.name} undid '${popped.action_id}' (${popped.status.toUpperCase()}) on '${occ.label}'. No prior response remains — returned to PENDING. All other occurrences untouched.`;
    recordEntry('applied', 'UNDO_APPLIED', msg, restoredStatus, restoredId);
  }

  const occStates: OccurrenceState[] = occurrences.map((occ) => {
    const st = stacks.get(occ.occurrence_id) ?? [];
    const current = st[st.length - 1] ?? null;
    const owner = profileMap.get(occ.owner_profile_id);
    return {
      ...occ,
      owner_name: owner?.name ?? occ.owner_profile_id,
      status: current?.status ?? 'pending',
      current_response: current,
      active_stack: [...st],
      acted_by_other_profile: current !== null && current.profile_id !== occ.owner_profile_id,
      undone_action_ids: [...(undoneByOcc.get(occ.occurrence_id) ?? [])],
      history_count: historyCounts.get(occ.occurrence_id) ?? 0,
    };
  });

  const profileSummaries: ProfileSummary[] = profiles.map((p) => {
    const owned = occStates.filter((o) => o.owner_profile_id === p.profile_id);
    const counts = profileCounts.get(p.profile_id) ?? { applied: 0, rejected: 0, ignored: 0 };
    return {
      profile: p,
      total_occurrences: owned.length,
      pending_count: owned.filter((o) => o.status === 'pending').length,
      acknowledged_count: owned.filter((o) => o.status === 'acknowledged').length,
      dismissed_count: owned.filter((o) => o.status === 'dismissed').length,
      actions_applied: counts.applied,
      actions_rejected: counts.rejected,
      actions_ignored: counts.ignored,
    };
  });

  return {
    dataset_name,
    notice,
    profiles,
    profile_summaries: profileSummaries,
    occurrences: occStates,
    event_log: eventLog,
    raw_sequence,
    seen_action_ids: Array.from(seenRegistry.keys()),
    state_digest: simpleDigest(occStates, eventLog),
    stats: {
      total_events: eventLog.length,
      applied: eventLog.filter((e) => e.decision === 'applied').length,
      rejected: eventLog.filter((e) => e.decision === 'rejected').length,
      ignored: eventLog.filter((e) => e.decision === 'ignored').length,
      pending_occurrences: occStates.filter((o) => o.status === 'pending').length,
      acknowledged_occurrences: occStates.filter((o) => o.status === 'acknowledged').length,
      dismissed_occurrences: occStates.filter((o) => o.status === 'dismissed').length,
    },
  };
}

export function buildLocalDemoSteps(snapshot: StateSnapshot): ScenarioStep[] {
  const p1 = snapshot.profiles[0]?.profile_id ?? 'prof_maya';
  const p2 = snapshot.profiles[1]?.profile_id ?? 'prof_arjun';
  const p1Morning =
    snapshot.occurrences.find(
      (o) => o.owner_profile_id === p1 && o.label.toLowerCase() === 'morning',
    )?.occurrence_id ?? snapshot.occurrences[0]?.occurrence_id ?? 'occ_morning_maya_20261230';
  const p2Morning =
    snapshot.occurrences.find(
      (o) => o.owner_profile_id === p2 && o.label.toLowerCase() === 'morning',
    )?.occurrence_id ?? snapshot.occurrences[1]?.occurrence_id ?? 'occ_morning_arjun_20261230';
  const n1 = snapshot.profiles[0]?.short_name ?? 'MAYA';
  const n2 = snapshot.profiles[1]?.short_name ?? 'ARJUN';

  return [
    {
      action_id: 'act_demo_001',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'dismiss',
      target_action_id: null,
      caption: `${n1} dismisses their Morning reminder`,
    },
    {
      action_id: 'act_demo_002',
      profile_id: p2,
      occurrence_id: p2Morning,
      action_type: 'acknowledge',
      target_action_id: null,
      caption: `${n2} acknowledges their Morning reminder`,
    },
    {
      action_id: 'act_demo_003',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'acknowledge',
      target_action_id: null,
      caption: `${n1} acknowledges their Morning reminder (stack depth 2)`,
    },
    {
      action_id: 'act_demo_004',
      profile_id: p2,
      occurrence_id: p1Morning,
      action_type: 'undo',
      target_action_id: 'act_demo_003',
      caption: `${n2} tries to undo ${n1}'s response (expect REJECTED)`,
    },
    {
      action_id: 'act_demo_005',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'undo',
      target_action_id: 'act_demo_001',
      caption: `${n1} tries to undo earlier dismissal (expect REJECTED)`,
    },
    {
      action_id: 'act_demo_006',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'undo',
      target_action_id: 'act_demo_003',
      caption: `${n1} undoes current ack (restores dismissed act_demo_001)`,
    },
    {
      action_id: 'act_demo_003',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'acknowledge',
      target_action_id: null,
      caption: `Replay undone action ID act_demo_003 (expect IGNORED)`,
    },
    {
      action_id: 'act_demo_007',
      profile_id: p1,
      occurrence_id: p1Morning,
      action_type: 'undo',
      target_action_id: 'act_demo_001',
      caption: `${n1} undoes act_demo_001 (returns to pending; ${n2} intact)`,
    },
  ];
}
