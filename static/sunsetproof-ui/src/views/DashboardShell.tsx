import { FormEvent, useEffect, useState } from 'react';
import { view } from '@forge/bridge';
import {
  ApiListItem, AuditEvent, GetApiDetailsData, RegisteredConsumer, ResolverOperation,
  ResolverResultMap, SAFETY_DISCLAIMER, MANUAL_REGISTRY_COVERAGE_CAVEAT,
  EvidenceArtifactType, EvidenceVerificationOutcome, ConsumerCriticality
} from '@sunsetproof/contracts';
import { invokeResolver, PayloadFor } from '../api/bridgeClient';
import { ReadinessBadge } from '../components/ReadinessBadge';
import { ShieldIcon, GridIcon, ListIcon } from '../components/Icons';
import '../styles/app.css';

type Page = 'registry' | 'detail' | 'register' | 'consumer' | 'evidence' | 'audit';
const label=(s:string)=>s.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
const field=(data:FormData,k:string)=>String(data.get(k)??'').trim();
function Field({name,title,type='text',placeholder,required=true,defaultValue}:{
  name:string;title:string;type?:string;placeholder?:string;required?:boolean;defaultValue?:string
}) {
  return <label className="form-field"><span className="form-label">{title}</span>
    <input className="input" name={name} type={type} placeholder={placeholder} required={required} defaultValue={defaultValue}/></label>;
}
export function DashboardShell() {
  const [page,setPage]=useState<Page>('registry');
  const [items,setItems]=useState<readonly ApiListItem[]>([]);
  const [next,setNext]=useState<string|null>(null);
  const [details,setDetails]=useState<GetApiDetailsData|null>(null);
  const [consumer,setConsumer]=useState<RegisteredConsumer|null>(null);
  const [audit,setAudit]=useState<readonly AuditEvent[]>([]);
  const [auditNext,setAuditNext]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [self,setSelf]=useState('');
  const [search,setSearch]=useState('');
  async function call<K extends ResolverOperation>(op:K,p:PayloadFor<K>):Promise<ResolverResultMap[K]> {
    const result=await invokeResolver<K>(op,p);
    if (!result.ok) throw new Error(`${label(result.error.code)}: ${result.error.message}`);
    return result.data;
  }
  async function run(task:()=>Promise<void>) {
    setBusy(true);setError('');setNotice('');
    try {await task();} catch(e) {setError(e instanceof Error?e.message:'Request failed. Please refresh.');}
    finally {setBusy(false);}
  }
  async function list(cursor?:string) {
    const data=await call('listApis',{limit:25,includeSynthetic:true,...(cursor?{cursor}:{})});
    setItems(prev=>cursor?[...prev,...data.items]:data.items);setNext(data.pagination.nextCursor);setPage('registry');
  }
  async function open(apiId:string) {
    setDetails(null);
    const data=await call('getApiDetails',{apiId});
    setDetails(data);setPage('detail');
  }
  async function history(cursor?:string) {
    if(!details)return;
    const data=await call('getAuditHistory',{apiId:details.api.apiId,limit:25,...(cursor?{cursor}:{})});
    setAudit(prev=>cursor?[...prev,...data.events]:data.events);setAuditNext(data.pagination.nextCursor);setPage('audit');
  }
  useEffect(()=>{
    void run(()=>list());
    void view.getContext().then(c=>setSelf(c.accountId??'')).catch(()=>{});
  },[]);
  function submit(e:FormEvent<HTMLFormElement>,fn:(d:FormData)=>Promise<void>) {
    e.preventDefault();const data=new FormData(e.currentTarget);void run(()=>fn(data));
  }
  const readiness=details?.readiness;
  const filtered=items.filter(({api})=>`${api.name} ${api.versionLabel} ${api.apiId}`.toLowerCase().includes(search.toLowerCase()));
  const selected=details?.api.apiId;
  function refresh() { void run(()=>page==='registry'||!selected?list():open(selected)); }
  return <div className="workspace-shell">
    <aside className="sidebar-rail"><div className="sp-brand"><span className="brand-mark"><ShieldIcon size={23}/></span><div><strong>SunsetProof</strong><small>API retirement intelligence</small></div></div>
      <nav className="sp-nav" aria-label="Workspace navigation">
        <button className={'sp-nav-btn '+(page==='registry'?'active':'')} disabled={busy} onClick={()=>void run(()=>list())}><GridIcon/> API registry</button>
        <button className={'sp-nav-btn '+(page==='register'?'active':'')} disabled={busy} onClick={()=>{setError('');setPage('register');}}><ListIcon/> Register API</button>
        {selected&&<button className="sp-nav-btn" disabled={busy} onClick={()=>void run(()=>open(selected))}><ShieldIcon/> Current API</button>}
      </nav><div className="sp-sidebar-note">Jira + Confluence<br/>Permission-scoped evidence</div>
    </aside>
    <div className="workspace-column"><header className="topbar"><div className="topbar-left"><strong className="topbar-mobile-brand">SunsetProof</strong><span className="topbar-section">Software teams / Retirement governance</span></div><button className="btn" disabled={busy} onClick={refresh}>{busy?'Working…':'Refresh live context'}</button></header>
      <div className="mode-banner mode-banner--live"><div className="mode-banner-inner"><span className="mode-banner-text"><ShieldIcon/> Live Forge workspace</span><span>Manual registry · No telemetry</span></div></div>
      <main className="app-main" aria-busy={busy}>
      {error&&<div className="sp-alert" role="alert">{error}</div>}
      {notice&&<div className="sp-notice" role="status">{notice}</div>}
      {busy&&<p role="status" className="sp-loading">Checking the latest authorized data…</p>}
      {page==='registry'&&<><div className="page-header"><div><h1 className="page-title">API retirement registry</h1><p>Track consumer migrations and verification against the current API contract.</p></div><button className="btn btn-primary" disabled={busy} onClick={()=>setPage('register')}>+ Register API</button></div>
        <div className="ledger-band"><div className="ledger-cell"><div className="kpi-label">Visible APIs</div><div className="kpi-value">{items.length}</div></div><div className="ledger-cell"><div className="kpi-label">Blocked</div><div className="kpi-value kpi-value--danger">{items.filter(x=>x.readinessSummary?.state==='BLOCKED').length}</div></div><div className="ledger-cell"><div className="kpi-label">Registry complete</div><div className="kpi-value kpi-value--success">{items.filter(x=>x.readinessSummary?.state==='REGISTRY_COMPLETE').length}</div></div></div>
        <section className="sp-panel"><div className="sp-section-heading"><h2>Accessible registry</h2><input className="input input--search" aria-label="Search visible APIs" placeholder="Search APIs" value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <div className="sp-table"><table className="data-table"><thead><tr><th>API / Version</th><th>Sunset (UTC)</th><th>Consumers</th><th>Readiness</th><th></th></tr></thead><tbody>{filtered.map(({api,readinessSummary:s})=><tr key={api.apiId}><td><strong>{api.name}</strong><div className="cell-sub">{api.versionLabel}{api.isSynthetic?' · Synthetic':''}</div></td><td>{api.sunsetDate}</td><td>{s?.consumerCount??'—'}</td><td>{s?<ReadinessBadge state={s.state}/>:'Not evaluated'}</td><td><button className="btn btn-sm" disabled={busy} onClick={()=>void run(()=>open(api.apiId))}>Open</button></td></tr>)}</tbody></table></div>
        {!filtered.length&&!busy&&<p className="sp-empty">{search?'No matching APIs.':'No accessible APIs. A Jira administrator can register an API with its Confluence page ID.'}</p>}{next&&<button className="btn" disabled={busy} onClick={()=>void run(()=>list(next))}>Load more</button>}</section></>}
      {page==='register'&&<><div className="page-header"><div><h1 className="page-title">Register API</h1><p>Jira administrator access and a readable Confluence specification are required.</p></div></div>
        <form className="sp-panel form-layout" onSubmit={e=>submit(e,async d=>{const data=await call('registerApi',{apiId:field(d,'id'),name:field(d,'name'),versionLabel:field(d,'version'),specPageId:field(d,'spec'),sunsetDate:field(d,'date'),syntheticDemo:d.get('synthetic')==='on',...(field(d,'description')?{description:field(d,'description')}:{})});await list();setNotice(`Registered ${data.api.name}. Refresh if it has not appeared yet.`);})}>
          <div className="form-grid"><Field name="id" title="API ID" placeholder="payments-v1"/><Field name="name" title="API name" placeholder="Payments API"/><Field name="version" title="Version" placeholder="v1"/><Field name="spec" title="Confluence page ID" placeholder="Numeric page ID"/><Field name="date" title="Sunset date (UTC)" type="date"/><Field name="description" title="Description" required={false}/><label className="checkbox-row"><input type="checkbox" name="synthetic"/> Mark as synthetic demo data</label></div>
          <div className="form-actions"><button className="btn" type="button" onClick={()=>setPage('registry')}>Cancel</button><button className="btn btn-primary" disabled={busy}>Register API</button></div>
        </form></>}
      {page==='detail'&&details&&readiness&&<><div className="page-header"><div><button className="sp-back" onClick={()=>void run(()=>list())} disabled={busy}>← API registry</button><h1 className="page-title">{details.api.name} <span className="sp-version">{details.api.versionLabel}{details.api.isSynthetic?' · Synthetic demo':''}</span></h1><p>Sunset {details.api.sunsetDate} UTC · Evaluated {new Date(readiness.evaluatedAt).toLocaleString()}</p><ReadinessBadge state={readiness.state}/></div><div className="sp-actions"><button className="btn" disabled={busy} onClick={()=>void run(()=>history())}>Audit history</button><button className="btn btn-primary" disabled={busy} onClick={()=>setPage('consumer')}>+ Register consumer</button></div></div>
        <div className="ledger-band"><div className="ledger-cell"><div className="kpi-label">Registered consumers</div><div className="kpi-value">{readiness.summary.totalConsumers}</div></div><div className="ledger-cell"><div className="kpi-label">Verified</div><div className="kpi-value kpi-value--success">{readiness.summary.passedConsumers}</div></div><div className="ledger-cell"><div className="kpi-label">Blockers</div><div className="kpi-value kpi-value--danger">{readiness.summary.blockerCount}</div></div></div>
        <section className="sp-panel"><div className="sp-section-heading"><h2>Current specification</h2>{details.spec.availability==='AVAILABLE'&&<a href={details.spec.webUrl} target="_blank" rel="noreferrer">Open in Confluence ↗</a>}</div>
        {details.spec.availability==='AVAILABLE'&&<><p><strong>{details.spec.title}</strong> · Page version {details.spec.versionNumber}</p><div className="hash-compare-grid"><div className="hash-box"><div className="hash-box-label">Contract fingerprint</div><code className="hash-value">{details.spec.fingerprint.contractHash}</code></div><div className="hash-box"><div className="hash-box-label">Full document fingerprint</div><code className="hash-value">{details.spec.fingerprint.fullDocumentHash}</code></div></div></>}</section>
        <section className="sp-panel"><h2>Readiness findings</h2>{readiness.blockers.length===0&&readiness.warnings.length===0&&<p>No current findings.</p>}<ul className="findings-list">{readiness.blockers.map((b,i)=><li key={i} className="finding-item finding-item--blocker"><strong>{label(b.code)}</strong><div>{b.message}</div></li>)}{readiness.warnings.map((w,i)=><li key={i} className="finding-item finding-item--warning"><strong>{label(w.code)}</strong><div>{w.message}</div></li>)}</ul><p className="inline-note">{readiness.coverageCaveat}</p></section>
        <section className="sp-panel"><h2>Consumer migrations</h2><div className="sp-table"><table className="data-table"><thead><tr><th>Consumer</th><th>Jira issue</th><th>Evidence</th><th>Actions</th></tr></thead><tbody>{details.consumers.map(c=>{const evaluation=readiness.consumerEvaluations.find(e=>e.consumerId===c.consumerId);const ev=details.latestEvidenceByConsumerId?.[c.consumerId];const issue=details.issuesByConsumerId?.[c.consumerId];return <tr key={c.consumerId}><td><strong>{c.name}</strong><div className="cell-sub">{c.teamName} · {label(c.criticality)}</div></td><td>{issue?.availability==='AVAILABLE'?<><a href={issue.webUrl} target="_blank" rel="noreferrer">{issue.issueKey} ↗</a><div className="cell-sub">{issue.statusName}</div></>:c.linkedIssueKey??'Not linked'}</td><td>{label(evaluation?.evidenceStatus??'UNVERIFIED_UNAVAILABLE')}<div className="cell-sub">Evidence revision {c.latestEvidenceRevision??'—'}</div>{ev&&<><a href={ev.artifactUrl} target="_blank" rel="noreferrer">{label(ev.artifactType)} ↗</a><div className="cell-sub">Attested {new Date(ev.attestedAt).toLocaleString()} · {label(ev.outcome)}</div><div className="cell-sub sp-wrap">Contract {ev.contractHash.slice(0,12)}…</div></>}</td><td><div className="sp-actions"><button className="btn btn-sm" disabled={busy} onClick={()=>{setConsumer(c);setPage('evidence');}}>Submit evidence</button>{evaluation?.evidenceStatus==='REVIEW_REQUIRED_DOC_CHANGED'&&readiness.specFullDocumentHash&&<button className="btn btn-sm" disabled={busy} onClick={()=>void run(async()=>{await call('acknowledgeDocChange',{apiId:c.apiId,consumerId:c.consumerId,expectedConsumerRevision:c.revision,acknowledgedDocHash:readiness.specFullDocumentHash!});await open(c.apiId);setNotice('Document change acknowledged.');})}>Acknowledge docs</button>}</div></td></tr>})}</tbody></table></div>{!details.consumers.length&&<p className="sp-empty">Register at least one consumer to begin collecting migration evidence.</p>}</section></>}
      {page==='consumer'&&details&&<><h1 className="page-title">Register consumer</h1><p>{details.api.name} · Link a Jira migration issue and accountable owner.</p>
        <form className="sp-panel form-layout" onSubmit={e=>submit(e,async d=>{await call('registerConsumer',{apiId:details.api.apiId,consumerId:field(d,'id'),name:field(d,'name'),teamName:field(d,'team'),criticality:field(d,'criticality') as ConsumerCriticality,ownerAccountId:field(d,'owner')||null,linkedIssueKey:field(d,'issue').toUpperCase()||null});await open(details.api.apiId);setNotice('Consumer registered. Refresh if the latest record is not visible yet.');})}><div className="form-grid"><Field name="id" title="Consumer ID" placeholder="checkout-web"/><Field name="name" title="Consumer name"/><Field name="team" title="Team"/><label className="form-field"><span className="form-label">Criticality</span><select className="input" name="criticality"><option value="MANDATORY">Mandatory</option><option value="ADVISORY">Advisory</option></select></label><Field name="issue" title="Jira issue key" placeholder="PAY-12"/><Field name="owner" title="Owner Atlassian account ID" defaultValue={self}/></div><div className="form-actions"><button className="btn" type="button" onClick={()=>setPage('detail')}>Cancel</button><button className="btn btn-primary" disabled={busy}>Register consumer</button></div></form></>}
      {page==='evidence'&&details&&consumer&&<><h1 className="page-title">Submit verification evidence</h1><p>{consumer.name} · {details.api.name}</p><form className="sp-panel form-layout" onSubmit={e=>submit(e,async d=>{await call('submitEvidence',{apiId:consumer.apiId,consumerId:consumer.consumerId,expectedConsumerRevision:consumer.revision,artifactType:field(d,'artifact') as EvidenceArtifactType,artifactUrl:field(d,'url'),outcome:field(d,'outcome') as EvidenceVerificationOutcome,...(field(d,'notes')?{notes:field(d,'notes')}:{})});await open(consumer.apiId);setNotice('Evidence revision submitted against the server-computed live fingerprint.');})}><p className="inline-note">Attestation binds to the current Confluence contract and linked Jira issue. External artifacts are attested by the submitter, not independently verified by SunsetProof.</p><div className="form-grid"><label className="form-field"><span className="form-label">Artifact type</span><select className="input" name="artifact">{['PR_LINK','CI_RUN','INTEGRATION_TEST_LOG','RELEASE_NOTES','DEPRECATION_SIGNOFF',...(details.api.isSynthetic?['SYNTHETIC_FIXTURE']:[])].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label><Field name="url" title="HTTPS artifact URL" type="url"/><label className="form-field"><span className="form-label">Attestation outcome</span><select className="input" name="outcome"><option value="PASSED">Passed</option><option value="FAILED">Failed</option></select></label><Field name="notes" title="Notes" required={false}/></div><div className="form-actions"><button className="btn" type="button" onClick={()=>setPage('detail')}>Cancel</button><button className="btn btn-primary" disabled={busy}>Submit evidence</button></div></form></>}
      {page==='audit'&&details&&<><div className="page-header"><div><button className="sp-back" disabled={busy} onClick={()=>void run(()=>open(details.api.apiId))}>← API details</button><h1 className="page-title">Audit history</h1><p>{details.api.name} · Last 100 visible events</p></div></div><section className="sp-panel"><div className="sp-table"><table className="data-table"><thead><tr><th>Action</th><th>Entity / Revision</th><th>Actor</th><th>UTC timestamp</th></tr></thead><tbody>{audit.map(e=><tr key={e.eventId}><td>{label(e.action)}</td><td>{e.entityId} / {e.entityRevision}{e.contractHash&&<div className="cell-sub sp-wrap">Contract {e.contractHash.slice(0,12)}…</div>}</td><td className="sp-wrap">{e.actorAccountId}</td><td>{e.occurredAt}</td></tr>)}</tbody></table></div>{!audit.length&&<p>No visible audit events.</p>}{auditNext&&<button className="btn" disabled={busy} onClick={()=>void run(()=>history(auditNext))}>Load more</button>}</section></>}
      </main><footer className="app-footer"><div className="footer-inner"><span>{SAFETY_DISCLAIMER}</span><span>{MANUAL_REGISTRY_COVERAGE_CAVEAT}</span></div></footer>
    </div></div>;
}
