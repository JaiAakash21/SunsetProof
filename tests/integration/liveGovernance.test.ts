import { describe, expect, it } from 'vitest';
import { createLiveGovernancePort, GovernanceStore } from '../../src/resolvers/governance';
import { executeResolverPipeline } from '../../src/resolvers/pipeline';
import { AtlassianRequest } from '../../src/services';
import { ResolverOperation } from '@sunsetproof/contracts';

const context = (accountId:string)=> ({
  accountId,installContext:'ari:cloud:jira::site/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  installation:{ari:{installationId:'11111111-1111-4111-8111-111111111111',toString:()=> 'ari:cloud:ecosystem::installation/11111111-1111-4111-8111-111111111111'},
    contexts:[{cloudId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}]}
});
function fixture() {
  const records=new Map<string,unknown>();const guards=new Set<string>();
  const store: GovernanceStore={
    async read<T>(key:string){return records.get(key) as T|undefined;},
    async scan<T>(prefix:string){return [...records].filter(([key])=>key.startsWith(prefix)).map(([,v])=>v as T);},
    async write(rows,guard){if(guards.has(guard))throw new Error('Conflict in mock store'); guards.add(guard);rows.forEach(r=>records.set(r.key,r.value));}
  };
  let version=1,contract='GET /payments/v1',description='Overview one',deny=false;
  let status='done', issueKey='PAY-1', issueId='10001';
  const heading=(text:string)=>({type:'heading',attrs:{level:2},content:[{type:'text',text}]});
  const para=(text:string)=>({type:'paragraph',content:[{type:'text',text}]});
  const request=(who:string):AtlassianRequest=>async (product,path)=>{
    const json=(v:unknown)=>new Response(JSON.stringify(v),{status:200});
    if(product==='confluence')return json({id:'12345',title:'Synthetic Payment API',spaceId:'789',version:{number:version,createdAt:'2026-12-21T10:00:00.000Z'},_links:{webui:'/spaces/DEMO/pages/12345'},
      body:{atlas_doc_format:{value:JSON.stringify({type:'doc',version:1,content:[heading('Endpoints'),para(contract),heading('Overview'),para(description)]})}}});
    if(path.includes('serverInfo'))return json({baseUrl:'https://test.atlassian.net'});
    if(path.includes('mypermissions'))return json({permissions:{ADMINISTER:{havePermission:who==='admin-user'}}});
    if(path.includes('/user?'))return json({accountId:new URL(path,'https://test.atlassian.net').searchParams.get('accountId'),active:true});
    if(path.includes('/issue/')) {
      if(deny||who==='restricted-user')return new Response(null,{status:403});
      return json({id:issueId,key:issueKey,self:'https://api.atlassian.com/ex/jira/test/rest/api/3/issue/10001',fields:{summary:'Synthetic migration',status:{name:status,statusCategory:{key:status}},assignee:{accountId:'owner-user',active:true},updated:'2026-12-21T10:00:00.000Z'}});
    }
    throw Error('Unexpected request');
  };
  const call=<K extends ResolverOperation>(op:K,payload:unknown,who='admin-user')=>executeResolverPipeline(op,{payload,context:context(who)},
    {identityOptions:{readAppContext:()=>null}, governance:createLiveGovernancePort(()=>({store,request:request(who),now:()=> '2026-12-21T10:00:00.000Z'}))});
  const apiId='payments-v1';const consumerId='mobile-app';
  const registration={apiId,name:'Payments v1',versionLabel:'v1',specPageId:'12345',sunsetDate:'2027-02-01',syntheticDemo:true};
  const consumer={apiId,consumerId,name:'Mobile',teamName:'Mobile team',criticality:'MANDATORY',ownerAccountId:'owner-user',linkedIssueKey:'PAY-1'};
  const evidence={apiId,consumerId,expectedConsumerRevision:1,artifactType:'SYNTHETIC_FIXTURE',artifactUrl:'https://example.com/synthetic-test',outcome:'PASSED'};
  async function setup(){expect((await call('registerApi',registration)).ok).toBe(true);expect((await call('registerConsumer',consumer)).ok).toBe(true);}
  return {call,setup,registration,consumer,evidence,apiId,consumerId,records,
    changeContract:()=>{contract='POST /payments/v2';version++;},changeDocs:()=>{description='Overview two';version++;},
    deny:()=>{deny=true;},reopen:()=>{status='indeterminate';},
    moveIssue:()=>{issueKey='MOVED-1';},returnDifferentIssue:()=>{issueId='90001';}};
}
describe('Integrated Forge resolver flow (mocked tenant and atomic store)',()=>{
  it('registers, evaluates, attests, invalidates on contract drift, re-attests, and returns audit history',async()=>{
    const f=fixture();await f.setup();
    const before=await f.call('getApiReadiness',{apiId:f.apiId});
    expect(before.ok&&before.data.state).toBe('BLOCKED');
    const details=await f.call('getApiDetails',{apiId:f.apiId});
    expect(details.ok&&details.data.issuesByConsumerId?.[f.consumerId]).toMatchObject({webUrl:'https://test.atlassian.net/browse/PAY-1'});
    const attested=await f.call('submitEvidence',f.evidence,'owner-user');
    expect(attested.ok&&attested.data.evidence.attesterAccountId).toBe('owner-user');
    expect(attested.ok&&attested.data.readiness.state).toBe('REGISTRY_COMPLETE');
    f.changeContract();
    const stale=await f.call('getApiReadiness',{apiId:f.apiId});
    expect(stale.ok&&stale.data.consumerEvaluations[0]?.evidenceStatus).toBe('STALE_CONTRACT_CHANGED');
    const renewed=await f.call('submitEvidence',{...f.evidence,expectedConsumerRevision:2},'owner-user');
    expect(renewed.ok&&renewed.data.readiness.state).toBe('REGISTRY_COMPLETE');
    expect(renewed.ok&&renewed.data.evidence.revision).toBe(2);
    const audit=await f.call('getAuditHistory',{apiId:f.apiId});
    expect(audit.ok&&audit.data.events.length).toBe(4);
    f.reopen();const reopened=await f.call('getApiReadiness',{apiId:f.apiId});
    expect(reopened.ok&&reopened.data.state).toBe('BLOCKED');
  });
  it('requires re-attestation after a Jira key change and keeps the issue ID binding',async()=>{
    const f=fixture();
    await f.setup();
    expect((await f.call('submitEvidence',f.evidence,'owner-user')).ok).toBe(true);
    f.moveIssue();
    const moved=await f.call('getApiReadiness',{apiId:f.apiId});
    expect(moved.ok&&moved.data.state).toBe('BLOCKED');
    expect(moved.ok&&moved.data.consumerEvaluations[0]?.evidenceStatus).toBe('BINDING_MISMATCH');
    const rebound=await f.call('submitEvidence',{...f.evidence,expectedConsumerRevision:2},'owner-user');
    expect(rebound.ok&&rebound.data.consumer.linkedIssueKey).toBe('MOVED-1');
    expect(rebound.ok&&rebound.data.evidence.linkedIssueKey).toBe('MOVED-1');
    expect(rebound.ok&&rebound.data.readiness.state).toBe('REGISTRY_COMPLETE');
    f.returnDifferentIssue();
    const before=f.records.size;
    const rejected=await f.call('submitEvidence',{...f.evidence,expectedConsumerRevision:3},'owner-user');
    expect(rejected.ok).toBe(false);
    expect(f.records.size).toBe(before);
  });
  it('requires doc-only acknowledgment bound to the current full-document hash',async()=>{
    const f=fixture();await f.setup();expect((await f.call('submitEvidence',f.evidence,'owner-user')).ok).toBe(true);
    f.changeDocs();
    const changed=await f.call('getApiReadiness',{apiId:f.apiId});
    expect(changed.ok&&changed.data.consumerEvaluations[0]?.evidenceStatus).toBe('REVIEW_REQUIRED_DOC_CHANGED');
    if(!changed.ok)throw Error('Unexpected failure');
    const acknowledged=await f.call('acknowledgeDocChange',{apiId:f.apiId,consumerId:f.consumerId,expectedConsumerRevision:2,acknowledgedDocHash:changed.data.specFullDocumentHash},'owner-user');
    expect(acknowledged.ok&&acknowledged.data.readiness.state).toBe('REGISTRY_COMPLETE');
  });
  it('fails closed for an inaccessible issue and omits hidden records from list',async()=>{
    const f=fixture();await f.setup();
    const list=await f.call('listApis',{},'restricted-user');expect(list.ok&&list.data.items).toEqual([]);
    const detail=await f.call('getApiDetails',{apiId:f.apiId},'restricted-user');expect(detail.ok).toBe(false);
    const audit=await f.call('getAuditHistory',{apiId:f.apiId},'restricted-user');expect(audit.ok).toBe(false);
    const before=f.records.size;
    f.deny();const submit=await f.call('submitEvidence',f.evidence,'owner-user');expect(submit.ok).toBe(false);
    expect(f.records.size).toBe(before);
  });
  it('rejects non-admin registration and unassigned evidence writers',async()=>{
    const f=fixture();const denied=await f.call('registerApi',f.registration,'reader-user');expect(denied.ok).toBe(false);
    await f.setup(); const evidence=await f.call('submitEvidence',f.evidence,'reader-user');expect(evidence.ok).toBe(false);
  });
  it('permits only one same-base writer in the mock guard implementation',async()=>{
    const f=fixture();await f.setup();
    const results=await Promise.all([f.call('submitEvidence',f.evidence,'owner-user'),f.call('submitEvidence',f.evidence,'owner-user')]);
    expect(results.filter(r=>r.ok)).toHaveLength(1);
    const audit=await f.call('getAuditHistory',{apiId:f.apiId});expect(audit.ok&&audit.data.events.length).toBe(3);
  });
  it('explicitly reports that automatic demo seeding is not available',async()=>{
    const f=fixture();const seed=await f.call('seedDemo',{confirmSyntheticSeed:true});
    expect(seed.ok&&seed.data.status).toBe('PRECONDITION_FAILED');
  });
});
