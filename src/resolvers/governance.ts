/** Live caller-scoped integration. No cached permissions or client-supplied identities. */
import { randomUUID } from 'node:crypto';
import kvs, { WhereConditions } from '@forge/kvs';
import {
  ApiRegistry, AuditEvent, AuditActionType, AuditEntityType, ApplicationErrorCode,
  FINGERPRINT_ALGORITHM_VERSION, GovernanceRole, LiveJiraIssue, LiveConfluenceSpec,
  OwnerDirectoryEntry, ReadinessInput, RegisteredConsumer, ResolverOperation,
  ResolverResultMap, SCHEMA_VERSION, SUNSET_DATE_UTC_POLICY, VerificationEvidence,
  PaginationRequest, PaginationResult
} from '../types';
import { evaluateApiReadiness } from '../engine';
import {
  AtlassianRequest, createForgeAtlassianRequest, createJiraIssueTransport,
  createConfluenceSpecReader, member2AdfFingerprintService, KvsKeys
} from '../services';
import { AuthenticatedAuthContext, PayloadFor, ResolverGovernancePort,
  GovernanceExecutionResult } from './dependencies';

class Rejected extends Error {
  constructor(readonly code: ApplicationErrorCode) { super(code); }
}
const reject = (code: ApplicationErrorCode): never => { throw new Rejected(code); };
const err = (code: ApplicationErrorCode) => ({ code, message: code, retryable: code === 'UPSTREAM_ERROR' || code === 'RATE_LIMITED' });
type Write = { key: string; value: unknown; create?: boolean };
export interface GovernanceStore {
  read<T>(key: string): Promise<T | undefined>;
  scan<T>(prefix: string): Promise<readonly T[]>;
  write(records: readonly Write[], guard: string): Promise<void>;
}
/** Immutable journal: one create-only KVS entry commits revision, evidence and audit together.
 * No mutable head and no dependency on unsupported transaction key conditions.
 * Query reads are bounded and eventually consistent; refresh after writes.
 */
export function createForgeJournalStore(installationId: string): GovernanceStore {
  const prefix = `inst:${installationId}:journal:`;
  type Journal = { records: readonly Write[] };
  let cache: Map<string, unknown> | undefined;
  async function projection(): Promise<Map<string, unknown>> {
    if (cache) return cache;
    const projected = new Map<string, unknown>();
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(50);
      if (cursor) query = query.cursor(cursor);
      const response = await query.getMany<Journal>();
      for (const row of response.results) {
        for (const record of row.value.records) {
          const prev = projected.get(record.key) as {revision?:number} | undefined;
          const next = record.value as {revision?:number};
          if (!prev || (next.revision ?? 0) >= (prev.revision ?? 0)) projected.set(record.key,record.value);
        }
      }
      cursor = response.nextCursor;
      if (!cursor) { cache = projected; return projected; }
    }
    return reject('UPSTREAM_ERROR');
  }
  return {
    async read<T>(key:string) { return (await projection()).get(key) as T|undefined; },
    async scan<T>(p:string) { return [...(await projection()).entries()].filter(([k])=>k.startsWith(p)).map(([,v])=>v as T); },
    async write(records,guard) {
      const key = prefix + guard.slice(`inst:${installationId}:`.length);
      try { await kvs.set(key, JSON.parse(JSON.stringify({records})),{keyPolicy:'FAIL_IF_EXISTS'}); }
      catch {
        if (await kvs.get(key) !== undefined) reject('CONFLICT_REVISION');
        reject('UPSTREAM_ERROR');
      }
      cache=undefined;
    }
  };
}
export interface GovernanceRuntime {
  store: GovernanceStore;
  request: AtlassianRequest;
  now: () => string;
}
const runtime = (auth: AuthenticatedAuthContext): GovernanceRuntime => ({
  store: createForgeJournalStore(auth.installationId), request: createForgeAtlassianRequest(auth.accountId),
  now: () => new Date().toISOString()
});
const manualSeed = [
  'Create a synthetic Confluence API specification and Jira consumer migration issue in your developer site.',
  'Register the API using its page ID and a future sunset date.',
  'Register the consumer using the Jira issue key and an active owner account ID.',
  'Move the Jira issue to Done, submit a synthetic test artifact URL, then edit the API contract and refresh.'
];
function paginate<T>(items: readonly T[], p: PaginationRequest): { items: readonly T[]; pagination: PaginationResult } {
  const offset = p.cursor === undefined ? 0 : /^p-\d{1,6}$/.test(p.cursor) ? Number(p.cursor.slice(2)) : reject('VALIDATION_ERROR');
  const page = items.slice(offset, offset + (p.limit ?? 25));
  const next = offset + page.length;
  return { items: page, pagination: { returnedCount: page.length, hasMore: next < items.length, nextCursor: next < items.length ? `p-${next}` : null } };
}
type AvailableSpec = Extract<LiveConfluenceSpec, {availability:'AVAILABLE'}>;
type AvailableIssue = Extract<LiveJiraIssue, {availability:'AVAILABLE'}>;
type HandlerMap = { [K in ResolverOperation]: (payload: PayloadFor<K>) => Promise<ResolverResultMap[K]> };
const mutation = new Set<ResolverOperation>(['registerApi','registerConsumer','submitEvidence','acknowledgeDocChange','seedDemo']);

/** A new port per invocation. Cached records never cross user or request boundaries. */
export function createLiveGovernancePort(factory = runtime): ResolverGovernancePort {
  let handlers: HandlerMap | undefined;
  let visible: (() => Promise<void>) | undefined;
  return {
    async authorizeOperation(auth, operation, payload) {
      try {
        const r = factory(auth);
        const {store,request,now} = r;
        const i = auth.installationId;
        const apiId = 'apiId' in payload ? String(payload.apiId) : undefined;
        const consumerId = 'consumerId' in payload ? String(payload.consumerId) : undefined;
        const api = apiId && operation !== 'registerApi' ? await store.read<ApiRegistry>(KvsKeys.api(i,apiId)) : undefined;
        if (apiId && operation !== 'registerApi' && (!api || api.installationId !== i || api.apiId !== apiId)) reject('NOT_FOUND');
        let role: GovernanceRole = 'READER';
        const admin = async () => {
          const response = await request('jira','/rest/api/3/mypermissions?permissions=ADMINISTER');
          if (!response.ok) return false;
          const data = await response.json() as {permissions?: {ADMINISTER?: {havePermission?: boolean}}};
          return data.permissions?.ADMINISTER?.havePermission === true;
        };
        if (api?.ownerAccountId === auth.accountId) role = 'API_OWNER';
        else if (api?.maintainerAccountIds.includes(auth.accountId)) role = 'API_MAINTAINER';
        if (mutation.has(operation)) {
          if (operation === 'registerApi' || operation === 'seedDemo') {
            if (!(await admin())) reject('FORBIDDEN');
            role = 'ADMIN';
          } else if (role === 'READER') {
            const c = consumerId && apiId ? await store.read<RegisteredConsumer>(KvsKeys.consumer(i,apiId,consumerId)) : undefined;
            if (c?.ownerAccountId === auth.accountId && (operation === 'submitEvidence' || operation === 'acknowledgeDocChange')) role = 'CONSUMER_OWNER';
            else if (await admin()) role = 'ADMIN';
            else reject('FORBIDDEN');
          }
        }
        let siteBase: string | undefined;
        const readSpec = async (pageId: string): Promise<AvailableSpec> => {
          // Jira serverInfo supplies the trusted site base if Confluence omits _links.base.
          if (siteBase === undefined) {
            const response = await request('jira','/rest/api/3/serverInfo');
            if (response.ok) {
              const data = await response.json() as {baseUrl?: string};
              if (data.baseUrl?.startsWith('https://')) siteBase = data.baseUrl;
            }
          }
          const spec = await createConfluenceSpecReader(request,member2AdfFingerprintService,{},siteBase).fetchSpecPage(pageId);
          if (spec.availability !== 'AVAILABLE') return reject('SOURCE_UNAVAILABLE');
          return spec;
        };
        const readIssue = async (key: string): Promise<AvailableIssue> => {
          const issue = await createJiraIssueTransport(request,{},siteBase).fetchIssue(key);
          if (issue.availability !== 'AVAILABLE') return reject('SOURCE_UNAVAILABLE');
          return issue;
        };
        const owner = async (accountId: string): Promise<OwnerDirectoryEntry | undefined> => {
          const response = await request('jira',`/rest/api/3/user?accountId=${encodeURIComponent(accountId)}`);
          if (!response.ok) return undefined;
          const user = await response.json() as { accountId?: string; active?: boolean };
          return user.accountId === accountId && typeof user.active === 'boolean' ? {accountId, active: user.active} : undefined;
        };
        async function snapshot(a: ApiRegistry): Promise<ReadinessInput> {
          const spec = await readSpec(a.specPageId);
          const consumers = await store.scan<RegisteredConsumer>(KvsKeys.consumerPrefix(i,a.apiId));
          const issuesByConsumerId: Record<string,LiveJiraIssue> = Object.create(null);
          const latestEvidenceByConsumerId: Record<string,VerificationEvidence|null> = Object.create(null);
          const ownerDirectoryByAccountId: Record<string,OwnerDirectoryEntry|undefined> = Object.create(null);
          // Explicitly deny inaccessible sources before returning any registry metadata.
          for (let offset=0;offset<consumers.length;offset+=5) {
            await Promise.all(consumers.slice(offset,offset+5).map(async c => {
              if (c.installationId !== i || c.apiId !== a.apiId) reject('SOURCE_UNAVAILABLE');
              if (c.linkedIssueId) issuesByConsumerId[c.consumerId] = await readIssue(c.linkedIssueId);
              else if (c.linkedIssueKey) issuesByConsumerId[c.consumerId] = await readIssue(c.linkedIssueKey);
              if (c.latestEvidenceRevision) latestEvidenceByConsumerId[c.consumerId] =
                await store.read<VerificationEvidence>(KvsKeys.evidence(i,a.apiId,c.consumerId,c.latestEvidenceRevision)) ?? null;
              if (c.ownerAccountId) ownerDirectoryByAccountId[c.ownerAccountId] = await owner(c.ownerAccountId);
            }));
          }
          return { evaluatedAt:now(), api:a,spec,consumers,consumersComplete:true,issuesByConsumerId,latestEvidenceByConsumerId,
            ownerDirectoryByAccountId,discoveryCandidates:[],discoveryCandidatesComplete:true,telemetryAttestation:null,
            expectedAlgorithmVersion:FINGERPRINT_ALGORITHM_VERSION };
        }
        let current: ReadinessInput | undefined;
        let newSpec: AvailableSpec | undefined;
        let newIssue: AvailableIssue | undefined;
        const requireCurrent = () => current ?? reject('SOURCE_UNAVAILABLE');
        const audit = (a:ApiRegistry, action:AuditActionType, entityType:AuditEntityType, entityId:string, entityRevision:number, hashes?: {contractHash:string;fullDocumentHash:string}):AuditEvent => ({
          schemaVersion:SCHEMA_VERSION,installationId:i,apiId:a.apiId,eventId:randomUUID(),requestId:auth.requestId,
          action,outcome:'SUCCEEDED',entityType,entityId,entityRevision,actorAccountId:auth.accountId,
          occurredAt:now(),summary:action.replaceAll('_',' '),isSynthetic:a.isSynthetic,...(hashes ? {contractHash:hashes.contractHash,fullDocumentHash:hashes.fullDocumentHash}: {})
        });
        const commit = async (records: Write[], event: AuditEvent, guard: string) => store.write([...records,{key:KvsKeys.audit(i,event.apiId,event.eventId),value:event,create:true}],guard);
        const consumerFor = (id:string, expected:number) => {
          const c = requireCurrent().consumers.find(row=>row.consumerId===id) ?? reject('NOT_FOUND');
          if (c.revision!==expected) reject('CONFLICT_REVISION');
          return c;
        };
        const advance = async (c: RegisteredConsumer, updated: RegisteredConsumer, event: AuditEvent, evidence?: VerificationEvidence) => {
          const key = KvsKeys.consumer(i,c.apiId,c.consumerId);
          const guard = `inst:${i}:revision:${c.apiId}:${c.consumerId}:${updated.revision}`;
          await commit([{key:guard,value:{revision:updated.revision},create:true},{key,value:updated},
            ...(evidence ? [{key:KvsKeys.evidence(i,c.apiId,c.consumerId,evidence.revision),value:evidence,create:true}] : [])],event,guard);
        };
        const live = async () => {
          if (api) current = await snapshot(api);
          if (operation === 'registerApi' && 'specPageId' in payload) newSpec = await readSpec(String(payload.specPageId));
          if (operation === 'registerConsumer' && 'linkedIssueKey' in payload && payload.linkedIssueKey) newIssue = await readIssue(String(payload.linkedIssueKey));
        };
        visible = live;
        handlers = {
          async listApis(p) {
            const items: ResolverResultMap['listApis']['items'][number][] = [];
            const all = await store.scan<ApiRegistry>(KvsKeys.apiPrefix(i));
            for (const a of all) {
              if (a.installationId!==i || (a.isSynthetic && p.includeSynthetic===false)) continue;
              try {
                const input=await snapshot(a);
                const evaluation=evaluateApiReadiness(input);
                items.push({api:a,readinessSummary:{state:evaluation.state,blockerCount:evaluation.summary.blockerCount,
                  warningCount:evaluation.summary.warningCount,consumerCount:evaluation.summary.totalConsumers,evaluatedAt:evaluation.evaluatedAt}});
              } catch(e) { if (!(e instanceof Rejected && e.code==='SOURCE_UNAVAILABLE')) throw e; }
            }
            return paginate(items,p);
          },
          async getApiDetails() {
            const s=requireCurrent(); return {api:s.api,spec:s.spec,consumers:s.consumers,consumersComplete:true,readiness:evaluateApiReadiness(s),issuesByConsumerId:s.issuesByConsumerId,latestEvidenceByConsumerId:s.latestEvidenceByConsumerId};
          },
          async getApiReadiness() { return evaluateApiReadiness(requireCurrent()); },
          async registerApi(p) {
            const s=newSpec ?? reject('SOURCE_UNAVAILABLE'); const time=now();
            const a:ApiRegistry={schemaVersion:SCHEMA_VERSION,installationId:i,apiId:p.apiId,revision:1,name:p.name,
              versionLabel:p.versionLabel,...(p.description!==undefined?{description:p.description}:{}),lifecycleStatus:p.lifecycleStatus??'SUNSET_PENDING',
              ownerAccountId:auth.accountId,maintainerAccountIds:p.maintainerAccountIds??[],specPageId:s.pageId,specPageUrl:s.webUrl,
              sunsetDate:p.sunsetDate,sunsetDatePolicy:SUNSET_DATE_UTC_POLICY,telemetryEnabled:false,discoveryEnabled:false,
              isSynthetic:p.syntheticDemo===true,createdAt:time,createdBy:auth.accountId,updatedAt:time,updatedBy:auth.accountId};
            const event=audit(a,'API_REGISTERED','API',a.apiId,1); const key=KvsKeys.api(i,a.apiId);
            await commit([{key,value:a,create:true}],event,key); return {api:a,auditEvent:event};
          },
          async registerConsumer(p) {
            const a=requireCurrent().api; const time=now();
            if (p.ownerAccountId && !(await owner(p.ownerAccountId))?.active) reject('VALIDATION_ERROR');
            const c:RegisteredConsumer={schemaVersion:SCHEMA_VERSION,installationId:i,apiId:a.apiId,consumerId:p.consumerId,revision:1,
              name:p.name,teamName:p.teamName,criticality:p.criticality,ownerAccountId:p.ownerAccountId,
              linkedIssueId:newIssue?.issueId??null,linkedIssueKey:newIssue?.issueKey??null,latestEvidenceRevision:null,acknowledgedDocHash:null,
              isSynthetic:a.isSynthetic,createdAt:time,createdBy:auth.accountId,updatedAt:time,updatedBy:auth.accountId};
            const key=KvsKeys.consumer(i,a.apiId,c.consumerId); const event=audit(a,'CONSUMER_REGISTERED','CONSUMER',c.consumerId,1);
            await commit([{key,value:c,create:true}],event,key); return {consumer:c,auditEvent:event};
          },
          async submitEvidence(p) {
            const s=requireCurrent(); const c=consumerFor(p.consumerId,p.expectedConsumerRevision);
            if (p.artifactType==='SYNTHETIC_FIXTURE' && !s.api.isSynthetic) reject('VALIDATION_ERROR');
            const spec=s.spec.availability==='AVAILABLE'?s.spec:reject('SOURCE_UNAVAILABLE');
            const ticket=s.issuesByConsumerId[c.consumerId];
            if (!ticket || ticket.availability!=='AVAILABLE' || ticket.issueId!==c.linkedIssueId) return reject('SOURCE_UNAVAILABLE');
            const account=c.ownerAccountId ?? reject('VALIDATION_ERROR');
            if (!s.ownerDirectoryByAccountId[account]?.active) reject('VALIDATION_ERROR');
            const time=now(); const fp=spec.fingerprint;
            const evidence:VerificationEvidence={schemaVersion:SCHEMA_VERSION,installationId:i,apiId:s.api.apiId,consumerId:c.consumerId,
              revision:(c.latestEvidenceRevision??0)+1,linkedIssueId:ticket.issueId,linkedIssueKey:ticket.issueKey,ownerAccountId:account,
              specPageId:spec.pageId,contractHash:fp.contractHash,fullDocumentHash:fp.fullDocumentHash,algorithmVersion:fp.algorithmVersion,
              artifactType:p.artifactType,artifactUrl:p.artifactUrl,...(p.deploymentRevision!==undefined?{deploymentRevision:p.deploymentRevision}:{}),...(p.notes!==undefined?{notes:p.notes}:{}),
              outcome:p.outcome,attesterAccountId:auth.accountId,attestedAt:time,isSynthetic:s.api.isSynthetic,
              ...(c.latestEvidenceRevision ? {supersedesRevision:c.latestEvidenceRevision}: {})};
            const updated:RegisteredConsumer={...c,revision:c.revision+1,linkedIssueKey:ticket.issueKey,latestEvidenceRevision:evidence.revision,acknowledgedDocHash:null,
              updatedAt:time,updatedBy:auth.accountId};
            const event=audit(s.api,'EVIDENCE_SUBMITTED','EVIDENCE',c.consumerId,evidence.revision,fp);
            await advance(c,updated,event,evidence);
            return {consumer:updated,evidence,auditEvent:event,readiness:evaluateApiReadiness({...s,
              consumers:s.consumers.map(row=>row.consumerId===c.consumerId?updated:row),latestEvidenceByConsumerId:{...s.latestEvidenceByConsumerId,[c.consumerId]:evidence}})};
          },
          async acknowledgeDocChange(p) {
            const s=requireCurrent(); const c=consumerFor(p.consumerId,p.expectedConsumerRevision);
            const fp=s.spec.availability==='AVAILABLE'?s.spec.fingerprint:reject('SOURCE_UNAVAILABLE');
            const ev=s.latestEvidenceByConsumerId[c.consumerId];
            if (!ev || ev.contractHash!==fp.contractHash || ev.algorithmVersion!==fp.algorithmVersion ||
                ev.fullDocumentHash===fp.fullDocumentHash || p.acknowledgedDocHash!==fp.fullDocumentHash) reject('CONFLICT_REVISION');
            const updated:RegisteredConsumer={...c,revision:c.revision+1,acknowledgedDocHash:fp.fullDocumentHash,
              acknowledgedDocAt:now(),acknowledgedDocBy:auth.accountId,updatedAt:now(),updatedBy:auth.accountId};
            const event=audit(s.api,'DOC_CHANGE_ACKNOWLEDGED','CONSUMER',c.consumerId,updated.revision,fp);
            await advance(c,updated,event);
            return {consumer:updated,auditEvent:event,readiness:evaluateApiReadiness({...s,consumers:s.consumers.map(row=>row.consumerId===c.consumerId?updated:row)})};
          },
          async getAuditHistory(p) {
            const a=requireCurrent().api; const events=(await store.scan<AuditEvent>(KvsKeys.auditPrefix(i,a.apiId)))
              .filter(e=>e.installationId===i&&e.apiId===a.apiId).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)).slice(0,100);
            const page=paginate(events,p); return {apiId:a.apiId,events:page.items,pagination:page.pagination,displayLimit:100};
          },
          async seedDemo() { return {status:'PRECONDITION_FAILED',isSynthetic:true,checkpoints:[],error:{code:'NOT_IMPLEMENTED',message:'Automatic seeding is disabled; configure a synthetic example manually.',retryable:false},manualFallbackInstructions:manualSeed}; }
        };
        return {allowed:true,effectiveRole:role};
      } catch(e) { return {allowed:false,error:err(e instanceof Rejected?e.code:'UPSTREAM_ERROR')}; }
    },
    async checkSourceVisibility() {
      try { if (!visible) reject('FORBIDDEN'); await visible!(); return {visible:true}; }
      catch(e) {return {visible:false,error:err(e instanceof Rejected?e.code:'UPSTREAM_ERROR')};}
    },
    async executeOperation<K extends ResolverOperation>(_auth: AuthenticatedAuthContext,_role:GovernanceRole,op:K,p:PayloadFor<K>):Promise<GovernanceExecutionResult<ResolverResultMap[K]>> {
      try { if (!handlers) return reject('FORBIDDEN'); return {ok:true,data:await handlers[op](p)}; }
      catch(e) {return {ok:false,error:err(e instanceof Rejected?e.code:'UPSTREAM_ERROR')};}
    }
  };
}
