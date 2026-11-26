import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { ageSex, fmtDate, d10, inr, istToday } from '../lib/format'
import { Spinner, useAsync, useLive, useToast, Field } from '../components/ui'
import { PatientPicker, type Patient, type NewPatient } from '../components/PatientPicker'
import { BILLING_ENABLED } from '../lib/features'
import { BillDialog } from '../components/BillDialog'
import { ReceiptDialog } from '../components/Receipt'
import Icon from '../components/Icon'
import { vitalFlag, parchiValidity, PARCHI_VALID_DAYS, type Vitals } from '../../shared/rx'
import { VitalsBlock, VitalsDialog } from './Today'

export type Visit = {
  id: string; token: number; status: string; visit_type: string; complaint: string | null; patient_id: string; name: string; uhid: string
  sex: string | null; age_years: number | null; phone: string | null; allergies: string[]; vitals: Vitals; rx_id: string | null; rx_status: string | null
  bill_id: string | null; bill_paid: number | null; bill_mode: string | null; source: string; last_rx_date?: string | null
  arrived_at?: string | null; created_at?: string | null; started_at?: string | null; finished_at?: string | null
}
type Appt = { id: string; name: string; phone: string; time: string | null; status: string; reason: string | null; source: string }

/** Common chief complaints, one tap each. Hindi in brackets where staff use it. */
const COMPLAINT_CHIPS = ['Fever (bukhar)', 'Cough / cold', 'Pain abdomen (pet dard)', 'Headache', 'BP check', 'Sugar check', 'Vomiting / loose motion', 'Breathlessness', 'Chest pain', 'Injury (chot)', 'Wound / swelling', 'Weakness']
const hhmm = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : ''
const minsSince = (iso?: string | null) => iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : null

/** Pills for the kind of visit, shown on the board, the token card and the slip. */
export function TypeTag({ type, free }: { type: string; free?: boolean }) {
  if (type === 'emergency') return <span className="tag red">Emergency</span>
  if (type === 'follow_up') return <span className="tag green">{free ? 'Follow-up · free' : 'Follow-up'}</span>
  if (type === 'review') return <span className="tag ink">Review</span>
  return <span className="tag">New</span>
}
function StatusTag({ status }: { status: string }) {
  return status === 'waiting' ? <span className="tag amber">Waiting</span> : status === 'with_doctor' ? <span className="tag ink">With doctor</span> : status === 'done' ? <span className="tag green">Done</span> : <span className="tag">Left</span>
}

/** Reception's one screen: find or register the patient, give a token, watch the queue. The doctor's own OPD is the consult screen. */
export default function OpdDesk() {
  const toast = useToast()
  const q = useAsync(() => api<Visit[]>('/visits'), [], 'visits')
  const ap = useAsync(() => api<Appt[]>('/appointments'), [], 'appts')
  const [billFor, setBillFor] = useState<Visit | null>(null), [receipt, setReceipt] = useState<string | null>(null), [vitalsFor, setVitalsFor] = useState<Visit | null>(null)
  const [filter, setFilter] = useState<'all' | 'waiting' | 'with_doctor' | 'done'>('all')
  const reload = () => { q.reload(); ap.reload() }
  useLive(reload, 10000)
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })
  const list = q.data || []
  const count = (s: string) => list.filter(v => v.status === s).length
  const rows = list.filter(v => filter === 'all' || v.status === filter)
  const pendingAppts = (ap.data || []).filter(a => a.status === 'booked')
  const setStatus = async (v: Visit, status: string) => { try { await api(`/visits/${v.id}`, { method: 'PATCH', body: { status } }); reload() } catch (e: any) { toast(e.message, 'err') } }
  const arrive = async (a: Appt) => { try { const v = await api<any>(`/appointments/${a.id}/arrive`, { method: 'POST' }); toast(`${a.name} added as token ${v.token}`, 'ok'); reload() } catch (e: any) { toast(e.message, 'err') } }

  return <div className="stack" style={{ gap: 16 }}>
    <div className="page-h"><div className="grow"><h1>OPD</h1><p>{today} · find or register the patient, give a token.</p></div></div>
    <div className="opd-desk">
      <NewVisit onChanged={reload} />
      <div className="stack" style={{ gap: 12, minWidth: 0 }}>
        <div className="stat-row">
          <div className="stat"><b style={{ color: 'var(--haldi)' }}>{count('waiting')}</b><span>Waiting</span></div>
          <div className="stat"><b style={{ color: 'var(--ink)' }}>{count('with_doctor')}</b><span>With doctor</span></div>
          <div className="stat"><b style={{ color: 'var(--neem)' }}>{count('done')}</b><span>Done</span></div>
          <div className="stat"><b style={{ color: 'var(--sindoor)' }}>{list.filter(v => v.visit_type === 'emergency' && v.status !== 'cancelled').length}</b><span>Emergencies</span></div>
        </div>
        <section className="card flush" style={{ overflow: 'hidden' }}>
          <div className="row wrap" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
            <h2>Today's queue</h2><span className="tiny muted">updates every 10 s</span><span className="grow" />
            <div className="chips" role="group" aria-label="Show">{([['all', 'All'], ['waiting', 'Waiting'], ['with_doctor', 'With doctor'], ['done', 'Done']] as const).map(([k, l]) => <button key={k} type="button" className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}</div>
            <button className="icon-btn" onClick={reload} aria-label="Refresh"><Icon n="refresh" /></button>
          </div>
          {q.loading && !q.data ? <Spinner /> : q.error && !q.data ? <div className="empty"><b>Could not load the queue</b>{q.error}</div>
            : rows.length === 0 ? <div className="empty"><b>No tokens {filter === 'all' ? 'yet today' : 'here'}</b>Patients appear here as soon as they get a token.</div>
            : <div style={{ overflowX: 'auto' }}><table className="t opd-table">
              <thead><tr><th>Token</th><th>Patient</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{rows.map(v => <QueueRow key={v.id} v={v} onVitals={() => setVitalsFor(v)} onBill={() => setBillFor(v)} onReceipt={() => setReceipt(v.bill_id)} onLeft={() => setStatus(v, 'cancelled')} />)}</tbody>
            </table></div>}
        </section>
        {pendingAppts.length > 0 && <section className="card flush">
          <div className="card-h" style={{ padding: '14px 16px 0' }}><h2 className="grow">Appointments still to come</h2><Link to="/schedule" className="btn sm ghost">All</Link></div>
          <div className="list">{pendingAppts.map(a => <div key={a.id} className="li">
            <span className="grow"><b>{a.time || 'Any time'}</b> {a.name}<br /><span className="small muted">{a.source === 'online' ? 'Booked online' : a.source === 'follow_up' ? 'Follow-up' : 'By phone'}{a.reason ? `, ${a.reason}` : ''}</span></span>
            <button className="btn sm primary" onClick={() => arrive(a)}>Arrived</button>
          </div>)}</div>
        </section>}
      </div>
    </div>
    {billFor && <BillDialog patient={{ id: billFor.patient_id, name: billFor.name }} visit={billFor} onClose={() => setBillFor(null)} onDone={id => { setBillFor(null); setReceipt(id); reload() }} />}
    {receipt && <ReceiptDialog billId={receipt} onClose={() => setReceipt(null)} onChange={reload} />}
    {vitalsFor && <VitalsDialog v={vitalsFor} onClose={() => setVitalsFor(null)} onDone={() => { setVitalsFor(null); reload() }} />}
  </div>
}

function QueueRow({ v, onVitals, onBill, onReceipt, onLeft }: { v: Visit; onVitals: () => void; onBill: () => void; onReceipt: () => void; onLeft: () => void }) {
  const valid = v.status !== 'done' && v.status !== 'cancelled' ? parchiValidity(v.last_rx_date, istToday()) : null
  const flags = (['bp', 'pulse', 'spo2', 'temp', 'grbs'] as const).filter(k => vitalFlag(k, v.vitals?.[k]))
  const waited = v.status === 'waiting' ? minsSince(v.arrived_at || v.created_at) : null
  const mins = v.status === 'done' && v.started_at && v.finished_at ? Math.max(1, Math.round((new Date(v.finished_at).getTime() - new Date(v.started_at).getTime()) / 60000)) : null
  return <tr className={v.status === 'cancelled' ? 'faded' : ''}>
    <td style={{ width: 70 }}><span className={'tok ' + (v.visit_type === 'emergency' && v.status === 'waiting' ? 'emg' : v.status === 'with_doctor' ? 'with' : v.status === 'done' ? 'done' : '')} title={`Token ${v.token}`}>{v.token}</span></td>
    <td style={{ minWidth: 200 }}>
      <Link to={`/patients/${v.patient_id}`} className="pt-link"><b>{v.name}</b></Link> <span className="small muted">{ageSex(v)}</span>
      <div className="small muted"><span className="mono">{v.uhid}</span>{v.complaint ? ` · ${v.complaint}` : ''}</div>
      <div className="row wrap" style={{ gap: 4, marginTop: 3 }}>
        {v.allergies?.length > 0 && <span className="tag red">Allergy: {v.allergies.join(', ')}</span>}
        {valid && <span className="tag valid" title={`Last parchi valid until ${fmtDate(valid.till)}`}>Parchi valid</span>}
        {flags.length > 0 && <span className="tag amber">Check {flags.map(f => f.toUpperCase()).join(', ')}</span>}
        {v.source === 'online' && <span className="tag">Booked online</span>}
      </div>
    </td>
    <td style={{ whiteSpace: 'nowrap' }}>
      <div className="row" style={{ gap: 4 }}><StatusTag status={v.status} /><TypeTag type={v.visit_type} free={v.visit_type === 'follow_up' && !!v.last_rx_date && !!parchiValidity(v.last_rx_date, istToday())} /></div>
      <div className="tiny muted">{waited != null ? `${waited} min` : v.status === 'with_doctor' ? `since ${hhmm(v.started_at)}` : v.status === 'done' ? `${hhmm(v.finished_at)}${mins ? ` · ${mins} min` : ''}` : ''}</div>
    </td>
    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
      <div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
        <Link className="icon-btn" to={`/opd/slip/${v.id}`} title="Print slip" aria-label={`Print slip for token ${v.token}`}><Icon n="print" /></Link>
        {v.status === 'waiting' && <button className="btn sm" onClick={onVitals}>Vitals</button>}
        {v.rx_status === 'final' && <Link className="btn sm" to={`/rx/${v.rx_id}`}><Icon n="rx" />Parchi</Link>}
        {BILLING_ENABLED && (v.bill_id ? <button className="btn sm ghost" onClick={onReceipt}><span className="tag green">{v.bill_mode === 'due' ? 'Unpaid' : inr(v.bill_paid)}</span></button>
          : v.status !== 'cancelled' && <button className="btn sm" onClick={onBill}><Icon n="rupee" />Bill</button>)}
        {v.status === 'waiting' && <button className="icon-btn" title="Patient left" aria-label={`Mark token ${v.token} as left`} onClick={onLeft}><Icon n="x" /></button>}
      </div>
    </td>
  </tr>
}

type Step = { k: 'find' } | { k: 'assign'; patient?: Patient; np?: NewPatient } | { k: 'done'; visit: Visit & { token: number }; name: string; uhid: string | null }

/** Find or register, then complaint, visit type and token. */
function NewVisit({ onChanged }: { onChanged: () => void }) {
  const [step, setStep] = useState<Step>({ k: 'find' }), [startNew, setStartNew] = useState(0)
  const reset = () => setStep({ k: 'find' })
  useEffect(() => {   // F2 opens "New patient" while on the search step
    if (step.k !== 'find') return
    const f = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); setStartNew(n => n + 1) } }
    document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f)
  }, [step.k])
  return <section className="card stack" style={{ gap: 14, alignSelf: 'start' }}>
    <div className="row"><h2 className="grow">{step.k === 'done' ? 'Token issued' : 'New visit'}</h2>{step.k === 'assign' && <button className="btn sm ghost" onClick={reset}>Start over</button>}</div>
    {step.k === 'find' && <PatientPicker startNew={startNew} onPick={patient => setStep({ k: 'assign', patient })} onNew={() => {}} onContinue={np => setStep({ k: 'assign', np })} />}
    {step.k === 'assign' && <Assign patient={step.patient} np={step.np} onBack={reset} onDone={(visit, name, uhid) => { setStep({ k: 'done', visit, name, uhid }); onChanged() }} />}
    {step.k === 'done' && <TokenIssued visit={step.visit} name={step.name} uhid={step.uhid} onNext={reset} />}
  </section>
}

const TYPES: { v: 'new' | 'follow_up' | 'emergency'; label: string; hint: string }[] = [
  { v: 'new', label: 'New / paid', hint: `Parchi valid ${PARCHI_VALID_DAYS} days` },
  { v: 'follow_up', label: 'Follow-up', hint: 'Free while the parchi is valid' },
  { v: 'emergency', label: 'Emergency', hint: 'Called before other tokens' },
]

function Assign({ patient, np, onBack, onDone }: { patient?: Patient; np?: NewPatient; onBack: () => void; onDone: (v: any, name: string, uhid: string | null) => void }) {
  const toast = useToast()
  const validity = patient ? parchiValidity(patient.last_rx_date, istToday()) : null
  const [complaint, setComplaint] = useState(''), [vitals, setVitals] = useState<Vitals>({}), [busy, setBusy] = useState(false)
  const [type, setType] = useState<'new' | 'follow_up' | 'emergency'>(validity ? 'follow_up' : 'new')
  const name = patient?.name || np?.name || ''
  const addChip = (c: string) => setComplaint(v => v.toLowerCase().includes(c.toLowerCase()) ? v : v ? `${v}, ${c}` : c)
  const save = async () => {
    setBusy(true)
    try {
      const body = patient ? { patient_id: patient.id, complaint: complaint.trim() || null, vitals, visit_type: type } : { patient: { ...np, phone: np!.phone || null, address: np!.address || null }, complaint: complaint.trim() || null, vitals, visit_type: type }
      const v = await api<any>('/visits', { body })
      onDone(v, name, patient?.uhid ?? null)
    } catch (e: any) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  return <form className="stack" style={{ gap: 14 }} onSubmit={e => { e.preventDefault(); save() }}>
    <div className="pt-summary">
      <div className="row wrap"><b className="pt-name">{name}</b><span className="small muted">{ageSex(patient || np!)}</span><span className="grow" />
        {patient ? (validity ? <span className="tag green" title={`${validity.daysLeft} day(s) left`}>Parchi valid till {fmtDate(validity.till)}</span> : patient.last_rx_date ? <span className="tag amber">Last parchi expired</span> : <span className="tag">First visit</span>) : <span className="tag">New patient</span>}
      </div>
      <div className="small muted">{patient ? <><span className="mono">{patient.uhid}</span>{patient.phone ? ` · ${patient.phone}` : ''}{patient.last_visit ? ` · last visit ${fmtDate(d10(patient.last_visit))}` : ''}</> : <>{np!.phone || 'No mobile number yet'}{np!.address ? ` · ${np!.address}` : ''}</>}</div>
      {(patient?.allergies || np?.allergies || []).length > 0 && <div style={{ marginTop: 6 }}><span className="tag red">Allergy: {(patient?.allergies || np?.allergies || []).join(', ')}</span></div>}
    </div>
    {patient && patient.last_rx_date && !validity && <div className="alert warn small">Last parchi was on {fmtDate(d10(patient.last_rx_date))}, more than {PARCHI_VALID_DAYS} days ago. Register this as a new (paid) visit.</div>}
    <Field label="Main complaint"><input className="inp" value={complaint} onChange={e => setComplaint(e.target.value)} maxLength={500} placeholder="e.g. Fever for 3 days" autoFocus /></Field>
    <div className="chips" style={{ marginTop: -4 }}>{COMPLAINT_CHIPS.map(c => <button key={c} type="button" className="chip" onClick={() => addChip(c)}>{c}</button>)}</div>
    <fieldset className="vt-set"><legend className="small muted">Visit type</legend>
      <div className="vt-grid">{TYPES.map(o => {
        const off = o.v === 'follow_up' && !validity
        return <label key={o.v} className={'vt' + (type === o.v ? ' on' : '') + (off ? ' off' : '')}>
          <span><input type="radio" name="visit_type" checked={type === o.v} disabled={off} onChange={() => setType(o.v)} />{o.label}</span><small>{o.hint}</small>
        </label>
      })}</div>
    </fieldset>
    <details><summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Add vitals now</summary><div style={{ marginTop: 10 }}><VitalsBlock v={vitals} set={setVitals} /></div></details>
    <div className="row wrap"><button type="submit" className="btn primary lg" disabled={busy}>{busy ? 'Giving token…' : 'Create visit & token'}</button><button type="button" className="btn lg" onClick={onBack}>Back</button></div>
  </form>
}

function TokenIssued({ visit, name, uhid, onNext }: { visit: Visit & { token: number }; name: string; uhid: string | null; onNext: () => void }) {
  const nav = useNavigate()
  return <div className="stack" style={{ gap: 14 }}>
    <div className="token-card">
      <div style={{ textAlign: 'center' }}><div className="small" style={{ opacity: .8 }}>Token</div><div className="big" data-testid="token-no">{visit.token}</div></div>
      <div style={{ minWidth: 0 }}>
        <div className="pt-name" style={{ color: '#fff' }}>{name}</div>
        <div style={{ opacity: .9 }}>{visit.visit_type === 'emergency' ? 'Emergency: called first' : visit.visit_type === 'follow_up' ? 'Follow-up' : `Parchi valid ${PARCHI_VALID_DAYS} days`}</div>
      </div>
    </div>
    <div className="row"><TypeTag type={visit.visit_type} />{uhid && <span className="small muted">OP No {uhid}</span>}</div>
    <div className="row wrap">
      <button className="btn primary lg" onClick={() => nav(`/opd/slip/${visit.id}`)}><Icon n="print" />Print slip</button>
      <button className="btn lg" onClick={onNext} autoFocus>Next patient</button>
    </div>
  </div>
}
