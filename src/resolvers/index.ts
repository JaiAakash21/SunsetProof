/**
 * SunsetProof — Forge Resolver Registration
 *
 * Owner: Member 1 (Platform and Integration)
 * Branch: feat/platform-integration
 *
 * Wires all nine resolver operations through the trusted identity, runtime
 * validation, authorization, source-visibility, and error-sanitization pipeline.
 * Unwired governance operations fail closed with explicit `NOT_IMPLEMENTED`.
 */

import Resolver from '@forge/resolver';
import { createLiveGovernancePort } from './governance';
import { ResolverOperation } from '@sunsetproof/contracts';
import {
  ResolverPipelineDependencies,
  executeResolverPipeline
} from './pipeline';

const RESOLVER_OPERATIONS: readonly ResolverOperation[] = [
  'listApis',
  'getApiDetails',
  'registerApi',
  'registerConsumer',
  'getApiReadiness',
  'submitEvidence',
  'acknowledgeDocChange',
  'getAuditHistory',
  'seedDemo'
];

export function createSunsetProofResolver(
  deps: Partial<ResolverPipelineDependencies> = {},
  live = false
): Resolver {
  const resolver = new Resolver();

  for (const operation of RESOLVER_OPERATIONS) {
    resolver.define(operation, (req) =>
      executeResolverPipeline(
        operation,
        { payload: req.payload, context: req.context },
        live ? { ...deps, governance: createLiveGovernancePort() } : deps
      )
    );
  }

  return resolver;
}

export const handler = createSunsetProofResolver({}, true).getDefinitions();
