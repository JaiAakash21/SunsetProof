/**
 * SunsetProof — Readiness State Badge Component (Phase 0 Scaffold)
 *
 * Owner: Member 4 (Frontend)
 */

import { ReadinessState } from '@sunsetproof/contracts';

interface ReadinessBadgeProps {
  state: ReadinessState;
}

const BADGE_STYLES: Readonly<
  Record<ReadinessState, { label: string; bg: string; fg: string }>
> = {
  BLOCKED: {
    label: 'BLOCKED',
    bg: '#FFEBE6',
    fg: '#AE2E24'
  },
  REGISTRY_COMPLETE: {
    label: 'REGISTRY COMPLETE',
    bg: '#E3FCEF',
    fg: '#006644'
  },
  RETIREMENT_REVIEW_READY: {
    label: 'RETIREMENT REVIEW READY',
    bg: '#DEEBFF',
    fg: '#0747A6'
  }
};

export function ReadinessBadge({ state }: ReadinessBadgeProps) {
  const style = BADGE_STYLES[state];
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '12px',
        fontWeight: 700,
        backgroundColor: style.bg,
        color: style.fg
      }}
    >
      {style.label}
    </span>
  );
}
