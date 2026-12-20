import type {
  ArtifactType,
  ChangeKind,
  EvidenceStatus,
  JiraStatusCategory,
  ReadinessState,
} from '@sunsetproof/contracts';

export function isValidHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isValidJiraTicketKey(value: string): boolean {
  return /^[A-Z][A-Z0-9_]*-\d+$/.test(value.trim());
}

export function toEndOfDayUtc(dateString: string): string {
  return `${dateString.trim()}T23:59:59.999Z`;
}

export function extractConfluencePageId(specUrl: string): string {
  const match = specUrl.match(/\/pages\/(\d+)/);
  if (match && match[1]) {
    return match[1];
  }
  const numericHash = Array.from(specUrl).reduce(
    (acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9000000,
    1000000
  );
  return String(numericHash);
}

export function computeDaysRemaining(sunsetDateUtc: string, nowIso: string): {
  daysRemaining: number;
  sunsetBreached: boolean;
} {
  const sunsetMs = Date.parse(sunsetDateUtc);
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(sunsetMs) || Number.isNaN(nowMs)) {
    return { daysRemaining: 0, sunsetBreached: false };
  }
  const diffMs = sunsetMs - nowMs;
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return {
    daysRemaining,
    sunsetBreached: diffMs < 0,
  };
}

export function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function formatUtcDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function readinessLabel(state: ReadinessState): string {
  switch (state) {
    case 'BLOCKED':
      return 'Blocked';
    case 'REGISTRY_COMPLETE':
      return 'Registry complete';
    case 'RETIREMENT_REVIEW_READY':
      return 'Retirement review ready';
  }
}

export function jiraCategoryLabel(category: JiraStatusCategory): string {
  switch (category) {
    case 'done':
      return 'Done';
    case 'in_progress':
      return 'In progress';
    case 'todo':
      return 'To do';
    case 'none':
      return 'No ticket';
  }
}

export function evidenceStatusLabel(status: EvidenceStatus): string {
  switch (status) {
    case 'current':
      return 'Current';
    case 'stale':
      return 'Stale';
    case 'missing':
      return 'Missing';
    case 'failed':
      return 'Failed';
    case 'unknown':
      return 'Unknown';
  }
}

export function changeKindLabel(kind: ChangeKind): string {
  switch (kind) {
    case 'none':
      return 'No normalized drift';
    case 'contract':
      return 'Contract changed — evidence stale';
    case 'document_only':
      return 'Non-contract change — review required';
    case 'unavailable':
      return 'Specification unavailable';
  }
}

export function artifactTypeLabel(type: ArtifactType): string {
  switch (type) {
    case 'ci_run':
      return 'CI run';
    case 'test_report':
      return 'Test report';
    case 'deployment_record':
      return 'Deployment record';
    case 'pull_request':
      return 'Pull request';
    case 'other':
      return 'Other artifact';
  }
}
