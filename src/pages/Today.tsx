import { useState } from 'react'
import { api } from '../lib/api'
import { ageSex, istToday } from '../lib/format'
import { Modal, useToast, Field } from '../components/ui'
import { PatientPicker, type Patient, type NewPatient } from '../components/PatientPicker'
import { vitalFlag, type Vitals } from '../../shared/rx'

/** Small dialogs shared by the OPD pages: add to queue (doctor's quick add) and edit vitals. The reception desk itself is OpdDesk. */

export function VitalsBlock({ v, set }: { v: Vitals; set: (v: Vitals) => void }) {
  const F: [keyof Vitals, string, string][] = [['bp', 'BP', '120/80'], ['pulse', 'Pulse', '/min'], ['spo2', 'SpO₂ %', ''], ['temp', 'Temp °F', ''], ['grbs', 'Sugar (GRBS)', 'mg/dL'], ['weight', 'Weight kg', '']]
  return <div className="grid3">{F.map(([k, l, ph]) => <Field key={k} label={l}><input className={'inp ' + vitalFlag(k, v[k])} inputMode={k === 'bp' ? 'text' : 'decimal'} placeholder={ph} value={v[k] || ''} onChange={e => set({ ...v, [k]: e.target.value })} /></Field>)}</div>
}

export function AddToQueue({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [picked, setPicked] = useState<Patient | null>(null), [np, setNp] = useState<NewPatient | null>(null)
  const [complaint, setComplaint] = useState(''), [vitals, setVitals] = useState<Vitals>({}), [busy, setBusy] = useState(false)
  const ready = picked || (np && np.name.trim().length >= 2)
  const save = async () => {
    setBusy(true)
    try {
      const v = await api<any>('/visits', { body: picked ? { patient_id: picked.id, complaint, vitals } : { patient: { ...np, phone: np!.phone || null, address: np!.address || null }, complaint, vitals } })
      toast(`Token ${v.token} given`, 'ok'); onDone()
    } catch (e: any) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  return <Modal title="Add patient to today's queue" width={680} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ready || busy} onClick={save}>Give token</button></>}>
    <div className="stack">
      {picked ? <div className="alert info"><span className="grow"><b>{picked.name}</b> <span className="muted">{ageSex(picked)}, {picked.uhid}</span>{picked.allergies.length > 0 && <><br /><span className="tag red">Allergy: {picked.allergies.join(', ')}</span></>}</span><button className="btn sm" onClick={() => setPicked(null)}>Change</button></div>
        : <PatientPicker onPick={setPicked} onNew={setNp} />}
      <Field label="Complaint (optional)"><input className="inp" value={complaint} onChange={e => setComplaint(e.target.value)} placeholder="e.g. fever for 3 days" /></Field>
      <details><summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Add vitals now</summary><div style={{ marginTop: 10 }}><VitalsBlock v={vitals} set={setVitals} /></div></details>
    </div>
  </Modal>
}

export function VitalsDialog({ v, onClose, onDone }: { v: { id: string; token: number; name: string; vitals?: Vitals; complaint: string | null }; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [vitals, setVitals] = useState<Vitals>(v.vitals || {}), [complaint, setComplaint] = useState(v.complaint || '')
  const save = async () => { try { await api(`/visits/${v.id}`, { method: 'PATCH', body: { vitals, complaint } }); toast('Vitals saved', 'ok'); onDone() } catch (e: any) { toast(e.message, 'err') } }
  return <Modal title={`Token ${v.token}: ${v.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save vitals</button></>}>
    <div className="stack"><Field label="Complaint"><input className="inp" value={complaint} onChange={e => setComplaint(e.target.value)} /></Field><VitalsBlock v={vitals} set={setVitals} /></div>
  </Modal>
}

export { istToday }
