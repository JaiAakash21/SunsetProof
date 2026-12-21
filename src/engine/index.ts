/**
 * SunsetProof — Pure deterministic verification engine.
 *
 * Owner: Member 2 (Verification Engine)
 *
 * This module performs no I/O and has no hidden clock dependency.
 * Every evaluation timestamp is supplied by the caller.
 */

import { createHash } from 'node:crypto';

import {
  FINGERPRINT_ALGORITHM_VERSION,
  MANUAL_REGISTRY_COVERAGE_CAVEAT,
  ReadinessBlocker,
  ReadinessBlockerCode,
  ReadinessInput,
  ReadinessResult,
  ReadinessWarning,
  ReadinessWarningCode,
  SAFETY_DISCLAIMER,
  SpecFingerprint,
  isValidDateOnlyUtc,
  isValidIsoUtcTimestamp
} from '../types';

export interface NormalizedAdfDocument {
  normalizedText: string;
  contractText: string;
  matchedContractSections: readonly string[];
  usedFullBodyFallback: boolean;
  parserLimitations: readonly string[];
  unsupported: boolean;
}

export interface AdfFingerprintResult {
  supported: boolean;
  fingerprint: SpecFingerprint;
  parserWarnings: readonly string[];
  normalizedDocument: NormalizedAdfDocument;
}

interface AdfNode {
  type?: unknown;
  text?: unknown;
  attrs?: unknown;
  content?: unknown;
  marks?: unknown;
}

const CONTRACT_HEADING_PATTERN =
  /\b(endpoints?|breaking changes?|migration|deadline|acceptance criteria|contract|sunset|deprecation|api paths?|http methods?)\b/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function escapeNormalized(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function getNodeArray(value: unknown): readonly unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function extractText(node: AdfNode): string {
  if (typeof node.text === 'string') {
    return node.text;
  }

  const content = getNodeArray(node.content);
  if (!content) {
    return '';
  }

  return content
    .filter(isRecord)
    .map((child) => extractText(child as AdfNode))
    .join('');
}

function markSuffix(node: AdfNode): string {
  const marks = getNodeArray(node.marks);
  if (!marks) {
    return '';
  }

  const parts: string[] = [];
  for (const markValue of marks) {
    if (!isRecord(markValue) || typeof markValue.type !== 'string') {
      continue;
    }
    if (markValue.type === 'link' && isRecord(markValue.attrs)) {
      const href = markValue.attrs.href;
      if (typeof href === 'string') {
        parts.push(`[link=${escapeNormalized(href)}]`);
      }
    } else if (markValue.type === 'code') {
      parts.push('[code]');
    } else if (markValue.type === 'strong') {
      parts.push('[strong]');
    } else if (markValue.type === 'em') {
      parts.push('[em]');
    }
  }
  return parts.join('');
}

function normalizeInlineNode(node: AdfNode, limitations: string[]): string {
  const type = typeof node.type === 'string' ? node.type : null;
  if (type === 'text') {
    if (typeof node.text !== 'string') {
      limitations.push('Malformed text node');
      return '';
    }
    return escapeNormalized(node.text) + markSuffix(node);
  }
  if (type === 'hardBreak') {
    return '\\n';
  }
  if (type === 'mention' && isRecord(node.attrs)) {
    const id = node.attrs.id;
    if (typeof id === 'string') {
      return `@${escapeNormalized(id)}`;
    }
  }
  if (type === 'emoji' && isRecord(node.attrs)) {
    const shortName = node.attrs.shortName;
    if (typeof shortName === 'string') {
      return `:${escapeNormalized(shortName)}:`;
    }
  }
  if (type) {
    limitations.push(`Unsupported inline node: ${type}`);
  } else {
    limitations.push('Malformed node with missing type');
  }
  return '';
}

function normalizeNode(nodeValue: unknown, depth: number, limitations: string[]): string {
  if (!isRecord(nodeValue)) {
    limitations.push('Malformed ADF node');
    return '';
  }

  const node = nodeValue as AdfNode;
  if (typeof node.type !== 'string') {
    limitations.push('Malformed node with missing type');
    return '';
  }

  const type = node.type;
  const content = getNodeArray(node.content);

  if (type === 'text' || type === 'hardBreak' || type === 'mention' || type === 'emoji') {
    return normalizeInlineNode(node, limitations);
  }

  if (type === 'heading') {
    const level =
      isRecord(node.attrs) && typeof node.attrs.level === 'number'
        ? node.attrs.level
        : 1;
    const text = content
      ? content
          .filter(isRecord)
          .map((child) => normalizeInlineNode(child as AdfNode, limitations))
          .join('')
      : '';
    return `h${level}:${text}\n`;
  }

  if (type === 'paragraph') {
    if (!content) {
      return 'paragraph:\n';
    }
    const text = content
      .map((child) => normalizeInlineNode(child as AdfNode, limitations))
      .join('');
    return `p:${text}\n`;
  }

  if (type === 'codeBlock') {
    const language =
      isRecord(node.attrs) && typeof node.attrs.language === 'string'
        ? node.attrs.language
        : '';
    const text = content
      ? content
          .filter(isRecord)
          .map((child) => normalizeInlineNode(child as AdfNode, limitations))
          .join('')
      : '';
    return `codeBlock[${escapeNormalized(language)}]:${text}\n`;
  }

  if (type === 'blockquote') {
    const body = content
      ? content.map((child) => normalizeNode(child, depth + 1, limitations)).join('')
      : '';
    return `blockquote:{${body}}\n`;
  }

  if (type === 'bulletList' || type === 'orderedList') {
    const items = content ? content : [];
    const prefix = type === 'bulletList' ? '-' : '1.';
    return items
      .map((item, index) =>
        `list:${type === 'bulletList' ? prefix : `${index + 1}.`}{${normalizeNode(
          item,
          depth + 1,
          limitations
        )}}\n`
      )
      .join('');
  }

  if (type === 'listItem') {
    const body = content
      ? content.map((child) => normalizeNode(child, depth + 1, limitations)).join('')
      : '';
    return `item:{${body}}`;
  }

  if (type === 'table') {
    const rows = content ? content : [];
    return `table:[${rows
      .map((row) => normalizeNode(row, depth + 1, limitations))
      .join('|')}]\\n`;
  }

  if (type === 'tableRow') {
    const cells = content ? content : [];
    return `[${cells
      .map((cell) => normalizeNode(cell, depth + 1, limitations))
      .join('||')}]`;
  }

  if (type === 'tableHeader' || type === 'tableCell') {
    const body = content
      ? content.map((child) => normalizeNode(child, depth + 1, limitations)).join('')
      : '';
    return `${type}:{${body}}`;
  }

  if (type === 'rule') {
    return 'rule:\n';
  }

  const knownContainer =
    type === 'doc' || type === 'expand' || type === 'nestedExpand';
  if (knownContainer && content) {
    return content
      .map((child) => normalizeNode(child, depth + 1, limitations))
      .join('');
  }

  limitations.push(`Unsupported ADF node: ${type}`);
  if (content) {
    return content
      .map((child) => normalizeNode(child, depth + 1, limitations))
      .join('');
  }
  return '';
}

function headingLevel(node: AdfNode): number {
  if (!isRecord(node.attrs) || typeof node.attrs.level !== 'number') {
    return 1;
  }
  return node.attrs.level;
}

/**
 * Canonically normalize an ADF document into a deterministic string.
 * Unknown or malformed nodes are omitted from derived text and reported.
 */
export function normalizeAdf(adf: unknown): string {
  return normalizeAdfDocument(adf).normalizedText;
}

export function normalizeAdfDocument(adf: unknown): NormalizedAdfDocument {
  if (!isRecord(adf) || adf.type !== 'doc') {
    return {
      normalizedText: '',
      contractText: '',
      matchedContractSections: [],
      usedFullBodyFallback: true,
      parserLimitations: ['Malformed or unsupported ADF document'],
      unsupported: true
    };
  }

  const content = getNodeArray(adf.content);
  if (!content) {
    return {
      normalizedText: '',
      contractText: '',
      matchedContractSections: [],
      usedFullBodyFallback: true,
      parserLimitations: ['Malformed ADF: content must be an array'],
      unsupported: true
    };
  }

  const limitations: string[] = [];
  const normalizedParts = content.map((node) =>
    normalizeNode(node, 0, limitations)
  );
  const normalizedText = normalizedParts.join('');

  const matchedNames: string[] = [];
  const contractParts: string[] = [];
  let activeHeading: string | null = null;
  let activeLevel = 0;

  for (const nodeValue of content) {
    if (!isRecord(nodeValue) || nodeValue.type !== 'heading') {
      if (activeHeading) {
        const normalized = normalizeNode(nodeValue, 0, limitations);
        contractParts.push(normalized);
      }
      continue;
    }

    const node = nodeValue as AdfNode;
    const level = headingLevel(node);
    const headingText = extractText(node).trim();

    if (activeHeading && level <= activeLevel) {
      activeHeading = null;
      activeLevel = 0;
    }

    if (CONTRACT_HEADING_PATTERN.test(headingText)) {
      activeHeading = headingText;
      activeLevel = level;
      matchedNames.push(headingText);
      contractParts.push(normalizeNode(node, 0, limitations));
    }
  }

  const uniqueLimitations = [...new Set(limitations)];
  if (matchedNames.length === 0) {
    return {
      normalizedText,
      contractText: normalizedText,
      matchedContractSections: [],
      usedFullBodyFallback: true,
      parserLimitations:
        uniqueLimitations.length > 0
          ? [...uniqueLimitations, 'No recognized contract sections; used full body fallback']
          : ['No recognized contract sections; used full body fallback']
      ,
      unsupported: uniqueLimitations.some((limit) =>
        /malformed|missing type|unsupported adf/i.test(limit)
      )
    };
  }

  return {
    normalizedText,
    contractText: contractParts.join(''),
    matchedContractSections: [...new Set(matchedNames)],
    usedFullBodyFallback: false,
    parserLimitations: uniqueLimitations,
    unsupported: uniqueLimitations.some((limit) =>
      /malformed|missing type|unsupported adf/i.test(limit)
    )
  };
}

export function computeAdfFingerprints(
  adf: unknown,
  computedAt: string
): AdfFingerprintResult {
  const normalized = normalizeAdfDocument(adf);
  const unsupported =
    normalized.normalizedText.length === 0 || normalized.unsupported;

  return {
    supported: !unsupported,
    fingerprint: {
      algorithmVersion: FINGERPRINT_ALGORITHM_VERSION,
      contractHash: sha256(normalized.contractText),
      fullDocumentHash: sha256(normalized.normalizedText),
      matchedContractSections: normalized.matchedContractSections,
      usedFullBodyFallback: normalized.usedFullBodyFallback,
      parserLimitations: normalized.parserLimitations,
      computedAt
    },
    parserWarnings: normalized.parserLimitations,
    normalizedDocument: normalized
  };
}

export function fingerprintAdf(
  adf: unknown,
  computedAt: string
): SpecFingerprint {
  return computeAdfFingerprints(adf, computedAt).fingerprint;
}

function addBlocker(
  map: Map<string, ReadinessBlocker>,
  blocker: ReadinessBlocker
): void {
  const key = [
    blocker.code,
    blocker.consumerId ?? '',
    blocker.issueKeyOrId ?? '',
    blocker.pageId ?? '',
    blocker.candidateId ?? ''
  ].join(':');
  map.set(key, blocker);
}

function addWarning(
  map: Map<string, ReadinessWarning>,
  warning: ReadinessWarning
): void {
  const key = [
    warning.code,
    warning.consumerId ?? '',
    warning.pageId ?? ''
  ].join(':');
  map.set(key, warning);
}

function dateOnlyForTimestamp(timestamp: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T/.exec(timestamp);
  if (!match) {
    return null;
  }
  const date = match[1];
  if (!date || !isValidDateOnlyUtc(date)) {
    return null;
  }
  return date;
}

function ordinalForDate(date: string): number | null {
  if (!isValidDateOnlyUtc(date)) {
    return null;
  }
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const priorYear = year - 1;
  const priorYearDays =
    priorYear * 365 +
    Math.floor(priorYear / 4) -
    Math.floor(priorYear / 100) +
    Math.floor(priorYear / 400);
  const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let elapsedInYear = 0;
  for (let index = 0; index < month - 1; index += 1) {
    elapsedInYear += monthLengths[index] ?? 0;
  }
  if (
    month > 2 &&
    (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))
  ) {
    elapsedInYear += 1;
  }
  return priorYearDays + elapsedInYear + day - 1;
}

function timestampToMinutes(timestamp: string): number | null {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/.exec(
      timestamp
    );
  if (!match || !isValidIsoUtcTimestamp(timestamp)) {
    return null;
  }
  const date = match[1];
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  const millisecond = Number(match[5]);
  if (
    date === undefined ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    millisecond > 999
  ) {
    return null;
  }
  const ordinal = ordinalForDate(date);
  if (ordinal === null) {
    return null;
  }
  return (
    ordinal * 1440 +
    hour * 60 +
    minute +
    second / 60 +
    millisecond / 60000
  );
}

function daysBetweenUtcDateStrings(left: string, right: string): number | null {
  const leftOrdinal = ordinalForDate(left);
  const rightOrdinal = ordinalForDate(right);
  if (leftOrdinal === null || rightOrdinal === null) {
    return null;
  }
  return rightOrdinal - leftOrdinal;
}

/**
 * Evaluates retirement readiness deterministically from pre-fetched,
 * permission-filtered inputs and an explicit evaluation timestamp.
 */
export function evaluateApiReadiness(input: ReadinessInput): ReadinessResult {
  const blockerMap = new Map<string, ReadinessBlocker>();
  const warningMap = new Map<string, ReadinessWarning>();
  let unacknowledgedDocumentChange = false;
  const validTimestamp = isValidIsoUtcTimestamp(input.evaluatedAt);
  const evaluatedAt = validTimestamp
    ? input.evaluatedAt
    : '1970-01-01T00:00:00.000Z';
  let completenessStatus: 'COMPLETE' | 'INCOMPLETE_DATA' = 'COMPLETE';

  if (!validTimestamp) {
    completenessStatus = 'INCOMPLETE_DATA';
    addBlocker(blockerMap, {
      code: 'CONTEXT_UNAVAILABLE',
      severity: 'BLOCKER',
      message: 'The explicit evaluation timestamp is invalid or incomplete.'
    });
  }

  if (!input.consumersComplete) {
    completenessStatus = 'INCOMPLETE_DATA';
    addBlocker(blockerMap, {
      code: 'CONTEXT_UNAVAILABLE',
      severity: 'BLOCKER',
      message: 'The registered consumer inventory read was incomplete.'
    });
  }

  if (!input.discoveryCandidatesComplete && input.api.discoveryEnabled) {
    completenessStatus = 'INCOMPLETE_DATA';
    addBlocker(blockerMap, {
      code: 'CONTEXT_UNAVAILABLE',
      severity: 'BLOCKER',
      message: 'The discovery candidate inventory read was incomplete.'
    });
  }

  if (input.consumers.length === 0) {
    addBlocker(blockerMap, {
      code: 'EMPTY_REGISTRY',
      severity: 'BLOCKER',
      message: 'The registered consumer inventory is empty.'
    });
  }

  if (input.api.sunsetDatePolicy !== 'END_OF_DAY_UTC_INCLUSIVE') {
    completenessStatus = 'INCOMPLETE_DATA';
    addBlocker(blockerMap, {
      code: 'CONTEXT_UNAVAILABLE',
      severity: 'BLOCKER',
      message: 'The API sunset date policy is unknown or unsupported.'
    });
  } else {
    if (!isValidDateOnlyUtc(input.api.sunsetDate)) {
      completenessStatus = 'INCOMPLETE_DATA';
      addBlocker(blockerMap, {
        code: 'CONTEXT_UNAVAILABLE',
        severity: 'BLOCKER',
        message: 'The API sunset date is invalid.'
      });
    } else {
      const evaluationDate = dateOnlyForTimestamp(evaluatedAt);
      const sunsetDistance =
        evaluationDate === null
          ? null
          : daysBetweenUtcDateStrings(evaluationDate, input.api.sunsetDate);

      if (sunsetDistance === null) {
        completenessStatus = 'INCOMPLETE_DATA';
        addBlocker(blockerMap, {
          code: 'CONTEXT_UNAVAILABLE',
          severity: 'BLOCKER',
          message: 'The evaluation or sunset date is invalid.'
        });
      } else if (sunsetDistance < 0) {
        addBlocker(blockerMap, {
          code: 'SUNSET_DATE_BREACHED',
          severity: 'BLOCKER',
          message: 'The API sunset date has passed.'
        });
      } else if (sunsetDistance <= 30) {
        addWarning(warningMap, {
          code: 'APPROACHING_SUNSET_DATE',
          severity: 'WARNING',
          message: 'The API sunset date is within 30 UTC calendar days.',
          requiresReview: false,
          acknowledged: false
        });
      }
    }
  }

  let specContractHash: string | null = null;
  let specFullDocumentHash: string | null = null;
  let specAlgorithmVersion: string | null = null;
  let specVersionNumber: number | null = null;

  if (input.spec.availability === 'INACCESSIBLE') {
    completenessStatus = 'INCOMPLETE_DATA';
    addBlocker(blockerMap, {
      code: 'SPEC_INACCESSIBLE',
      severity: 'BLOCKER',
      message: 'The governing specification is inaccessible.'
    });
  } else {
    specVersionNumber = input.spec.versionNumber;
    specContractHash = input.spec.fingerprint.contractHash;
    specFullDocumentHash = input.spec.fingerprint.fullDocumentHash;
    specAlgorithmVersion = input.spec.fingerprint.algorithmVersion;

    if (
      input.spec.fingerprint.algorithmVersion !== input.expectedAlgorithmVersion
    ) {
      addBlocker(blockerMap, {
        code: 'FINGERPRINT_ALGORITHM_MISMATCH',
        severity: 'BLOCKER',
        message: 'The specification fingerprint algorithm differs from the expected algorithm.'
      });
    }

    if (
      input.spec.fingerprint.parserLimitations.some((limit) =>
        /malformed|unsupported|missing type/i.test(limit)
      )
    ) {
      completenessStatus = 'INCOMPLETE_DATA';
      addBlocker(blockerMap, {
        code: 'UNSUPPORTED_SPEC_INPUT',
        severity: 'BLOCKER',
        message: 'The specification input could not be normalized safely.'
      });
    } else if (
      input.spec.fingerprint.usedFullBodyFallback ||
      input.spec.parserWarnings.length > 0 ||
      input.spec.fingerprint.parserLimitations.length > 0
    ) {
      addWarning(warningMap, {
        code: 'PARSER_FALLBACK_USED',
        severity: 'WARNING',
        message: 'ADF normalization used conservative parser fallback.',
        requiresReview: true,
        acknowledged: false,
        pageId: input.spec.pageId
      });
    }
  }

  let unresolvedDiscoveryCount = 0;
  if (input.api.discoveryEnabled) {
    for (const candidate of input.discoveryCandidates) {
      if (candidate.resolutionStatus === 'UNRESOLVED') {
        unresolvedDiscoveryCount += 1;
        addBlocker(blockerMap, {
          code: 'UNRESOLVED_DISCOVERED_CONSUMER',
          severity: 'BLOCKER',
          message: 'An discovered consumer candidate remains unresolved.',
          candidateId: candidate.candidateId
        });
      }
    }
  }

  const consumerEvaluations = input.consumers.map((consumer) => {
    const consumerBlockers: ReadinessBlockerCode[] = [];
    const consumerWarnings: ReadinessWarningCode[] = [];
    let evidenceStatus:
      | 'VERIFIED_CURRENT'
      | 'STALE_CONTRACT_CHANGED'
      | 'REVIEW_REQUIRED_DOC_CHANGED'
      | 'MISSING_EVIDENCE'
      | 'EVIDENCE_FAILED'
      | 'BINDING_MISMATCH'
      | 'UNVERIFIED_UNAVAILABLE' = 'UNVERIFIED_UNAVAILABLE';

    if (
      consumer.linkedIssueId === null ||
      consumer.linkedIssueKey === null
    ) {
      consumerBlockers.push('MISSING_TICKET');
      addBlocker(blockerMap, {
        code: 'MISSING_TICKET',
        severity: 'BLOCKER',
        message: 'The registered consumer has no complete linked Jira migration ticket.',
        consumerId: consumer.consumerId
      });
    }

    const issue = input.issuesByConsumerId[consumer.consumerId];
    if (
      consumer.linkedIssueId !== null &&
      consumer.linkedIssueKey !== null &&
      issue === undefined
    ) {
      completenessStatus = 'INCOMPLETE_DATA';
      consumerBlockers.push('CONTEXT_UNAVAILABLE');
      addBlocker(blockerMap, {
        code: 'CONTEXT_UNAVAILABLE',
        severity: 'BLOCKER',
        message: 'The linked Jira migration ticket context is unavailable.',
        consumerId: consumer.consumerId,
        issueKeyOrId: consumer.linkedIssueKey
      });
    } else if (issue?.availability === 'UNAVAILABLE') {
      completenessStatus = 'INCOMPLETE_DATA';
      consumerBlockers.push('TICKET_UNAVAILABLE');
      addBlocker(blockerMap, {
        code: 'TICKET_UNAVAILABLE',
        severity: 'BLOCKER',
        message: 'The linked Jira migration ticket is unavailable.',
        consumerId: consumer.consumerId,
        issueKeyOrId: issue.issueKeyOrId
      });
      evidenceStatus = 'UNVERIFIED_UNAVAILABLE';
    } else if (
      consumer.linkedIssueId !== null &&
      consumer.linkedIssueKey !== null &&
      issue?.availability === 'AVAILABLE'
    ) {
      if (
        issue.issueId !== consumer.linkedIssueId ||
        issue.issueKey !== consumer.linkedIssueKey
      ) {
        consumerBlockers.push('EVIDENCE_BINDING_MISMATCH');
        evidenceStatus = 'BINDING_MISMATCH';
        addBlocker(blockerMap, {
          code: 'EVIDENCE_BINDING_MISMATCH',
          severity: 'BLOCKER',
          message: 'The live Jira issue does not match the registered consumer binding.',
          consumerId: consumer.consumerId,
          issueKeyOrId: consumer.linkedIssueKey ?? issue.issueKey
        });
      } else if (issue.statusCategory !== 'done') {
        consumerBlockers.push('TICKET_NOT_DONE');
        addBlocker(blockerMap, {
          code: 'TICKET_NOT_DONE',
          severity: 'BLOCKER',
          message: 'The linked Jira migration ticket is not in Done statusCategory.',
          consumerId: consumer.consumerId,
          issueKeyOrId: issue.issueKey
        });
      }
    }

    if (consumer.ownerAccountId === null) {
      consumerBlockers.push('MISSING_OR_INACTIVE_OWNER');
      addBlocker(blockerMap, {
        code: 'MISSING_OR_INACTIVE_OWNER',
        severity: 'BLOCKER',
        message: 'The consumer has no owner assigned.',
        consumerId: consumer.consumerId
      });
    } else {
      const owner = input.ownerDirectoryByAccountId[consumer.ownerAccountId];
      if (owner === undefined || owner.active !== true) {
        consumerBlockers.push('MISSING_OR_INACTIVE_OWNER');
        addBlocker(blockerMap, {
          code: 'MISSING_OR_INACTIVE_OWNER',
          severity: 'BLOCKER',
          message: 'The consumer owner is missing or inactive.',
          consumerId: consumer.consumerId
        });
      }
    }

    const evidence = input.latestEvidenceByConsumerId[consumer.consumerId] ?? null;
    if (
      consumer.latestEvidenceRevision === null ||
      evidence === null
    ) {
      consumerBlockers.push('MISSING_EVIDENCE');
      evidenceStatus = 'MISSING_EVIDENCE';
      addBlocker(blockerMap, {
        code: 'MISSING_EVIDENCE',
        severity: 'BLOCKER',
        message: 'The consumer has no verification evidence.',
        consumerId: consumer.consumerId
      });
    } else {
      if (
        !isValidIsoUtcTimestamp(evidence.attestedAt) ||
        evidence.attestedAt > evaluatedAt
      ) {
        consumerBlockers.push('STALE_EVIDENCE_VERSION');
        evidenceStatus = 'STALE_CONTRACT_CHANGED';
        addBlocker(blockerMap, {
          code: 'STALE_EVIDENCE_VERSION',
          severity: 'BLOCKER',
          message: 'Verification evidence is missing a valid past attestation timestamp.',
          consumerId: consumer.consumerId
        });
      } else {
      const bindingMismatch =
        evidence.apiId !== input.api.apiId ||
        evidence.consumerId !== consumer.consumerId ||
        evidence.linkedIssueId !== consumer.linkedIssueId ||
        evidence.linkedIssueKey !== consumer.linkedIssueKey ||
        evidence.ownerAccountId !== consumer.ownerAccountId ||
        evidence.specPageId !== input.api.specPageId ||
        evidence.revision !== consumer.latestEvidenceRevision;

      if (bindingMismatch) {
        consumerBlockers.push('EVIDENCE_BINDING_MISMATCH');
        evidenceStatus = 'BINDING_MISMATCH';
        addBlocker(blockerMap, {
          code: 'EVIDENCE_BINDING_MISMATCH',
          severity: 'BLOCKER',
          message: 'Verification evidence does not match the consumer or current source bindings.',
          consumerId: consumer.consumerId
        });
      } else if (evidence.outcome === 'FAILED') {
        consumerBlockers.push('EVIDENCE_FAILED');
        evidenceStatus = 'EVIDENCE_FAILED';
        addBlocker(blockerMap, {
          code: 'EVIDENCE_FAILED',
          severity: 'BLOCKER',
          message: 'The latest verification evidence reports FAILED.',
          consumerId: consumer.consumerId
        });
      } else if (
        evidence.algorithmVersion !== input.expectedAlgorithmVersion ||
        evidence.algorithmVersion !== specAlgorithmVersion
      ) {
        consumerBlockers.push('FINGERPRINT_ALGORITHM_MISMATCH');
        addBlocker(blockerMap, {
          code: 'FINGERPRINT_ALGORITHM_MISMATCH',
          severity: 'BLOCKER',
          message: 'Evidence uses an incompatible fingerprint algorithm.',
          consumerId: consumer.consumerId
        });
      } else if (
        input.spec.availability === 'AVAILABLE' &&
        evidence.contractHash !== specContractHash
      ) {
        consumerBlockers.push('STALE_EVIDENCE_VERSION');
        evidenceStatus = 'STALE_CONTRACT_CHANGED';
        addBlocker(blockerMap, {
          code: 'STALE_EVIDENCE_VERSION',
          severity: 'BLOCKER',
          message: 'Evidence is stale because the contractual document fingerprint changed.',
          consumerId: consumer.consumerId
        });
      } else if (
        input.spec.availability === 'AVAILABLE' &&
        evidence.fullDocumentHash !== specFullDocumentHash
      ) {
        evidenceStatus = 'REVIEW_REQUIRED_DOC_CHANGED';
        consumerWarnings.push('NON_CONTRACT_DOCUMENT_CHANGE');
        const acknowledged =
          consumer.acknowledgedDocHash === specFullDocumentHash &&
          consumer.acknowledgedDocHash !== null;
        addWarning(warningMap, {
          code: 'NON_CONTRACT_DOCUMENT_CHANGE',
          severity: 'WARNING',
          message: 'The full document changed outside the recognized contract sections.',
          requiresReview: true,
          acknowledged,
          consumerId: consumer.consumerId,
          pageId: input.spec.pageId
        });
        if (!acknowledged) {
          unacknowledgedDocumentChange = true;
        } else {
          evidenceStatus = 'VERIFIED_CURRENT';
        }
      } else {
        evidenceStatus = 'VERIFIED_CURRENT';
      }
      }
    }

    if (consumerBlockers.includes('EVIDENCE_BINDING_MISMATCH')) {
      evidenceStatus = 'BINDING_MISMATCH';
    }

    const passed =
      consumer.criticality === 'MANDATORY' &&
      consumerBlockers.length === 0 &&
      issue?.availability === 'AVAILABLE' &&
      issue.statusCategory === 'done' &&
      evidenceStatus === 'VERIFIED_CURRENT';

    return {
      consumerId: consumer.consumerId,
      consumerName: consumer.name,
      criticality: consumer.criticality,
      evidenceStatus,
      passed,
      blockerCodes: [...new Set(consumerBlockers)],
      warningCodes: [...new Set(consumerWarnings)],
      linkedIssueKey: consumer.linkedIssueKey,
      latestEvidenceRevision: consumer.latestEvidenceRevision,
      ownerAccountId: consumer.ownerAccountId
    };
  });

  addWarning(warningMap, {
    code: 'MANUAL_REGISTRY_COVERAGE_CAVEAT',
    severity: 'WARNING',
    message: MANUAL_REGISTRY_COVERAGE_CAVEAT,
    requiresReview: false,
    acknowledged: true
  });

  const advisoryConsumerIds = new Set(
    input.consumers
      .filter((consumer) => consumer.criticality === 'ADVISORY')
      .map((consumer) => consumer.consumerId)
  );
  for (const [key, blocker] of blockerMap.entries()) {
    if (
      blocker.consumerId !== undefined &&
      advisoryConsumerIds.has(blocker.consumerId)
    ) {
      blockerMap.delete(key);
    }
  }

  const blockers = [...blockerMap.values()];
  const warnings = [...warningMap.values()];
  const mandatoryConsumers = input.consumers.filter(
    (consumer) => consumer.criticality === 'MANDATORY'
  );
  const passedConsumers = consumerEvaluations.filter(
    (evaluation) => evaluation.passed
  ).length;

  let telemetryEvaluated = false;
  let coverageStatus: 'MANUAL_REGISTRY_ONLY' | 'TELEMETRY_ATTESTED' =
    'MANUAL_REGISTRY_ONLY';
  let coverageCaveat: string = MANUAL_REGISTRY_COVERAGE_CAVEAT;

  if (input.api.telemetryEnabled && input.telemetryAttestation !== null) {
    const telemetry = input.telemetryAttestation;
    const windowStart = timestampToMinutes(telemetry.observationWindowStart);
    const windowEnd = timestampToMinutes(telemetry.observationWindowEnd);
    const attestedAt = timestampToMinutes(telemetry.attestedAt);
    const evaluatedAtMinutes = timestampToMinutes(evaluatedAt);
    const windowDurationHours =
      windowStart !== null && windowEnd !== null
        ? (windowEnd - windowStart) / 60
        : null;
    const windowConsistent =
      windowDurationHours !== null &&
      Math.abs(windowDurationHours - telemetry.observationWindowHours) < 0.001 &&
      windowStart !== null &&
      windowEnd !== null &&
      windowEnd > windowStart;
    const attestationCurrent =
      attestedAt !== null &&
      evaluatedAtMinutes !== null &&
      attestedAt <= evaluatedAtMinutes &&
      windowEnd !== null &&
      windowEnd <= evaluatedAtMinutes;
    telemetryEvaluated =
      telemetry.apiId === input.api.apiId &&
      telemetry.contractHash === specContractHash &&
      telemetry.algorithmVersion === input.expectedAlgorithmVersion &&
      telemetry.qualifiesForReview &&
      telemetry.observationWindowHours >= 24 &&
      telemetry.observedRequestCount > 0 &&
      telemetry.environment === 'PRODUCTION' &&
      windowConsistent &&
      attestationCurrent &&
      telemetry.artifactUrl.startsWith('https://');

    if (telemetry.observationWindowHours < 24) {
      addWarning(warningMap, {
        code: 'TELEMETRY_WINDOW_SHORT',
        severity: 'WARNING',
        message: 'The telemetry observation window is shorter than 24 hours.',
        requiresReview: true,
        acknowledged: false
      });
    }
  }

  const blockersAfterTelemetry = [...blockerMap.values()];
  const allMandatoryPass =
    mandatoryConsumers.length > 0 &&
    passedConsumers === mandatoryConsumers.length;
  const registryReady =
    completenessStatus === 'COMPLETE' &&
    blockersAfterTelemetry.length === 0 &&
    !unacknowledgedDocumentChange &&
    allMandatoryPass;

  let state: 'BLOCKED' | 'REGISTRY_COMPLETE' | 'RETIREMENT_REVIEW_READY';
  if (!registryReady) {
    state = 'BLOCKED';
  } else if (telemetryEvaluated) {
    state = 'RETIREMENT_REVIEW_READY';
    coverageStatus = 'TELEMETRY_ATTESTED';
    coverageCaveat =
      'Telemetry is attested for the bounded observation window; human review is still required.';
  } else {
    state = 'REGISTRY_COMPLETE';
  }

  const finalWarnings = [...warningMap.values()];
  return {
    apiId: input.api.apiId,
    state,
    evaluatedAt,
    completenessStatus,
    coverageStatus,
    coverageCaveat,
    safetyDisclaimer: SAFETY_DISCLAIMER,
    discoveryEvaluated: input.api.discoveryEnabled,
    telemetryEvaluated,
    specVersionNumber,
    specContractHash,
    specFullDocumentHash,
    specAlgorithmVersion,
    blockers: [...blockerMap.values()],
    warnings: finalWarnings,
    consumerEvaluations,
    summary: {
      totalConsumers: input.consumers.length,
      passedConsumers,
      blockedConsumers: input.consumers.length - passedConsumers,
      blockerCount: blockersAfterTelemetry.length,
      warningCount: finalWarnings.length,
      unresolvedDiscoveryCount
    },
    engineImplementationStatus: 'IMPLEMENTED'
  };
}
