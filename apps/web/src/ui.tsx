import { useEffect, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, LayoutDashboard, Search, Send, Settings, Plus, Sparkles, FileText, LogOut, Clock3, Mail, Bookmark, ChartNoAxesCombined, Network } from 'lucide-react';

type Job = { id: string; title: string; company: string; location: string; description: string; url?: string; source: string; saved: boolean };
type Profile = { name: string; email: string; cgpa?: number; graduationYear?: number; degree?: string; specialization?: string; class10?: number; class12?: number; availability?: string; minCompensation?: string; internships?: string; github?: string; linkedin?: string; workMode?: string; canRelocate?: boolean; skills: string[]; locations: string[]; exclusions: string[]; roles?: string; experience?: string; projects?: string };
type Resume = { id: string; filename: string; text: string };
type Analysis = { score: number; classification: string; explanations: string[]; checks: { evidence: string; result: string }[]; skills: { skill: string; evidence: string }[]; risk: { level: string; evidence: string; blocked: boolean } };
type Interview = { question: string; guidance: string; evidence?: string };
type Schedule = { id: string; company: string; provider: string; board: string; hours: number; enabled: boolean; nextRun: string; runs: { id: string; status: string; imported: number; updatedAt: string }[] };
type Intelligence = { skills: string[]; opportunities: { id: string; title: string; company: string; score: number; classification: string;
  keywords: { skill: string; evidence: string }[]; risk: Analysis['risk'] }[] };
type Gmail = { available: boolean; mailbox?: string };
type Application = { id: string; gmailThreadId?: string; recipient?: string; attachmentName?: string; job: Job; status: string; subject: string; body: string; events: { id: string; status: string; createdAt: string }[] };
const emptyJob = { title: '', company: '', location: 'Remote', description: '', url: '' };
const pages = [['Overview', LayoutDashboard], ['Discover jobs', Search], ['Saved jobs', Bookmark], ['Applications', Send], ['Intelligence', Network], ['Analytics', ChartNoAxesCombined], ['Resumes', FileText], ['Automation', Clock3], ['Integrations', Mail], ['Profile', Settings]] as const;
type Page = typeof pages[number][0];

class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.error ?? 'Request failed', response.status);
  return data as T;
}

export default function App() {
  const [session, setSession] = useState<{ demo: boolean; ai?: boolean; automation?: boolean } | null>();
  const [page, setPage] = useState<Page>('Overview');
  const [profile, setProfile] = useState<Profile>();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [gmail, setGmail] = useState<Gmail>();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [analysis, setAnalysis] = useState<Record<string, Analysis>>({});
  const [interview, setInterview] = useState<Record<string, Interview[]>>({});
  const [filter, setFilter] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [draft, setDraft] = useState(emptyJob);
  const [intelligence, setIntelligence] = useState<Intelligence>();
  const [selectedSkill, setSelectedSkill] = useState('');
  const [profileStep, setProfileStep] = useState('Education');
  const [comparisons, setComparisons] = useState<Record<string, { matches: { term: string; evidence?: string }[] }>>({});
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem('careerpilot-theme') === 'dark');

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('careerpilot-theme', dark ? 'dark' : 'light');
  }, [dark]);

  async function refresh() {
    const [nextProfile, nextJobs, nextApplications, nextResumes, nextSchedules, nextGmail] = await Promise.all([
      api<Profile>('/profile'), api<Job[]>('/jobs'), api<Application[]>('/applications'), api<Resume[]>('/resumes'), api<Schedule[]>('/automation'), api<Gmail>('/gmail'),
    ]);
    setProfile(nextProfile);
    setJobs(nextJobs);
    setApplications(nextApplications);
    setResumes(nextResumes);
    setSchedules(nextSchedules);
    setIntelligence(undefined);
    setGmail(nextGmail);
  }

  function forgetSession() {
    setSession(null);
    setPage('Overview');
    setProfile(undefined);
    setJobs([]);
    setApplications([]);
    setResumes([]);
    setSchedules([]);
    setGmail(undefined);
    setAnalysis({});
    setComparisons({});
    setIntelligence(undefined);
    setSelectedSkill('');
    setProfileStep('Education');
    setInterview({});
    setFilter('');
    setDraft(emptyJob);
    setRecoveryCode('');
    setRecoveryMode(false);
    setRegister(false);
    setShowImport(false);
  }

  useEffect(() => {
    void api<{ demo: boolean; ai?: boolean; automation?: boolean }>('/session')
      .then(async value => {
        await refresh();
        setSession(value);
        const callback = new URLSearchParams(window.location.search).get('gmail');
        if (callback) {
          setPage('Integrations');
          if (callback === 'connected') setNotice('Gmail connected.');
          else setError('Gmail connection could not be completed.');
          history.replaceState(null, '', window.location.pathname);
        }
      })
      .catch((failure: Error) => {
        if (!(failure instanceof ApiError && failure.status === 401)) setError(failure.message);
        setSession(null);
      });
  }, []);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401 && session) forgetSession();
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally { setBusy(false); }
  }

  function signIn(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const values = event ? Object.fromEntries(new FormData(event.currentTarget)) : undefined;
    void perform(async () => {
      await api<{ demo: boolean; ai?: boolean; automation?: boolean }>(event ? (register ? '/auth/register' : '/auth/login') : '/auth/demo', 'POST', values);
      await refresh();
      if (event && register) setPage('Profile');
      setSession(await api<{ demo: boolean; ai?: boolean; automation?: boolean }>('/session'));
    });
  }

  const messages = <>{error && <div className="error" role="alert">{error}</div>}{notice && <div className="notice" role="status">{notice}</div>}</>;
  if (session === undefined) return <div className="auth" role="status">Loading CareerPilot…</div>;
  if (!session) return <main className="auth">
    <form className="form" onSubmit={event => {
      if (!recoveryMode) return signIn(event);
      event.preventDefault();
      const form = event.currentTarget;
      const fields = Object.fromEntries(new FormData(form));
      void perform(async () => {
        await api('/auth/recover', 'POST', fields);
        form.reset();
        setRecoveryMode(false);
        setNotice('Password updated. Sign in with your new password.');
      });
    }}>
      <div className="brand"><Sparkles size={19} /> CareerPilot<b>AI</b></div>
      <h1>{recoveryMode ? 'Reset your password' : register ? 'Create your account' : 'Sign in to CareerPilot'}</h1>
      {messages}
      {register && !recoveryMode && <label>Name<input name="name" required maxLength={100} autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>{recoveryMode ? 'New password' : 'Password'}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete={register || recoveryMode ? 'new-password' : 'current-password'} /></label>
      {recoveryMode && <label>Recovery code<input name="code" required minLength={64} maxLength={64} autoComplete="off" /></label>}
      <div className="formFoot">
        <button className="primary" disabled={busy}>{recoveryMode ? 'Reset password' : register ? 'Register' : 'Sign in'}</button>
        <button type="button" className="link" onClick={() => { setRegister(!register && !recoveryMode); setRecoveryMode(false); setError(''); }}>{register || recoveryMode ? 'Back to sign in' : 'Create an account'}</button>
      </div>
      {!register && !recoveryMode && <button type="button" className="link" onClick={() => { setRecoveryMode(true); setError(''); }}>Use a recovery code</button>}
      <hr />
      <button type="button" className="secondary" disabled={busy} onClick={() => signIn()}>Explore a synthetic demo</button>
    </form>
  </main>;

  function openImport() { setPage('Discover jobs'); setShowImport(true); }
  function importJob(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      await api('/jobs', 'POST', { ...draft, url: draft.url.trim() || undefined });
      setDraft(emptyJob);
      setShowImport(false);
      await refresh();
      setNotice('Job imported.');
    });
  }
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const split = (field: string) => String(values[field]).split(',').map(value => value.trim()).filter(Boolean);
    void perform(async () => {
      const updated = await api<Profile>('/profile', 'PUT', {
        ...values, cgpa: values.cgpa ? Number(values.cgpa) : undefined,
        graduationYear: values.graduationYear ? Number(values.graduationYear) : undefined,
        class10: values.class10 ? Number(values.class10) : undefined,
        class12: values.class12 ? Number(values.class12) : undefined,
        canRelocate: values.canRelocate === 'on',
        skills: split('skills'), locations: split('locations'), exclusions: split('exclusions'),
      });
      setProfile(updated);
      setAnalysis({});
      setIntelligence(undefined);
      setNotice('Profile saved.');
    });
  }

  function uploadResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('resume');
    if (!(file instanceof File)) return;
    void perform(async () => {
      if (file.size > 2_000_000) throw Error('Upload a PDF smaller than 2 MB');
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error('Unable to read the file'));
        reader.readAsDataURL(file);
      });
      await api('/resumes', 'POST', { filename: file.name, base64: url.split(',')[1] });
      form.reset();
      await refresh();
      setNotice('Resume uploaded. Review the extracted text before updating your profile.');
    });
  }

  function transition(id: string, action: string) {
    void perform(async () => {
      await api(`/applications/${id}/transition`, 'POST', { action });
      await refresh();
      setNotice('Application history updated.');
    });
  }

  function renderJobs(list: Job[]) {
    if (!list.length) return <div className="empty"><BriefcaseBusiness /><h3>No jobs to show</h3><button className="secondary" onClick={openImport}>Import a job</button></div>;
    return <div className="jobList">{list.map(job => {
      const report = analysis[job.id];
      const tracked = applications.some(item => item.job.id === job.id);
      return <article className="jobCard" key={job.id}>
        <div className="jobIcon"><BriefcaseBusiness size={18} /></div>
        <div className="jobInfo"><h3>{job.title}</h3><p>{job.company} · {job.location}{job.source === 'synthetic_demo' ? ' · Synthetic listing' : ''}</p>
          <details><summary>Job description</summary><p className="preserve">{job.description}</p>{job.url && <a href={job.url} target="_blank" rel="noreferrer">Original listing</a>}</details>
          {interview[job.id] && <details open><summary>Interview practice</summary><ol>{interview[job.id].map(item =>
            <li key={item.question}><strong>{item.question}</strong><p>{item.guidance}</p>{item.evidence && <blockquote>{item.evidence}</blockquote>}</li>
          )}</ol></details>}
          {report && <div className="analysis">
            <div><strong>{report.score}/100</strong><span className="badge">{format(report.classification)}</span><span className="badge amber">{format(report.risk.level)}</span></div>
            <ul>{report.explanations.map((line, index) => <li key={index}>{line}</li>)}</ul>
            <p>Risk evidence · {report.risk.evidence}</p>
            {report.risk.blocked && <p>Draft preparation is blocked by the fee or excluded-company policy.</p>}
            {report.checks.map((check, index) => <blockquote key={index}>{check.evidence} · {format(check.result)}</blockquote>)}
            {report.skills.map(skill => <blockquote key={skill.skill}>{skill.evidence} · {skill.skill}</blockquote>)}
          </div>}
        </div>
        <div className="jobActions">
          <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
            const next = await api<Analysis>(`/jobs/${job.id}/analyze`, 'POST');
            setAnalysis(previous => ({ ...previous, [job.id]: next }));
          })}><Sparkles size={14} /> Analyze</button>
          <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
            const result = await api<{ questions: Interview[] }>(`/jobs/${job.id}/interview`);
            setInterview(previous => ({ ...previous, [job.id]: result.questions }));
          })}>Practice interview</button>
          {session?.ai && <button className="secondary" disabled={busy} onClick={() => {
            if (!window.confirm('Send the job title and listing excerpts to OpenAI for tailored practice?')) return;
            void perform(async () => {
              const result = await api<{ questions: Interview[] }>(`/jobs/${job.id}/interview/ai`, 'POST');
              setInterview(previous => ({ ...previous, [job.id]: result.questions }));
              setNotice('AI practice questions generated. Review the quoted evidence.');
            });
          }}>Generate AI practice</button>}
          <button className="secondary" disabled={busy} aria-pressed={job.saved} onClick={() => void perform(async () => {
            const updated = await api<Job>(`/jobs/${job.id}/saved`, 'PATCH', { saved: !job.saved });
            setJobs(previous => previous.map(item => item.id === updated.id ? updated : item));
          })}><Bookmark size={14} /> {job.saved ? 'Saved' : 'Save job'}</button>
          <button className="primary" disabled={busy || (!tracked && (report?.risk.blocked || report?.classification === 'ineligible'))} onClick={() => {
            if (tracked) return setPage('Applications');
            void perform(async () => {
              await api('/applications', 'POST', { jobId: job.id });
              await refresh();
              setPage('Applications');
            });
          }}>{tracked ? 'View tracker' : 'Prepare draft'}</button>
        </div>
      </article>;
    })}</div>;
  }

  return <div className="shell">
    <aside>
      <div className="brand"><Sparkles size={17} /><span>CareerPilot<b>AI</b></span></div>
      <nav aria-label="Workspace">{pages.map(([label, Icon]) => <button key={label} aria-label={label} aria-current={page === label ? 'page' : undefined} className={page === label ? 'active' : ''} onClick={() => {
        setPage(label); setError(''); setNotice('');
        if (label !== 'Profile') setRecoveryCode('');
        if (label === 'Intelligence') void perform(async () => setIntelligence(await api<Intelligence>('/intelligence')));
      }}><Icon size={17} />{label}</button>)}</nav>
      <div className="sideBottom"><span className="avatar" aria-hidden>{profile?.name.slice(0, 2).toUpperCase()}</span><strong>{profile?.name}</strong>
        <button className="link" aria-label="Sign out" disabled={busy} onClick={() => void perform(async () => { await api('/auth/logout', 'POST'); forgetSession(); })}><LogOut size={16} /></button></div>
    </aside>
    <main>
      <header><h1>{page}</h1><div className="headerRight">{session.demo && <span className="badge amber">Synthetic demo</span>}<button className="primary" onClick={openImport}><Plus size={16} /> Import a job</button></div></header>
      {messages}
      {page === 'Overview' && <>
        <div className="metrics">{[
          ['Imported jobs', jobs.length], ['Applications tracked', applications.length],
          ['Awaiting approval', applications.filter(item => item.status === 'awaiting_approval').length],
          [session.demo ? 'Simulated replies' : 'Approved drafts', applications.filter(item => item.status === (session.demo ? 'simulated_reply' : 'approved')).length],
        ].map(([label, value]) => <div className="metric" key={label}><div><small>{label}</small><strong>{value}</strong></div></div>)}</div>
        <div className="sectionHead"><h2>Recent jobs</h2><button className="link" onClick={() => setPage('Discover jobs')}>View all</button></div>{renderJobs(jobs.slice(0, 3))}
      </>}
      {page === 'Discover jobs' && <>
        {showImport && <form className="form" onSubmit={importJob}>
          <div className="formGrid">{(['title', 'company', 'location', 'url'] as const).map(key => <label key={key}>{key === 'url' ? 'Listing URL (optional)' : format(key)}
            <input required={key === 'title' || key === 'company'} type={key === 'url' ? 'url' : 'text'} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></label>)}</div>
          <label>Job description<textarea value={draft.description} required rows={5} minLength={30} maxLength={30000} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
          <div className="formFoot"><button className="primary" disabled={busy}>Import listing</button><button type="button" className="secondary" onClick={() => setShowImport(false)}>Cancel</button></div>
        </form>}
        <details className="form"><summary>Import from a public job board</summary>
          <form onSubmit={event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.currentTarget));
            void perform(async () => {
              const result = await api<{ imported: number; duplicates: number; skipped: number }>('/jobs/board', 'POST', values);
              await refresh();
              setNotice(`Imported ${result.imported} listings. ${result.duplicates} duplicates and ${result.skipped} incomplete listings skipped.`);
            });
          }}>
            <div className="formGrid">
              <label>Provider<select name="provider"><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option></select></label>
              <label>Board name<input name="board" pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{0,99}" required placeholder="Company slug" /></label>
              <label>Company name<input name="company" maxLength={160} required /></label>
            </div><button className="primary" disabled={busy}>Import up to 25 listings</button>
          </form>
        </details>
        <label className="search">Search jobs<input value={filter} onChange={event => setFilter(event.target.value)} placeholder="Role, company or location" /></label>
        {renderJobs(jobs.filter(job => `${job.title} ${job.company} ${job.location}`.toLowerCase().includes(filter.trim().toLowerCase())))}
      </>}
      {page === 'Saved jobs' && renderJobs(jobs.filter(job => job.saved))}
      {page === 'Intelligence' && (intelligence ? <>
        <section className="form">
          <h2>Skills connected to your opportunities</h2>
          <p>Select a profile skill to highlight listings with supporting qualifications text.</p>
          <div className="actionRow" role="group" aria-label="Profile skills">
            <button className="secondary" aria-pressed={selectedSkill === ''} onClick={() => setSelectedSkill('')}>All opportunities</button>
            {[...new Set(intelligence.skills)].map(skill => <button key={skill} className="secondary" aria-pressed={selectedSkill === skill} onClick={() => setSelectedSkill(skill)}>{skill}</button>)}
          </div>
        </section>
        <div className="sectionHead"><div><h2>Ranked opportunities</h2><p>Ordered by risk restrictions, mandatory conflicts, fit score, and import date. Up to 100 recent listings.</p></div></div>
        {intelligence.opportunities.filter(item => !selectedSkill || item.keywords.some(keyword => keyword.skill === selectedSkill)).map(item =>
          <article className="form" key={item.id}><h3>{item.title} · {item.company}</h3>
            <p>{item.score}/100 · {format(item.classification)} · {format(item.risk.level)}</p>
            <p>{item.risk.evidence}</p>
            <ul>{item.keywords.map(keyword => <li key={keyword.skill}>{keyword.skill} → {keyword.evidence}</li>)}</ul>
          </article>)}
        {intelligence.opportunities.filter(item => !selectedSkill || item.keywords.some(keyword => keyword.skill === selectedSkill)).length === 0
          && <div className="empty">No listings with evidence for this selection.</div>}
      </> : <div className="empty" role="status">{busy ? 'Evaluating your opportunities…' : 'Opportunity analysis is unavailable.'}</div>)}
      {page === 'Analytics' && <Analytics jobs={jobs} applications={applications} demo={session.demo} />}
      {page === 'Applications' && <div className="jobList">
        {applications.length > 0 && <div className="sectionHead">
          <span>{applications.length} tracked</span>
          <button className="secondary" onClick={() => {
            const rows = [['Role', 'Company', 'Status', 'Recipient'], ...applications.map(item => [item.job.title, item.job.company, item.status, item.recipient ?? ''])];
            const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
            downloadFile('careerpilot-applications.csv', csv, 'text/csv');
          }}>Export CSV</button>
        </div>}
        {!applications.length && <div className="empty"><h2>No application drafts</h2><button className="secondary" onClick={() => setPage('Discover jobs')}>Browse jobs</button></div>}
        {applications.map(item => <article className="jobCard" key={item.id}><div className="jobInfo">
          <h3>{item.job.title} · {item.job.company}</h3><span className="badge">{format(item.status)}</span>
          <details><summary>Draft and status history</summary><strong>{item.subject}</strong><p className="preserve">{item.body}</p>
            <ol>{item.events.map(event => <li key={event.id}>{format(event.status)} · {new Date(event.createdAt).toLocaleString()}</li>)}</ol></details>
          {item.status === 'awaiting_approval' && <details><summary>Edit draft</summary>
            <form className="form" onSubmit={event => {
              event.preventDefault();
              const values = Object.fromEntries(new FormData(event.currentTarget));
              void perform(async () => {
                await api(`/applications/${item.id}/draft`, 'PATCH', values);
                await refresh();
                setNotice('Draft updated.');
              });
            }}>
              <label>Subject<input name="subject" defaultValue={item.subject} maxLength={250} required /></label>
              <label>Message<textarea name="body" defaultValue={item.body} rows={8} maxLength={12000} required /></label>
              <button className="secondary" disabled={busy}>Save draft</button>
            </form></details>}
          {item.status === 'approved' && !session.demo && (gmail?.available && gmail.mailbox ? <details>
            <summary>Send via Gmail</summary>
            <form className="form" onSubmit={event => {
              event.preventDefault();
              const data = Object.fromEntries(new FormData(event.currentTarget));
              if (!window.confirm(`Send this approved draft as ${gmail.mailbox} to ${data.recipient}?`)) return;
              void perform(async () => {
                try {
                  await api(`/applications/${item.id}/gmail`, 'POST', { ...data, resumeId: data.resumeId || undefined });
                  setNotice('Gmail confirmed the message in Sent mail.');
                } finally { await refresh(); }
              });
            }}>
              <label>Recipient email<input name="recipient" type="email" maxLength={254} required /></label>
              <label>Resume attachment<select name="resumeId"><option value="">No attachment</option>
                {resumes.map(resume => <option key={resume.id} value={resume.id}>{resume.filename}</option>)}</select></label>
              <p>Confirm the address from the employer’s recruiting channel before sending.</p>
              <button className="primary" disabled={busy}>Send approved email</button>
            </form>
          </details> : <button className="link" onClick={() => setPage('Integrations')}>Review Gmail connection</button>)}
          {item.recipient && <p>Recipient {item.recipient}{item.attachmentName && ` · Attachment ${item.attachmentName}`}</p>}
          {['delivery_uncertain', 'sending'].includes(item.status) && <p>Check Gmail Sent mail before taking further action.</p>}
          {gmail?.mailbox && item.gmailThreadId && item.status !== 'sending' && <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
            await api(`/applications/${item.id}/gmail/sync`, 'POST');
            await refresh();
            setNotice('Gmail thread checked.');
          })}>Check Gmail thread</button>}
          <div className="actionRow">
            {item.status === 'awaiting_approval' && <button disabled={busy} className="primary" onClick={() => {
              if (window.confirm('Approve this draft for the tracker? This action does not send email.')) transition(item.id, 'approve');
            }}>Approve draft</button>}
            {session.demo && item.status === 'approved' && <button disabled={busy} className="primary" onClick={() => transition(item.id, 'simulate')}>Simulate submission</button>}
            {session.demo && item.status === 'simulated' && <button disabled={busy} className="primary" onClick={() => transition(item.id, 'simulate_reply')}>Simulate recruiter reply</button>}
            {['awaiting_approval', 'approved'].includes(item.status) && <button disabled={busy} className="secondary" onClick={() => {
              if (window.confirm('Withdraw this application draft?')) transition(item.id, 'withdraw');
            }}>Withdraw</button>}
          </div>
        </div></article>)}
      </div>}
      {page === 'Resumes' && <>
        <form className="form" onSubmit={uploadResume}><label>Resume PDF<input type="file" name="resume" accept=".pdf,application/pdf" required /></label>
          <button disabled={busy} className="primary">Upload and extract text</button></form>
        {resumes.map(item => <article className="form" key={item.id}><details><summary>{item.filename}</summary><pre className="preserve">{item.text}</pre></details>
          <div className="actionRow"><a className="secondary" href={`/api/resumes/${item.id}/pdf`}>Download original</a>
          <button className="secondary" disabled={busy} onClick={() => {
            if (window.confirm('Delete this resume version?')) void perform(async () => { await api(`/resumes/${item.id}`, 'DELETE'); await refresh(); });
          }}>Delete version</button></div>
          {jobs.length > 0 && <form className="actionRow" onSubmit={event => {
            event.preventDefault();
            const jobId = new FormData(event.currentTarget).get('jobId');
            void perform(async () => {
              const result = await api<{ matches: { term: string; evidence?: string }[] }>(`/resumes/${item.id}/compare`, 'POST', { jobId });
              setComparisons(previous => ({ ...previous, [item.id]: result }));
            });
          }}>
            <label>Compare with listing<select name="jobId">{jobs.map(job => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}</select></label>
            <button className="secondary" disabled={busy}>Compare keywords</button>
          </form>}
          {comparisons[item.id] && <section>
            <h3>Listing keywords and resume evidence</h3>
            {comparisons[item.id].matches.length === 0 && <p>The listing has no explicit skills list to compare.</p>}
            <ul>{comparisons[item.id].matches.map(match => <li key={match.term}>
              <strong>{match.term}</strong> · {match.evidence ?? 'No text match. Add evidence only if you have this skill.'}
            </li>)}</ul>
          </section>}
        </article>)}
      </>}
      {page === 'Integrations' && <section className="form">
        <h2>Gmail</h2>
        {gmail?.mailbox ? <>
          <p>Connected as {gmail.mailbox}. CareerPilot can send approved drafts and read message metadata in tracked threads.</p>
          <button className="secondary" disabled={busy} onClick={() => {
            if (window.confirm('Disconnect this Gmail account?')) void perform(async () => {
              const result = await api<{ revoked: boolean }>('/gmail', 'DELETE');
              await refresh();
              setNotice(result.revoked ? 'Gmail disconnected and access revoked.' : 'Gmail disconnected locally. Review CareerPilot access in your Google account.');
            });
          }}>Disconnect Gmail</button>
        </> : gmail?.available ? <>
          <p>Connect to send approved drafts and check replies in their Gmail threads.</p>
          <button className="primary" disabled={busy} onClick={() => void perform(async () => {
            const result = await api<{ url: string }>('/gmail/connect', 'POST');
            window.location.assign(result.url);
          })}>Connect Gmail</button>
        </> : <p>{session.demo ? 'This synthetic workspace uses simulation for email.' : 'Gmail is unavailable. The server operator can configure Google OAuth to enable it.'}</p>}
      </section>}
      {page === 'Automation' && <>
        {!session.automation && <p className="notice">Connect Redis and restart the API to schedule board imports.</p>}
        {session.automation && <form className="form" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = Object.fromEntries(new FormData(form));
          void perform(async () => {
            await api('/automation', 'POST', { ...values, hours: Number(values.hours) });
            form.reset();
            await refresh();
            setNotice('Discovery schedule saved.');
          });
        }}>
          <div className="formGrid">
            <label>Provider<select name="provider"><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option></select></label>
            <label>Board name<input name="board" placeholder="Company slug" required /></label>
            <label>Company name<input name="company" maxLength={160} required /></label>
            <label>Import interval in hours<input name="hours" type="number" min={1} max={168} defaultValue={24} required /></label>
          </div>
          <button className="primary" disabled={busy}>Create discovery schedule</button>
        </form>}
        <div className="sectionHead"><h2>Discovery schedules</h2><button className="secondary" disabled={busy} onClick={() => void perform(refresh)}>Refresh activity</button></div>
        {!schedules.length && <div className="empty">No schedules have been created.</div>}
        {schedules.map(schedule => <section className="form" key={schedule.id}>
          <h3>{schedule.company} · {schedule.provider}/{schedule.board}</h3>
          <p>{schedule.enabled ? `Next import ${new Date(schedule.nextRun).toLocaleString()}` : 'Paused'}</p>
          <form onSubmit={event => {
            event.preventDefault();
            const hours = Number(new FormData(event.currentTarget).get('hours'));
            void perform(async () => {
              await api(`/automation/${schedule.id}`, 'PATCH', { enabled: schedule.enabled, hours });
              await refresh();
              setNotice('Schedule updated.');
            });
          }}>
            <label>Interval in hours<input name="hours" type="number" min={1} max={168} defaultValue={schedule.hours} required /></label>
            <button className="secondary" disabled={busy}>Save interval</button>
          </form>
          <div className="actionRow">
            <button className="secondary" disabled={busy || !session.automation} onClick={() => void perform(async () => {
              await api(`/automation/${schedule.id}/run`, 'POST');
              setNotice('Import queued. Refresh activity to view the result.');
            })}>Run now</button>
            <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
              await api(`/automation/${schedule.id}`, 'PATCH', { enabled: !schedule.enabled, hours: schedule.hours });
              await refresh();
            })}>{schedule.enabled ? 'Pause' : 'Resume'}</button>
            <button className="secondary" disabled={busy} onClick={() => {
              if (window.confirm('Delete this schedule and its execution history?')) void perform(async () => {
                await api(`/automation/${schedule.id}`, 'DELETE');
                await refresh();
              });
            }}>Delete schedule</button>
          </div>
          <ul>{schedule.runs.map(run => <li key={run.id}>{format(run.status)} · {run.imported} imported · {new Date(run.updatedAt).toLocaleString()}</li>)}</ul>
        </section>)}
      </>}
      {page === 'Profile' && profile && <><form className="form" onSubmit={saveProfile}>
        <div className="actionRow" role="group" aria-label="Profile sections">
          {['Education', 'Experience', 'Preferences'].map(step => <button type="button" key={step} className="secondary" aria-pressed={profileStep === step} onClick={() => setProfileStep(step)}>{step}</button>)}
        </div>
        <fieldset hidden={profileStep !== 'Education'}>
          <legend>Education and contact</legend>
          <div className="formGrid">
            <label>Name<input name="name" defaultValue={profile.name} required /></label>
            <label>Contact email<input name="email" type="email" defaultValue={profile.email} required /></label>
            <label>Graduation year<input name="graduationYear" type="number" min={1980} max={2100} defaultValue={profile.graduationYear} /></label>
            <label>CGPA out of 10<input name="cgpa" type="number" min={0} max={10} step="any" defaultValue={profile.cgpa} /></label>
            <label>Degree<input name="degree" defaultValue={profile.degree} /></label>
            <label>Specialization<input name="specialization" defaultValue={profile.specialization} /></label>
            <label>Class 10 percentage<input name="class10" type="number" min={0} max={100} step="any" defaultValue={profile.class10} /></label>
            <label>Class 12 percentage<input name="class12" type="number" min={0} max={100} step="any" defaultValue={profile.class12} /></label>
          </div>
        </fieldset>
        <fieldset hidden={profileStep !== 'Experience'}>
          <legend>Experience and projects</legend>
          <div className="formGrid">
            <label>Skills, comma-separated<input name="skills" defaultValue={profile.skills.join(', ')} /></label>
            <label>GitHub URL<input name="github" type="url" defaultValue={profile.github} /></label>
            <label>LinkedIn URL<input name="linkedin" type="url" defaultValue={profile.linkedin} /></label>
          </div>
          <label>Experience<textarea name="experience" defaultValue={profile.experience} /></label>
          <label>Internships<textarea name="internships" defaultValue={profile.internships} /></label>
          <label>Projects<textarea name="projects" defaultValue={profile.projects} /></label>
        </fieldset>
        <fieldset hidden={profileStep !== 'Preferences'}>
          <legend>Job preferences</legend>
          <div className="formGrid">
            <label>Preferred roles<input name="roles" defaultValue={profile.roles} /></label>
            <label>Preferred locations, comma-separated<input name="locations" defaultValue={profile.locations.join(', ')} /></label>
            <label>Excluded companies, comma-separated<input name="exclusions" defaultValue={profile.exclusions.join(', ')} /></label>
            <label>Availability<input name="availability" defaultValue={profile.availability} /></label>
            <label>Minimum compensation, with currency and period<input name="minCompensation" defaultValue={profile.minCompensation} /></label>
            <label>Preferred work arrangement<select name="workMode" defaultValue={profile.workMode ?? ''}>
              <option value="">Any</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="on_site">On site</option>
            </select></label>
            <label className="checkField"><input type="checkbox" name="canRelocate" defaultChecked={profile.canRelocate} /> Willing to relocate</label>
          </div>
        </fieldset>
        <button className="primary" disabled={busy}>Save profile</button>
      </form>
      {!session.demo && <form className="form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const input = Object.fromEntries(new FormData(form));
        void perform(async () => {
          const result = await api<{ code: string }>('/account/recovery-code', 'POST', input);
          setRecoveryCode(result.code);
          form.reset();
        });
      }}>
        <h2>Password recovery</h2><p>Keep a recovery code in a password manager. Generating a new code invalidates the previous one.</p>
        <label>Current password<input name="password" type="password" autoComplete="current-password" minLength={12} maxLength={128} required /></label>
        <button className="secondary" disabled={busy}>Generate recovery code</button>
        {recoveryCode && <p className="preserve" role="status"><code>{recoveryCode}</code></p>}
      </form>}
      <section className="form actionRow"><button className="secondary" onClick={() => setDark(!dark)}>{dark ? 'Use light theme' : 'Use dark theme'}</button>
        <button className="secondary" disabled={busy} onClick={() => void perform(async () => {
          const data = await api('/account/export');
          downloadFile('careerpilot-export.json', JSON.stringify(data, null, 2), 'application/json');
        })}>Export workspace data</button>
        <button className="secondary" disabled={busy} onClick={() => {
          if (window.confirm('Permanently delete this account and its workspace data?')) void perform(async () => { await api('/account', 'DELETE'); forgetSession(); });
        }}>Delete account</button></section></>}
    </main>
  </div>;
}

function Analytics({ jobs, applications, demo }: { jobs: Job[]; applications: Application[]; demo: boolean }) {
  const sentStatuses = demo ? ['simulated', 'simulated_reply'] : ['applied', 'recruiter_replied'];
  const replyStatus = demo ? 'simulated_reply' : 'recruiter_replied';
  const delivered = applications.filter(item => sentStatuses.includes(item.status));
  const replies = delivered.filter(item => item.status === replyStatus);
  const rate = delivered.length ? Math.round(100 * replies.length / delivered.length) + '%' : 'Unavailable';
  const rows = [...new Set(jobs.map(job => job.source))].map(source => ({
    source, imported: jobs.filter(job => job.source === source).length,
    delivered: delivered.filter(item => item.job.source === source).length,
    replies: replies.filter(item => item.job.source === source).length,
  }));
  return <>
    <section className="metrics">
      {[[demo ? 'Simulated sends' : 'Gmail-confirmed sends', delivered.length],
        [demo ? 'Simulated responses' : 'Recruiter responses', replies.length],
        ['Reply rate', rate]].map(([label, value]) =>
        <div className="metric" key={label}><div><small>{label}</small><strong>{value}</strong></div></div>)}
    </section>
    <section className="form">
      <h2>Application activity by source</h2>
      {rows.length ? <table>
        <thead><tr><th scope="col">Source</th><th scope="col">Imported</th><th scope="col">Sent</th><th scope="col">Replies</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.source}><th scope="row">{format(row.source)}</th><td>{row.imported}</td><td>{row.delivered}</td><td>{row.replies}</td></tr>)}</tbody>
      </table> : <p>Import a job to see source activity.</p>}
    </section>
  </>;
}

function format(value: string) {
  const label = value.replace(/_/g, ' ');
  return label[0].toUpperCase() + label.slice(1);
}

function csvCell(value: string) {
  const cell = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + cell.replace(/"/g, '""') + '"';
}

function downloadFile(filename: string, text: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
