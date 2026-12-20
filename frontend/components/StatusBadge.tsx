import type {
  ChangeKind,
  EvidenceStatus,
  JiraStatusCategory,
  ReadinessState,
} from '@sunsetproof/contracts';
import {
  changeKindLabel,
  evidenceStatusLabel,
  jiraCategoryLabel,
  readinessLabel,
} from '../utils/format';
import {
  BlockedIcon,
  CheckCircleIcon,
  ClockIcon,
  QuestionIcon,
  WarningIcon,
} from './Icons';

export function ReadinessBadge({ state }: { state: ReadinessState }) {
  if (state === 'BLOCKED') {
    return (
      <span className="status-badge status-badge--danger">
        <BlockedIcon />
        <span>{readinessLabel(state)}</span>
      </span>
    );
  }
  if (state === 'REGISTRY_COMPLETE') {
    return (
      <span className="status-badge status-badge--success">
        <CheckCircleIcon />
        <span>{readinessLabel(state)}</span>
      </span>
    );
  }
  return (
    <span className="status-badge status-badge--info">
      <CheckCircleIcon />
      <span>{readinessLabel(state)}</span>
    </span>
  );
}

export function JiraStatusBadge({
  category,
  label,
}: {
  category: JiraStatusCategory;
  label?: string;
}) {
  const text = label || jiraCategoryLabel(category);
  if (category === 'done') {
    return (
      <span className="status-badge status-badge--success">
        <CheckCircleIcon />
        <span>{text}</span>
      </span>
    );
  }
  if (category === 'in_progress') {
    return (
      <span className="status-badge status-badge--info">
        <ClockIcon />
        <span>{text}</span>
      </span>
    );
  }
  if (category === 'todo') {
    return (
      <span className="status-badge status-badge--neutral">
        <ClockIcon />
        <span>{text}</span>
      </span>
    );
  }
  return (
    <span className="status-badge status-badge--danger">
      <BlockedIcon />
      <span>No ticket</span>
    </span>
  );
}

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  switch (status) {
    case 'current':
      return (
        <span className="status-badge status-badge--success">
          <CheckCircleIcon />
          <span>{evidenceStatusLabel(status)}</span>
        </span>
      );
    case 'stale':
      return (
        <span className="status-badge status-badge--warning">
          <WarningIcon />
          <span>{evidenceStatusLabel(status)}</span>
        </span>
      );
    case 'failed':
      return (
        <span className="status-badge status-badge--danger">
          <BlockedIcon />
          <span>{evidenceStatusLabel(status)}</span>
        </span>
      );
    case 'missing':
      return (
        <span className="status-badge status-badge--danger">
          <BlockedIcon />
          <span>{evidenceStatusLabel(status)}</span>
        </span>
      );
    case 'unknown':
      return (
        <span className="status-badge status-badge--neutral">
          <QuestionIcon />
          <span>{evidenceStatusLabel(status)}</span>
        </span>
      );
  }
}

export function ChangeKindBadge({ kind }: { kind: ChangeKind }) {
  switch (kind) {
    case 'none':
      return (
        <span className="status-badge status-badge--success">
          <CheckCircleIcon />
          <span>{changeKindLabel(kind)}</span>
        </span>
      );
    case 'contract':
      return (
        <span className="status-badge status-badge--warning">
          <WarningIcon />
          <span>{changeKindLabel(kind)}</span>
        </span>
      );
    case 'document_only':
      return (
        <span className="status-badge status-badge--warning">
          <WarningIcon />
          <span>{changeKindLabel(kind)}</span>
        </span>
      );
    case 'unavailable':
      return (
        <span className="status-badge status-badge--danger">
          <BlockedIcon />
          <span>{changeKindLabel(kind)}</span>
        </span>
      );
  }
}
