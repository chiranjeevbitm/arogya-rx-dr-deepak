import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { api } from '../lib/api'
import { useMe } from '../lib/session'
import { ageSex, fmtDate, d10 } from '../lib/format'
import { Spinner, useAsync } from '../components/ui'
import { printOnly } from '../components/RxActions'
import Icon from '../components/Icon'
import { PARCHI_VALID_DAYS, addDaysISO } from '../../shared/rx'
import type { Visit } from './OpdDesk'

type SlipVisit = Visit & { visit_date: string; address: string | null }
const TYPE = { new: 'New (paid)', follow_up: 'Follow-up', review: 'Review', emergency: 'Emergency' } as Record<string, string>

function Qr({ value, size }: { value: string; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (ref.current) QRCode.toCanvas(ref.current, value, { width: size, margin: 1 }).catch(() => {}) }, [value, size])
  return <canvas ref={ref} width={size} height={size} aria-label="QR code of the OP number" />
}

/** The OPD slip handed to the patient: token, doctor, visit type and how long the parchi stays valid. A6, or a thermal roll. */
function SlipSheet({ v }: { v: SlipVisit }) {
  const L = useMe().clinic.settings.letterhead
  const date = d10(v.visit_date), till = addDaysISO(date, PARCHI_VALID_DAYS)
  const time = v.arrived_at || v.created_at ? new Date((v.arrived_at || v.created_at)!).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : ''
  return <article className="slip" aria-label="OPD slip">
    <header className="slip-h">
      <div className="brand-mark" aria-hidden="true">℞</div>
      <div style={{ minWidth: 0 }}><div className="slip-clinic">{L.clinic_name_en}</div><div className="tiny muted">{L.address_en} · OPD slip</div></div>
      <div style={{ textAlign: 'center', marginLeft: 'auto' }}><div className="tiny muted" style={{ textTransform: 'uppercase' }}>Token</div><div className="slip-token">{v.token}</div></div>
    </header>
    <dl className="slip-dl">
      <dt>Patient</dt><dd><b>{v.name}</b> <span className="muted">{ageSex(v)}</span></dd>
      <dt>OP No</dt><dd className="mono">{v.uhid}</dd>
      {v.phone && <><dt>Mobile</dt><dd>{v.phone}</dd></>}
      <dt>Doctor</dt><dd><b>{L.doctor_en}</b></dd>
      <dt>Date</dt><dd>{fmtDate(date)}{time ? ` · ${time}` : ''}</dd>
      <dt>Visit</dt><dd>{TYPE[v.visit_type] || v.visit_type}</dd>
      {v.complaint && <><dt>Complaint</dt><dd>{v.complaint}</dd></>}
    </dl>
    <div className="slip-valid">{v.visit_type === 'emergency' ? <b>Emergency visit</b> : <>
      <b>Parchi valid till {fmtDate(till)}</b>
      <div className="tiny muted">Follow-up with the same parchi is free until this date.</div>
      <div className="tiny muted">इस तारीख तक इसी पर्ची पर दोबारा दिखाना मुफ़्त है।</div></>}</div>
    {v.allergies?.length > 0 && <p className="small" style={{ color: 'var(--sindoor)', fontWeight: 700, marginTop: 8 }}>Allergies: {v.allergies.join(', ')}</p>}
    <footer className="slip-f"><span className="tiny muted grow">Please keep this slip and bring it on your next visit. Reception scans the code.{L.phone ? ` Help: ${L.phone}` : ''}</span><Qr value={v.uhid} size={72} /></footer>
  </article>
}

export default function Slip() {
  const { visitId } = useParams(), nav = useNavigate()
  const q = useAsync(() => api<SlipVisit>(`/visits/${visitId}`), [visitId])
  if (q.loading && !q.data) return <Spinner />
  if (!q.data) return <div className="empty"><b>Could not open this slip</b>{q.error}</div>
  return <div className="stack" style={{ alignItems: 'flex-start', gap: 14 }}>
    <div className="row no-print"><button className="btn primary lg" autoFocus onClick={() => printOnly('slip', 'A6')}><Icon n="print" />Print slip</button><button className="btn lg" onClick={() => nav(-1)}>Back</button></div>
    <SlipSheet v={q.data} />
    {createPortal(<div className="print-root slip-print" style={{ position: 'fixed', left: -10000, top: 0, zIndex: -1 }} aria-hidden="true"><SlipSheet v={q.data} /></div>, document.body)}
  </div>
}
