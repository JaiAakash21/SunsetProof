/**
 * SunsetProof — Forge Resolver Registration (Phase 0 Scaffold)
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * All resolvers return explicit `NOT_IMPLEMENTED` responses during Phase 0.
 * No resolver ever returns fabricated success or trusts client-supplied identity.
 */

import Resolver from '@forge/resolver';
import { randomUUID } from 'node:crypto';
import {
  AcknowledgeDocChangeData,
  GetApiDetailsData,
  GetAuditHistoryData,
  ListApisData,
  ReadinessResult,
  RegisterApiData,
  RegisterConsumerData,
  ResolverOperation,
  SeedDemoPayload,
  DemoSeedResult,
  SubmitEvidenceData
} from '@sunsetproof/contracts';
import { createNotImplementedResponse } from './contracts';

const resolver = new Resolver();

function buildMetaContext(): { requestId: string; timestamp: string } {
  return {
    requestId: randomUUID(),
    timestamp: new Date().toISOString()
  };
}

function registerScaffoldResolver<TData>(operation: ResolverOperation): void {
  resolver.define(operation, () => {
    const { requestId, timestamp } = buildMetaContext();
    return createNotImplementedResponse<TData>(operation, requestId, timestamp);
  });
}

registerScaffoldResolver<ListApisData>('listApis');
registerScaffoldResolver<GetApiDetailsData>('getApiDetails');
registerScaffoldResolver<RegisterApiData>('registerApi');
registerScaffoldResolver<RegisterConsumerData>('registerConsumer');
registerScaffoldResolver<ReadinessResult>('getApiReadiness');
registerScaffoldResolver<SubmitEvidenceData>('submitEvidence');
registerScaffoldResolver<AcknowledgeDocChangeData>('acknowledgeDocChange');
registerScaffoldResolver<GetAuditHistoryData>('getAuditHistory');

resolver.define('seedDemo', ({ payload }: { payload?: SeedDemoPayload }) => {
  const { requestId, timestamp } = buildMetaContext();
  if (!payload || payload.confirmSyntheticSeed !== true) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Explicit confirmation (`confirmSyntheticSeed: true`) is required to seed synthetic demo resources.',
        retryable: false
      },
      meta: { requestId, timestamp }
    };
  }
  return createNotImplementedResponse<DemoSeedResult>(
    'seedDemo',
    requestId,
    timestamp
  );
});

export const handler = resolver.getDefinitions();
