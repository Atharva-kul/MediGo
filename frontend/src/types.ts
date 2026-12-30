export type ActionType = 'acknowledge' | 'dismiss' | 'undo';
export type OccurrenceStatus = 'pending' | 'acknowledged' | 'dismissed';
export type DecisionStatus = 'applied' | 'rejected' | 'ignored';
export type NavTab = 'home' | 'timeline' | 'simulate' | 'audit';

export interface Profile {
  profile_id: string;
  name: string;
  short_name: string;
  member_code: string;
  avatar_glyph: string;
  accent: string;
}

export interface Occurrence {
  occurrence_id: string;
  owner_profile_id: string;
  label: string;
  scheduled_time: string;
  date: string;
  slot: string;
  channel: string;
}

export interface ActionRequest {
  action_id: string;
  profile_id: string;
  occurrence_id: string;
  action_type: ActionType;
  target_action_id?: string | null;
  received_at?: string;
}

export interface ActionRecord {
  sequence: number;
  action_id: string;
  profile_id: string;
  occurrence_id: string;
  action_type: ActionType;
  target_action_id: string | null;
  received_at: string;
}

export interface ActiveResponse {
  action_id: string;
  profile_id: string;
  profile_name: string;
  action_type: 'acknowledge' | 'dismiss';
  status: 'acknowledged' | 'dismissed';
  sequence: number;
  received_at: string;
}

export interface ProcessedEntry {
  sequence: number;
  action_id: string;
  profile_id: string;
  profile_name: string;
  occurrence_id: string;
  occurrence_label: string;
  action_type: ActionType;
  target_action_id: string | null;
  received_at: string;
  decision: DecisionStatus;
  reason_code: string;
  explanation: string;
  resulting_status: OccurrenceStatus | null;
  resulting_action_id: string | null;
}

export interface OccurrenceState {
  occurrence_id: string;
  owner_profile_id: string;
  owner_name: string;
  label: string;
  scheduled_time: string;
  date: string;
  slot: string;
  channel: string;
  status: OccurrenceStatus;
  current_response: ActiveResponse | null;
  active_stack: ActiveResponse[];
  acted_by_other_profile: boolean;
  undone_action_ids: string[];
  history_count: number;
}

export interface ProfileSummary {
  profile: Profile;
  total_occurrences: number;
  pending_count: number;
  acknowledged_count: number;
  dismissed_count: number;
  actions_applied: number;
  actions_rejected: number;
  actions_ignored: number;
}

export interface StateStats {
  total_events: number;
  applied: number;
  rejected: number;
  ignored: number;
  pending_occurrences: number;
  acknowledged_occurrences: number;
  dismissed_occurrences: number;
}

export interface StateSnapshot {
  dataset_name: string;
  notice: string;
  profiles: Profile[];
  profile_summaries: ProfileSummary[];
  occurrences: OccurrenceState[];
  event_log: ProcessedEntry[];
  raw_sequence: ActionRecord[];
  seen_action_ids: string[];
  state_digest: string;
  stats: StateStats;
}

export interface ActionSubmissionResult {
  entry: ProcessedEntry;
  snapshot: StateSnapshot;
}

export interface ReplayResult {
  replayed_count: number;
  applied_count: number;
  rejected_count: number;
  ignored_count: number;
  deterministic_match: boolean;
  previous_digest: string;
  replayed_digest: string;
  snapshot: StateSnapshot;
}

export interface ScenarioStep {
  action_id: string;
  profile_id: string;
  occurrence_id: string;
  action_type: ActionType;
  target_action_id: string | null;
  caption: string;
}

export interface PersistedStoreData {
  dataset_name: string;
  notice: string;
  profiles: Profile[];
  occurrences: Occurrence[];
  raw_sequence: ActionRecord[];
}
