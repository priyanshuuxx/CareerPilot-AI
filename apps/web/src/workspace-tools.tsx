import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Card, Stack } from './ui-primitives';
import { motion } from 'framer-motion';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

export type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type Action = (action: () => Promise<void>) => Promise<void>;
type Controls = { api: Api; perform: Action; busy: boolean };

export function ApprovalPolicy({ api, perform, busy }: Controls) {
  const [policy, setPolicy] = useState<{ autoApprove: boolean; allowedChannels: string[] }>();
  const [saved, setSaved] = useState(false);
  return <section className="evidence-card" aria-labelledby="approval-policy-heading">
    <h2 id="approval-policy-heading">Application approval policy</h2>
    {!policy ? <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
      setPolicy(await api('/automation-policy'));
    })}>Load approval settings</button> : <form className="form" onSubmit={event => {
      const values = formValues(event);
      const channel = String(values.channel);
      void perform(async () => {
        setSaved(false);
        setPolicy(await api('/automation-policy', 'PATCH', { autoApprove: channel !== 'manual',
          allowedChannels: channel === 'manual' ? [] : [channel] }));
        setSaved(true);
      });
    }}>
      <label>Draft approval <select key={`${policy.autoApprove}-${policy.allowedChannels.join(',')}`} name="channel"
        defaultValue={policy.autoApprove ? policy.allowedChannels[0] ?? 'gmail' : 'manual'}>
        <option value="manual">Review each draft</option>
        <option value="gmail">Automatically approve standard drafts for Gmail</option>
        <option value="browser_handoff">Automatically approve standard drafts for browser handoff</option>
      </select></label>
      <p>Custom answers still require review. Sending and submission each require your action.</p>
      <button className="secondary" disabled={busy}>Save approval settings</button>
      {saved && <p role="status">Approval settings saved.</p>}
    </form>}
  </section>;
}
export type Listing = { id: string; title: string; company: string; url?: string };
type Decision = { id: string; step: string; outcome: string; createdAt: string; durationMs?: number; model?: string;
  inputTokens?: number; outputTokens?: number; detail: unknown; job?: { title: string; company: string } };
type Contact = { id: string; name: string; company: string; role: string; email: string; source: string; sourceUrl?: string; evidence: string; notes: string };
type CompanyCheck = { id: string; status: string; source: string; sourceUrl?: string; evidence: {
  limitation: string; searchedName: string; searchedLei?: string; namesDiffer?: boolean;
  candidates: { lei: string; name: string; country: string; entityStatus: string; registrationStatus: string; url: string }[];
}; createdAt: string };

export function label(value: string) {
  return value.replace(/_/g, ' ').replace(/^./, first => first.toUpperCase());
}

function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export function Recruiters({ jobs, api, perform, busy, recruitmentPages }: Controls & { jobs: Listing[]; recruitmentPages?: boolean }) {
  const [contacts, setContacts] = useState<Contact[]>();
  const [filter, setFilter] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const reload = async () => setContacts(await api<Contact[]>('/recruiters'));
  useEffect(() => { void reload().catch(failure => setError(String(failure.message))); }, [api]);
  const visible = contacts?.filter(contact => `${contact.company} ${contact.email} ${contact.name}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <>
    {error && <p role="alert" className="error">{error}</p>}
    {message && <p role="status" className="notice">{message}</p>}
    <form className="form" onSubmit={event => {
      const form = event.currentTarget;
      const input = formValues(event);
      void perform(async () => {
        await api('/recruiters', 'POST', { ...input, sourceUrl: input.sourceUrl || undefined });
        form.reset();
        await reload();
        setMessage('Contact saved with candidate-provided provenance.');
      });
    }}>
      <h2>Add a recruitment contact</h2>
      <div className="formGrid">
        <label>Email<input name="email" type="email" required /></label>
        <label>Company<input name="company" required maxLength={160} /></label>
        <label>Name<input name="name" maxLength={120} /></label>
        <label>Recruiting role<input name="role" maxLength={120} /></label>
        <label>Source URL<input name="sourceUrl" type="url" placeholder="https://" /></label>
        <label>Source description<input name="evidence" required minLength={3} maxLength={500} /></label>
      </div>
      <button className="primary" disabled={busy}>Save contact</button>
    </form>
    {jobs.length > 0 && <form className="form" onSubmit={event => {
      const { jobId, url } = formValues(event);
      void perform(async () => {
        const result = await api<{ found: number; created: number }>(`/jobs/${jobId}/recruiters${url ? '/official' : ''}`, 'POST', url ? { url } : undefined);
        await reload();
        setMessage(`${result.found} published addresses found, ${result.created} added. Addresses require review.`);
      });
    }}>
      <label>Listing to inspect<select name="jobId">{jobs.map(job => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}</select></label>
      {recruitmentPages && <label>Approved recruitment source URL (optional)<input name="url" type="url" maxLength={2000} /></label>}
      <button className="secondary" disabled={busy}>Find published addresses</button>
    </form>}
    <label className="search">Search contacts<input value={filter} onChange={event => setFilter(event.target.value)} /></label>
    {!contacts ? <p role="status">Loading contacts…</p> : !visible?.length && <p role="status">No matching contacts.</p>}
    {visible?.map(contact => <article className="form" key={contact.id}>
      <h3>{contact.name || contact.email} · {contact.company}</h3>
      <p>{contact.email} · {label(contact.source)} · Verification pending</p>
      <blockquote>{contact.evidence}</blockquote>
      {contact.sourceUrl && <a href={contact.sourceUrl} target="_blank" rel="noreferrer">Open contact source</a>}
      <form onSubmit={event => {
        const values = formValues(event);
        void perform(async () => { await api(`/recruiters/${contact.id}`, 'PATCH', values); await reload(); setMessage('Contact updated.'); });
      }}>
        <label>Contact name<input name="name" defaultValue={contact.name} maxLength={120} /></label>
        <label>Contact role<input name="role" defaultValue={contact.role} maxLength={120} /></label>
        <label>Contact notes<textarea name="notes" defaultValue={contact.notes} maxLength={2000} /></label>
        <div className="actionRow"><button className="secondary" disabled={busy}>Update contact</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => {
            if (window.confirm('Remove this contact from your directory?')) void perform(async () => { await api(`/recruiters/${contact.id}`, 'DELETE'); await reload(); });
          }}>Remove contact</button></div>
      </form>
    </article>)}
  </>;
}

function CompanyPanel({ job, api, perform, busy }: Controls & { job: Listing }) {
  const [checks, setChecks] = useState<CompanyCheck[]>();
  const [error, setError] = useState('');
  const reload = async () => setChecks(await api<CompanyCheck[]>(`/jobs/${job.id}/company`));
  useEffect(() => { void reload().catch(failure => setError(String(failure.message))); }, [api, job.id]);
  return <section className="form">
    <h2>{job.company}</h2>
    <p>Check the legal entity independently. Registry records cannot establish who controls the listing or recruiter address.</p>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={event => {
      const data = formValues(event);
      void perform(async () => { await api(`/jobs/${job.id}/company`, 'POST', { ...data, lei: data.lei || undefined }); await reload(); });
    }}>
      <label>Exact legal name<input name="legalName" required maxLength={160} minLength={2} defaultValue={job.company} /></label>
      <label>Known LEI (optional)<input name="lei" minLength={20} maxLength={20} pattern="[A-Za-z0-9]{20}" /></label>
      <button className="primary" disabled={busy}>Check company registry</button>
    </form>
    {checks?.map(check => <article className="evidence-card" key={check.id}>
      <h3>{label(check.status)} · {check.source}</h3>
      <p>{check.evidence.searchedName}{check.evidence.searchedLei && ` · ${check.evidence.searchedLei}`} · {new Date(check.createdAt).toLocaleString()}</p>
      {check.evidence.namesDiffer && <p>The searched legal name differs from the listing company name.</p>}
      <p>{check.evidence.limitation}</p>
      {check.sourceUrl && <a href={check.sourceUrl} target="_blank" rel="noreferrer">Registry search evidence</a>}
      <ul>{check.evidence.candidates.map(candidate => <li key={candidate.lei}>
        <a href={candidate.url} target="_blank" rel="noreferrer">{candidate.name} · {candidate.lei}</a>
        {' · '}{candidate.country} {candidate.entityStatus} {candidate.registrationStatus}
      </li>)}</ul>
    </article>)}
  </section>;
}

export function CompanyIntelligence({ jobs, ...controls }: Controls & { jobs: Listing[] }) {
  const [selected, setSelected] = useState('');
  const job = jobs.find(entry => entry.id === selected) ?? jobs[0];
  if (!job) return <div className="empty" role="status">Import a listing to check its company.</div>;
  return <>
    <label className="search">Company listing<select value={job.id} onChange={event => setSelected(event.target.value)}>
      {jobs.map(item => <option key={item.id} value={item.id}>{item.company} · {item.title}</option>)}
    </select></label>
    <CompanyPanel key={job.id} job={job} {...controls} />
  </>;
}

function EventCard({ event }: { event: Decision }) {
  return <details className="evidence-card">
    <summary>{label(event.step)} · {label(event.outcome)} {event.job && `· ${event.job.title}`}</summary>
    <p>{new Date(event.createdAt).toLocaleString()} {event.durationMs !== null && event.durationMs !== undefined && `· ${event.durationMs} ms`}</p>
    {event.model && <p>Model {event.model} · {event.inputTokens ?? 'unknown'} input tokens · {event.outputTokens ?? 'unknown'} output tokens</p>}
    <pre className="preserve">{JSON.stringify(event.detail, null, 2)}</pre>
  </details>;
}

type ExecutionSummary = { id: string; agent: string; action: string; status: string; startedAt: string };
type ExecutionTrace = { tool: string; input: unknown; outputIds: string[]; durationMs?: number; error?: string };

function ExecutionReplay({ api, perform, busy }: Controls) {
  const [executions, setExecutions] = useState<ExecutionSummary[]>();
  const [trace, setTrace] = useState<{ execution: ExecutionSummary; toolTrace: ExecutionTrace[] }>();
  return <section className="evidence-card" aria-labelledby="execution-replay-heading">
    <h3 id="execution-replay-heading">Agent executions</h3>
    <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
      setExecutions(await api('/automation/executions?limit=20'));
      setTrace(undefined);
    })}>{executions ? 'Refresh executions' : 'Load recent executions'}</button>
    {executions?.length === 0 && <p role="status">No agent executions have been recorded.</p>}
    {executions && executions.length > 0 && <ul>{executions.map(execution => <li key={execution.id}>
      <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
        setTrace(undefined);
        setTrace(await api(`/automation/executions/${encodeURIComponent(execution.id)}/replay`));
      })}>View replay for {label(execution.action)} · {label(execution.status)} · {new Date(execution.startedAt).toLocaleString()}</button>
    </li>)}</ul>}
    {trace && <div aria-live="polite">
      <h4>{label(trace.execution.agent)} execution · {label(trace.execution.status)}</h4>
      {trace.toolTrace.length === 0 && <p>No tool calls were recorded for this execution.</p>}
      {trace.toolTrace.length > 0 && <ol>{trace.toolTrace.map((event, index) => <li key={index}>
        <details><summary>{label(event.tool)} {event.durationMs === undefined ? '' : `· ${event.durationMs} ms`}</summary>
          <pre className="preserve">{JSON.stringify({ input: event.input, outputIds: event.outputIds, error: event.error }, null, 2)}</pre>
        </details>
      </li>)}</ol>}
    </div>}
  </section>;
}

export function Activity({ api, perform, busy }: Controls) {
  const [events, setEvents] = useState<Decision[]>();
  const [error, setError] = useState('');
  const [step, setStep] = useState('');
  const [message, setMessage] = useState('');
  const [liveFeed, setLiveFeed] = useState<{ type: string; createdAt: string; data: Record<string, unknown> }[]>([]);
  const load = async () => { setEvents(await api<Decision[]>('/activity')); setError(''); };
  useEffect(() => { void load().catch(failure => setError(String(failure.message))); }, [api]);
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const source = new EventSource('/api/events');
    source.onmessage = event => {
      try {
        const next = JSON.parse(event.data) as { type: string; createdAt: string; data: Record<string, unknown> };
        setLiveFeed(current => [next, ...current].slice(0, 8));
      } catch { /* Ignore malformed provider data; the replay remains authoritative. */ }
    };
    source.onerror = () => setError('Live activity feed is unavailable; replay refresh remains available.');
    return () => source.close();
  }, []);
  const visible = events?.filter(event => !step || event.step === step) ?? [];
  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="actionRow">
      <label>Activity type <select value={step} onChange={event => setStep(event.target.value)}>
        <option value="">All activity</option>
        {[...new Set(events?.map(event => event.step))].map(item => <option value={item} key={item}>{label(item)}</option>)}
      </select></label>
      <button className="secondary" disabled={busy} onClick={() => void perform(async () => { await load(); setMessage('Activity replay refreshed.'); })}>Refresh replay</button>
    </div>
    {!events && !error && <div className="loading-skeleton" role="status" aria-label="Loading activity replay"><span /><span /><span /></div>}
    <section className="evidence-card" aria-labelledby="live-feed-heading">
      <h3 id="live-feed-heading">Live activity feed</h3>
      {!liveFeed.length && <p aria-live="polite">Waiting for new owner-scoped activity events.</p>}
      {liveFeed.length > 0 && <ol className="live-feed">{liveFeed.map((item, index) => <li key={`${item.createdAt}-${index}`}>
        <strong>{label(item.type)}</strong> · {new Date(item.createdAt).toLocaleString()}<pre className="preserve">{JSON.stringify(item.data)}</pre>
      </li>)}</ol>}
    </section>
    {events && !events.length && <p role="status">Run a fit or company check to record activity.</p>}
    {events && events.length > 0 && !visible.length && <p role="status">No recorded activity matches this filter.</p>}
    {visible.map(event => <EventCard key={event.id} event={event} />)}
    <ExecutionReplay api={api} perform={perform} busy={busy} />
  </>;
}

export function ListingTools({ job, api, perform, busy, ai, demo }: Controls & { job: Listing; ai: boolean; demo: boolean }) {
  const [timeline, setTimeline] = useState<{ imported: { source: string; createdAt: string }; decisions: Decision[]; applicationEvents: { id: string; status: string; source: string; createdAt: string }[] }>();
  const [insights, setInsights] = useState<{ source: string; items: { title: string; text: string; evidence: { id: string; text: string }[] }[] }>();
  return <details className="jobTools"><summary>Decision timeline and insights</summary>
    <div className="actionRow">
      <button className="secondary" disabled={busy} onClick={() => void perform(async () => setTimeline(await api(`/jobs/${job.id}/timeline`)))}>Load decision timeline</button>
      {(ai || demo) && (['eligibility', 'application', 'recommendations'] as const).map(task => <button key={task} className="secondary" disabled={busy} onClick={() => {
        if (!demo && !window.confirm('Send listing excerpts and confirmed profile skills, degree, and preferences to OpenAI for this request?')) return;
        void perform(async () => setInsights(await api(`/jobs/${job.id}/insights`, 'POST', { task })));
      }}>{demo ? 'Simulate' : 'Generate'} {task} insight</button>)}
    </div>
    {timeline && <section>
      <p>Imported from {label(timeline.imported.source)} · {new Date(timeline.imported.createdAt).toLocaleString()}</p>
      {timeline.decisions.map(event => <EventCard key={event.id} event={event} />)}
      {timeline.applicationEvents.length > 0 && <ol>{timeline.applicationEvents.map(event => <li key={event.id}>
        {label(event.status)} · {label(event.source)} · {new Date(event.createdAt).toLocaleString()}
      </li>)}</ol>}
    </section>}
    {insights && <section><h4>{insights.source === 'synthetic' ? 'Synthetic insight' : 'OpenAI suggestion for review'}</h4>
      {insights.items.map((item, index) => <article className="evidence-card" key={index}><strong>{item.title}</strong>
        <p className="preserve">{item.text}</p><ul>{item.evidence.map((entry, evidenceIndex) => <li key={evidenceIndex}>{entry.text}</li>)}</ul>
      </article>)}</section>}
  </details>;
}

type Review = { id: string; approvedAt?: string; job?: { title: string }; artifact: {
  comparisons: { term: string; quote: string | null }[]; suggestions: string[];
  introduction: string; coverLetter: string; formAnswers: { question: string; suggestion: string }[];
} };

export function ResumeStudio({ resumeId, jobs, api, perform, busy, ai, demo }: Controls & { resumeId: string; jobs: Listing[]; ai: boolean; demo: boolean }) {
  const [reviews, setReviews] = useState<Review[]>();
  const [insight, setInsight] = useState<{ source: string; items: { title: string; text: string }[] }>();
  const load = async () => setReviews(await api<Review[]>(`/resumes/${resumeId}/reviews`));
  return <details><summary>Resume optimization studio</summary>
    <p>Reviews preserve the original PDF. Check each suggested fact before approving an artifact.</p>
    {jobs.length > 0 && <form onSubmit={event => {
      const input = formValues(event);
      void perform(async () => { await api(`/resumes/${resumeId}/reviews`, 'POST', input); await load(); });
    }}>
      <label>Target listing<select name="jobId">{jobs.map(job => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}</select></label>
      <div className="actionRow"><button className="primary" disabled={busy}>Create optimization review</button>
        {(ai || demo) && <button className="secondary" type="button" disabled={busy} onClick={event => {
          const form = event.currentTarget.form;
          if (!form) return;
          const jobId = new FormData(form).get('jobId');
          if (!demo && !window.confirm('Send the listing and confirmed skill matches to OpenAI for resume suggestions? The PDF itself is not sent.')) return;
          void perform(async () => setInsight(await api(`/jobs/${jobId}/insights`, 'POST', { task: 'resume', resumeId })));
        }}>{demo ? 'Simulate resume insight' : 'Generate AI resume insight'}</button>}
      </div>
    </form>}
    <button className="secondary" disabled={busy} onClick={() => void perform(load)}>Load saved reviews</button>
    {insight && <section className="evidence-card"><h3>{insight.source === 'synthetic' ? 'Synthetic suggestions' : 'AI suggestions for review'}</h3>
      {insight.items.map((item, index) => <div key={index}><strong>{item.title}</strong><p className="preserve">{item.text}</p></div>)}
    </section>}
    {reviews?.length === 0 && <p>No saved reviews.</p>}
    {reviews?.map(review => <section className="evidence-card" key={review.id}>
      <h3>{review.job?.title} · {review.approvedAt ? 'Reviewed and approved' : 'Awaiting review'}</h3>
      <ul>{review.artifact.comparisons.map(item => <li key={item.term}>{item.term} · {item.quote ?? 'No evidence in this resume'}</li>)}</ul>
      <ul>{review.artifact.suggestions.map(item => <li key={item}>{item}</li>)}</ul>
      <h4>Cover letter draft</h4><p className="preserve">{review.artifact.coverLetter}</p>
      <h4>Interview introduction</h4><p>{review.artifact.introduction}</p>
      {review.artifact.formAnswers.map(item => <div key={item.question}><strong>{item.question}</strong><p>{item.suggestion}</p></div>)}
      {review.approvedAt && <a className="secondary" href={`/api/resumes/${resumeId}/reviews/${review.id}/pdf`}>Download approved cover letter PDF</a>}
      {!review.approvedAt && <button className="primary" disabled={busy} onClick={() => {
        if (window.confirm('Approve these suggestions for your saved review? Your original resume stays unchanged.')) {
          void perform(async () => { await api(`/resumes/${resumeId}/reviews/${review.id}`, 'PATCH', { approve: true }); await load(); });
        }
      }}>Approve resume review</button>}
    </section>)}
  </details>;
}

export const manualOutcomes = ['assessment', 'shortlisted', 'interview_scheduled', 'offer_received', 'rejected', 'withdrawn'];
export const submittedStatuses = ['applied', 'recruiter_replied', 'simulated', 'simulated_reply', 'external_reported', ...manualOutcomes.slice(0, -1)];
export const lifecycleStatuses = ['discovered', 'eligible', 'ready', 'awaiting_approval', 'approved', 'blocked', 'sending', 'delivery_uncertain', 'applied', 'replied', 'recruiter_replied', 'assessment', 'shortlisted', 'interview_scheduled', 'offer_received', 'rejected', 'withdrawn'];
export function TrackingTools({ item, reload, api, perform, busy, demo }: Controls & {
  item: { id: string; job: Listing; status: string; notes?: string; followUpAt?: string; submissionReference?: string };
  reload: () => Promise<void>; demo: boolean;
}) {
  const [preview, setPreview] = useState<{ url: string; fields: Record<string, string>; steps: string[] }>();
  const [quality, setQuality] = useState<{ blocked: boolean; checks: { label: string; state: string }[] }>();
  const [clipboard, setClipboard] = useState('');
  const [followUp, setFollowUp] = useState<{ subject: string; body: string }>();
  const canHandoff = item.status === 'approved' && item.job.url?.startsWith('https:');
  return <>
    <details className="jobTools"><summary>Tracking details</summary>
      {item.submissionReference && <p>Candidate-reported confirmation · {item.submissionReference}</p>}
      <form onSubmit={event => {
        const values = formValues(event);
        void perform(async () => {
          await api(`/applications/${item.id}/tracking`, 'PATCH', {
            notes: values.notes, followUpAt: values.followUpAt ? new Date(String(values.followUpAt) + 'T12:00:00Z').toISOString() : null,
            status: values.outcome || undefined, submissionReference: values.confirmation || undefined,
          });
          await reload();
        });
      }}>
        <label>Application notes<textarea name="notes" maxLength={4000} defaultValue={item.notes ?? ''} /></label>
        <label>Follow-up date<input name="followUpAt" type="date" defaultValue={item.followUpAt?.slice(0, 10)} /></label>
        {submittedStatuses.includes(item.status) && <label>Record an outcome<select name="outcome"><option value="">Keep current status</option>
          {manualOutcomes.map(status => <option key={status} value={status}>{label(status)}</option>)}</select></label>}
        {canHandoff && !demo && <>
          <label>External outcome<select name="outcome"><option value="">Keep current status</option><option value="external_reported">Report a confirmed external submission</option></select></label>
          <label>External confirmation reference<input name="confirmation" maxLength={240} /></label>
        </>}
        <button className="secondary" disabled={busy}>Save tracking details</button>
      </form>
    </details>
    <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
      setQuality(await api(`/applications/${item.id}/quality`, 'POST', {}));
    })}>Run quality dry run</button>
    {quality && <ul aria-label="Quality checks">{quality.checks.map(check => <li key={check.label}>{label(check.state)} · {check.label}</li>)}</ul>}
    {submittedStatuses.includes(item.status) && <button className="secondary" disabled={busy} onClick={() => void perform(async () =>
      setFollowUp(await api(`/applications/${item.id}/follow-up`)))}>Prepare follow-up draft</button>}
    {followUp && <div className="evidence-card"><h4>{followUp.subject}</h4><label>Follow-up draft<textarea readOnly rows={7} value={followUp.body} /></label></div>}
    {canHandoff && <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
      setPreview(await api(`/applications/${item.id}/handoff`, 'POST'));
    })}>Prepare browser handoff</button>}
    {preview && <section className="evidence-card">
      <h4>{demo ? 'Synthetic handoff preview' : 'Browser handoff preview'}</h4>
      {demo ? <p>Destination {preview.url}</p> : <div className="actionRow">
        <a href={preview.url} target="_blank" rel="noreferrer">Open application destination</a>
        <button type="button" className="secondary" onClick={() => {
          const href = URL.createObjectURL(new Blob([JSON.stringify(preview, null, 2)], { type: 'application/json' }));
          const link = document.createElement('a'); link.href = href; link.download = 'careerpilot-handoff.json'; link.click();
          setTimeout(() => URL.revokeObjectURL(href), 1000);
        }}>Download assisted form plan</button>
      </div>}
      <ol>{preview.steps.map(step => <li key={step}>{step}</li>)}</ol>
      {Object.entries(preview.fields).map(([field, value]) => <label key={field}>{label(field)}<textarea readOnly value={value} rows={field === 'message' ? 5 : 1} />
        <button type="button" className="secondary" onClick={() => void perform(async () => {
          await navigator.clipboard.writeText(value); setClipboard(`${label(field)} copied.`);
        })}>Copy {field}</button></label>)}
      {clipboard && <p role="status">{clipboard}</p>}
    </section>}
  </>;
}

export function TrackerBoard<T extends { id: string; status: string }>({ entries, mode, render, onMove }: {
  entries: T[]; mode: 'board' | 'list'; render: (entry: T) => ReactNode; onMove: (id: string, lane: string) => void;
}) {
  const lanes = [
    { name: 'Review', states: ['discovered', 'eligible', 'ready', 'awaiting_approval', 'approved', 'blocked'] },
    { name: 'Submitted', states: ['sending', 'delivery_uncertain', 'applied', 'simulated', 'external_reported'] },
    { name: 'Recruitment', states: ['simulated_reply', 'replied', 'recruiter_replied', 'assessment', 'shortlisted', 'interview_scheduled'] },
    { name: 'Offer', states: ['offer_received'], drop: 'offer_received' },
    { name: 'Closed', states: ['rejected', 'withdrawn'], drop: 'rejected' },
  ];
  if (mode === 'list') return <div className="jobList">{entries.map(render)}</div>;
  return <div className="tracker-board" aria-label="Application Kanban">
    {lanes.map(lane => {
      const cards = entries.filter(entry => lane.states.includes(entry.status));
      return <section className="tracker-lane" key={lane.name} aria-label={lane.name}
        onDragOver={event => { if (lane.drop) event.preventDefault(); }}
        onDrop={event => { if (lane.drop) { event.preventDefault(); onMove(event.dataTransfer.getData('application/id'), lane.drop); } }}>
        <h2>{lane.name} <span className="badge">{cards.length}</span></h2>
        {cards.map(entry => <div key={entry.id} draggable={submittedStatuses.includes(entry.status)}
          onDragStart={event => event.dataTransfer.setData('application/id', entry.id)}>{render(entry)}</div>)}
      </section>;
    })}
  </div>;
}

export function CareerGraph({ skills, missingSkills = [], opportunities, projects, node, onSelectSkill, onPractice }: {
  skills: string[];
  missingSkills?: string[];
  opportunities: { id: string; title: string; company: string; keywords: { skill: string; evidence: string }[] }[];
  projects?: string;
  node: string;
  onSelectSkill: (skill: string) => void;
  onPractice?: (jobId: string) => void;
}) {
  const [jobId, setJobId] = useState('');
  const connected = opportunities.filter(job => !node || job.keywords.some(match => match.skill === node));
  const activeJob = connected.find(job => job.id === jobId);
  const projectMatches = node && projects ? projects.split(/\n|(?<=[.!?])\s+/).filter(line => {
    const term = node.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\w+#])${term}(?![\\w+#])`, 'i').test(line);
  }).slice(0, 8) : [];
  return <section className="form">
    <h2>Career intelligence graph</h2>
    <p>Select a skill, then a linked role to see the job text connecting them.</p>
    <div className="career-graph">
      <section aria-label="Skill nodes"><h3>Skills</h3><button className="secondary" aria-pressed={!node} onClick={() => { onSelectSkill(''); setJobId(''); }}>All skills</button>
        {[...new Set(skills)].map(skill => <button className="secondary" key={skill} aria-pressed={node === skill}
          onClick={() => { onSelectSkill(skill); setJobId(''); }}>{skill}</button>)}
        {(missingSkills?.length ?? 0) > 0 && <><h4>Skill-gap nodes</h4><p>Terms found in linked listings but not confirmed in your profile.</p>
          {[...new Set(missingSkills)].map(skill => <button className="secondary" key={`gap-${skill}`} aria-pressed={node === skill}
            onClick={() => { onSelectSkill(skill); setJobId(''); }}>{skill} · gap</button>)}</>}
      </section>
      <section aria-label="Role nodes"><h3>Linked roles</h3>{connected.slice(0, 14).map(job => <button className="secondary" key={job.id}
        aria-pressed={activeJob?.id === job.id} onClick={() => setJobId(job.id)}>{job.title} · {job.company}</button>)}
    {connected.length === 0 && <p role="status">No evidence links for this skill.</p>}</section>
      <section aria-label="Evidence connections"><h3>Evidence</h3>
        {activeJob ? <>
          <ul>{activeJob.keywords.filter(entry => !node || entry.skill === node).map(entry =>
            <li key={entry.skill}>{entry.skill} → {entry.evidence}</li>)}</ul>
          {onPractice && <button className="secondary" onClick={() => onPractice(activeJob.id)}>Practice interview for this role</button>}
        </> : <p>Select a role to inspect the listing evidence.</p>}
        {projectMatches.length > 0 && <><h4>Candidate project notes</h4><ul>{projectMatches.map((entry, index) => <li key={index}>{entry}</li>)}</ul></>}
      </section>
    </div>
  </section>;
}

type ImpactData = {
  demo: boolean; sampleJobs: number; sources: { source: string; attempts: number; replies: number; rate: number | null }[];
  outcomes: Record<string, number>; skills: { term: string; count: number; confirmed: boolean }[];
  activity: { day: string; count: number }[]; evaluated: number; drafts: number; estimatedMinutes: number; estimateBasis: string;
};

function learningRoadmap(term: string): string[] {
  return [
    `Review the ${term} evidence in the linked listings and note the capability being requested.`,
    `Build or document one small ${term} example in a project you can explain honestly.`,
    `Re-run the fit check before using ${term} in an application so the evidence stays current.`,
  ];
}

export function Impact({ api, perform, busy }: Controls) {
  const [data, setData] = useState<ImpactData>();
  const [error, setError] = useState('');
  const [period, setPeriod] = useState(30);
  const [selected, setSelected] = useState('');
  const load = async () => { setData(await api<ImpactData>('/impact')); setError(''); };
  useEffect(() => { void load().catch(failure => setError(String(failure.message))); }, [api]);
  if (!data) return <div className="form" role={error ? 'alert' : 'status'}>{error || 'Loading recorded impact…'}</div>;
  const since = new Date(Date.now() - (period - 1) * 86400000).toISOString().slice(0, 10);
  const activity = data.activity.filter(row => row.day >= since);
  return <section className="form">
    <div className="sectionHead"><h2>Recorded impact and learning</h2>
      <button className="secondary" disabled={busy} onClick={() => void perform(load)}>Refresh impact</button></div>
    <p>{data.evaluated} recorded fit checks · {data.drafts} prepared drafts · {data.estimatedMinutes} estimated minutes saved</p>
    <p>{data.estimateBasis}</p>
    <label>Activity period <select value={period} onChange={event => { setPeriod(Number(event.target.value)); setSelected(''); }}>
      <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
    </select></label>
    <motion.div className="impact-chart" role="button" tabIndex={0} aria-label="Impact activity chart"
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(activity.at(-1)?.day ?? since); } }}
      onClick={() => setSelected(activity.at(-1)?.day ?? since)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <ResponsiveContainer width="100%" height={220}><LineChart data={activity} onClick={state => { const day = state?.activeLabel; if (day) setSelected(String(day)); }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.25} /><XAxis dataKey="day" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={28} /><Tooltip /><Line type="monotone" dataKey="count" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart></ResponsiveContainer>
    </motion.div>
    {selected && <p role="status">{selected}: {activity.find(row => row.day === selected)?.count ?? 0} records created.</p>}
    {!activity.length && <p>No application activity in this period.</p>}
    <h3>Pipeline outcomes</h3>
    <ul>{Object.entries(data.outcomes).map(([status, count]) => <li key={status}>{label(status)} · {count}</li>)}</ul>
    <h3>Skills seen in {data.sampleJobs} recent listings</h3>
    <ul>{data.skills.slice(0, 10).map(skill => <li key={skill.term}>{skill.term} · {skill.count} listings · {skill.confirmed ? 'Present in profile' : 'Review as a possible skill gap'}</li>)}</ul>
    <h3>Learning recommendations</h3>
    <section aria-label="Evidence-based learning roadmap">
      <h4>Evidence-based learning roadmap</h4>
      <p>These steps are generated from recurring listing evidence. They are planning prompts, not claims that a course or credential was completed.</p>
      {data.skills.filter(skill => !skill.confirmed).slice(0, 3).map(skill => <details key={skill.term}>
        <summary>{skill.term} · seen in {skill.count} listing{skill.count === 1 ? '' : 's'}</summary>
        <ol>{learningRoadmap(skill.term).map(step => <li key={step}>{step}</li>)}</ol>
      </details>)}
      {!data.skills.some(skill => !skill.confirmed) && <p role="status">No unconfirmed skill gaps in this period.</p>}
    </section>
    <h3>{data.demo ? 'Synthetic source outcomes' : 'Source outcomes from verified Gmail history'}</h3>
    <ul>{data.sources.map(source => <li key={source.source}>{label(source.source)} · {source.replies}/{source.attempts} responses
      {source.rate !== null ? ` (${Math.round(source.rate * 100)}%)` : ''}{source.attempts > 0 && source.attempts < 5 ? ' · small sample' : ''}</li>)}</ul>
  </section>;
}

export function PracticeAnswer({ job, api, perform, busy }: Controls & { job: Listing }) {
  const [feedback, setFeedback] = useState<{ limitation: string; criteria: { name: string; supported: boolean; suggestion: string }[] }>();
  return <form className="evidence-card" onSubmit={event => {
    const input = formValues(event);
    void perform(async () => setFeedback(await api(`/jobs/${job.id}/practice-feedback`, 'POST', input)));
  }}>
    <label>Practice answer<textarea name="answer" required minLength={15} maxLength={2500} rows={3} /></label>
    <button className="secondary" disabled={busy}>Review practice answer</button>
    {feedback && <div role="status"><p>{feedback.limitation}</p><ul>{feedback.criteria.map(item =>
      <li key={item.name}>{item.name} · {item.supported ? 'Evidence cue found' : item.suggestion}</li>)}</ul></div>}
  </form>;
}

export function ResumeProfileImport({ resumeId, api, busy, perform, apply }: Controls & {
  resumeId: string; apply: (selection: { name?: string; email?: string; skills?: string[]; degree?: string; graduationYear?: number; cgpa?: number; projects?: string; experience?: string; internships?: string }) => Promise<void>;
}) {
  const [fields, setFields] = useState<{ name: string | null; email: string | null; skills: string[]; degree: string | null; graduationYear: number | null; cgpa: number | null; projects: string | null; experience: string | null; internships: string | null; limitation: string }>();
  const [message, setMessage] = useState('');
  return <details><summary>Review profile suggestions from PDF</summary>
    <button className="secondary" disabled={busy} onClick={() => void perform(async () => setFields(await api(`/resumes/${resumeId}/profile-suggestions`)))}>Extract suggested profile fields</button>
    {fields && <form className="evidence-card" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const values = { name: data.has('name') ? fields.name ?? undefined : undefined,
        email: data.has('email') ? fields.email ?? undefined : undefined, skills: data.getAll('skill').map(String) };
      const selected = { ...values,
        degree: data.has('degree') ? fields.degree ?? undefined : undefined,
        graduationYear: data.has('graduationYear') ? fields.graduationYear ?? undefined : undefined,
        cgpa: data.has('cgpa') ? fields.cgpa ?? undefined : undefined,
        projects: data.has('projects') ? fields.projects ?? undefined : undefined,
        experience: data.has('experience') ? fields.experience ?? undefined : undefined,
        internships: data.has('internships') ? fields.internships ?? undefined : undefined };
      if (!selected.name && !selected.email && !selected.skills.length && !selected.degree && !selected.graduationYear && !selected.cgpa && !selected.projects && !selected.experience && !selected.internships) { setMessage('Choose at least one field to confirm.'); return; }
      void perform(async () => { await apply(selected); setMessage('Selected fields saved to your confirmed profile.'); });
    }}>
      <p>{fields.limitation}</p>
      {fields.name && <label className="checkField"><input type="checkbox" name="name" /> Use name {fields.name}</label>}
      {fields.email && <label className="checkField"><input type="checkbox" name="email" /> Use email {fields.email}</label>}
      {fields.degree && <label className="checkField"><input type="checkbox" name="degree" /> Use degree {fields.degree}</label>}
      {fields.graduationYear && <label className="checkField"><input type="checkbox" name="graduationYear" /> Use graduation year {fields.graduationYear}</label>}
      {fields.cgpa && <label className="checkField"><input type="checkbox" name="cgpa" /> Use CGPA {fields.cgpa}</label>}
      {fields.projects && <label className="checkField"><input type="checkbox" name="projects" /> Use extracted projects</label>}
      {fields.experience && <label className="checkField"><input type="checkbox" name="experience" /> Use extracted experience</label>}
      {fields.internships && <label className="checkField"><input type="checkbox" name="internships" /> Use extracted internships</label>}
      {fields.skills.map(skill => <label className="checkField" key={skill}><input type="checkbox" name="skill" value={skill} /> Add skill {skill}</label>)}
      {(fields.name || fields.email || fields.degree || fields.graduationYear || fields.cgpa || fields.projects || fields.experience || fields.internships || fields.skills.length > 0) ? <button className="primary" disabled={busy}>Confirm selected profile fields</button> : <p>No new fields detected.</p>}
    </form>}
    {message && <p role="status">{message}</p>}
  </details>;
}

export function EmailWorkspace({ api, perform, busy }: Controls) {
  const [data, setData] = useState<{ demo: boolean; entries: { id: string; status: string; recipient?: string; gmailThreadId?: string; gmailReplyId?: string;
    followUpAt?: string; gmailCheckedAt?: string; emailThread?: { messages: { category?: string }[] };
    job: { title: string; company: string } }[] }>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('');
  const load = async () => {
    setError('');
    try { setData(await api('/mailbox')); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Email workspace could not be loaded'); throw failure; }
  };
  useEffect(() => { void load().catch(failure => setError(String(failure.message))); }, [api]);
  return <section className="form">
    <h2>Tracked correspondence</h2>
    <p>This workspace shows application threads and reply evidence. It reads no message bodies.</p>
    <Button className="secondary" disabled={busy} onClick={() => void perform(async () => { await load(); setMessage('Email workspace refreshed.'); })}>Refresh email workspace</Button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!data && !error && <div className="loading-skeleton" role="status" aria-label="Loading tracked correspondence"><span /><span /><span /></div>}
    {data && data.entries.length > 0 && <label>Search tracked correspondence<input aria-label="Search tracked correspondence" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Role, company or recipient" /></label>}
    {data?.entries.length === 0 && <p role="status">{data.demo ? 'Simulate a recruiter reply in Applications to see it here.' : 'Send an approved Gmail application to track its thread here.'}</p>}
    {data && data.entries.length > 0 && data.entries.filter(item => `${item.job.title} ${item.job.company} ${item.recipient ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase())).length === 0 && <p role="status">No tracked correspondence matches this search.</p>}
    <Stack>{data?.entries.filter(item => `${item.job.title} ${item.job.company} ${item.recipient ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase())).map(item => <Card key={item.id}>
      <h3>{item.job.title} · {item.job.company}</h3>
      <p>{data.demo ? 'Synthetic recruiter correspondence' : item.gmailReplyId ? 'Tracked reply detected' : 'Gmail thread tracked'} · {label(item.status)}</p>
      {item.recipient && <p>Recipient {item.recipient}</p>}
      {item.followUpAt && <p>Follow-up {item.followUpAt.slice(0, 10)}</p>}
      {item.gmailCheckedAt && <p>Latest sync attempt {new Date(item.gmailCheckedAt).toLocaleString()}</p>}
      {item.emailThread?.messages[0]?.category && <p>Reply signal: {label(item.emailThread.messages[0].category)}. Review the thread in Gmail.</p>}
      {item.gmailThreadId && <button className="secondary" disabled={busy} aria-label={`Check tracked reply for ${item.job.title}`} onClick={() => void perform(async () => {
        await api(`/applications/${item.id}/gmail/sync`, 'POST'); await load(); setMessage('Tracked reply checked.');
      })}>Check tracked reply</button>}
    </Card>)}</Stack>
  </section>;
}

type NotificationItem = { id: string; kind?: string; title?: string; message?: string; readAt?: string | null; createdAt: string };

/** Owner-scoped notification center with explicit loading, empty and failure states. */
export function NotificationsPanel({ api, perform, busy }: Controls) {
  const [items, setItems] = useState<NotificationItem[]>();
  const [error, setError] = useState('');
  const load = async () => { setError(''); try { setItems(await api<NotificationItem[]>('/notifications')); } catch (failure) {
    const message = failure instanceof Error ? failure.message : 'Notifications could not be loaded'; setError(message); throw failure;
  } };
  useEffect(() => { void load().catch(() => undefined); }, [api]);
  return <section className="form" aria-labelledby="notification-heading">
    <div className="sectionHead"><h2 id="notification-heading">Notifications</h2>
      <button className="secondary" type="button" disabled={busy} onClick={() => void perform(load)}>Refresh notifications</button></div>
    {error && <p role="alert">{error}</p>}
    {!items && !error && <div className="loading-skeleton" role="status" aria-label="Loading notifications"><span /><span /><span /></div>}
    {items && !items.length && <p role="status">No notifications yet.</p>}
    {items && items.length > 0 && <ul className="notification-list">{items.map(item => <li key={item.id} className={item.readAt ? 'notification read' : 'notification'}>
      <div><strong>{item.title ?? label(item.kind ?? 'notification')}</strong><p>{item.message ?? 'CareerPilot recorded an update.'}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>
      {!item.readAt && <button className="secondary" type="button" disabled={busy} onClick={() => void perform(async () => { await api(`/notifications/${item.id}/read`, 'PATCH'); await load(); })}>Mark read</button>}
    </li>)}</ul>}
  </section>;
}
