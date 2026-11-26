// Voice (Sarvam), voice-to-Rx, lab-report scan and the Settings AI check, against tests/mock-ai.mjs. Run after tests/api-smoke.mjs on the same database (it logs in as the doctor that test creates).
const B = 'http://localhost:8787'; let ck = ''
const call = async (m, p, b) => { const r = await fetch(B + p, { method: m, headers: { 'Content-Type': 'application/json', Origin: B, Cookie: ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t } return { status: r.status, j } }
const ok = (c, m, x) => console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : ' → ' + JSON.stringify(x).slice(0, 300)))
let r = await call('POST', '/api/auth/login', { phone: '9199943818', password: 'Deepak@2026' }); ok(r.status === 200, 'login', r)
const audio = Buffer.alloc(6000, 7).toString('base64')
r = await call('POST', '/api/ai/transcribe', { audio_base64: audio, mime: 'audio/webm', lang: 'hi', seconds: 6 }); ok(r.status === 200 && /bukhar/.test(r.j.text), 'Sarvam transcribes a short Hinglish clip', r)
r = await call('POST', '/api/ai/transcribe', { audio_base64: audio, mime: 'audio/webm', lang: 'hi', seconds: 45 }); ok(r.status === 502, 'clip over 30 s skips Sarvam (mock has no Whisper → clean error)', r)
r = await call('POST', '/api/ai/transcribe', { audio_base64: audio, mime: 'audio/webm', lang: 'hi' }); ok(r.status === 502, 'no duration sent → Sarvam skipped', r)
r = await call('POST', '/api/ai/voice-rx', { transcript: 'teen din se bukhar. BP 120 by 80. Dolo 650 teen baar khane ke baad paanch din.' }); ok(r.status === 200 && r.j.meds[0]?.med.freq === '1-1-1' && r.j.vitals.bp === '120/80' && !r.j.basic, 'voice → Rx draft via AI', r.j)
r = await call('GET', '/api/ai/check'); console.log(JSON.stringify(r.j.providers)); ok(r.status === 200 && r.j.providers.some(p => /Sarvam/.test(p.provider) && p.ok) && r.j.providers.some(p => /OpenAI/.test(p.provider) && p.ok), 'Settings check probes Sarvam and OpenAI', r.j)
r = await call('POST', '/api/patients', { name: 'Scan Test', sex: 'F', age_years: 40, phone: '9000012345' }); const pid = r.j.id
// earlier HbA1c so the comparison works
await call('POST', `/api/patients/${pid}/labs`, { items: [{ test: 'HbA1c', value: '7.0', unit: '%', date: '2026-05-01' }] })
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
r = await call('POST', '/api/ai/scan', { patient_id: pid, image: png }); ok(r.status === 200 && r.j.labs.length === 2 && r.j.comparison.find(c => c.test === 'HbA1c')?.previous?.value, 'lab scan: values + comparison with earlier HbA1c', r)
console.log(JSON.stringify(r.j.comparison))
const docId = r.j.document_id
r = await call('POST', `/api/patients/${pid}/labs`, { items: r.j.labs.map(l => ({ test: l.test, value: l.value, unit: l.unit, flag: l.flag, date: '2026-11-20' })), document_id: docId, source: 'scan' }); ok(r.status === 200, 'scan values saved to patient trends', r)
r = await call('GET', '/api/ai/documents?kind=lab_report&q=Scan'); ok(r.j.length === 1 && r.j[0].extracted.labs.length === 2, 'lab report listed on Labs screen', r.j)
r = await call('GET', `/api/patients/${pid}`); ok(r.j.labs.some(l => l.test === 'TSH' && l.value_num === 8.2), 'TSH trend point on patient', r.j.labs)
r = await call('POST', '/api/ai/scan', { patient_id: pid, image: 'data:text/plain;base64,AAAA' }); ok(r.status === 400, 'scan rejects non-image', r)
const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%%EOF').toString('base64')
r = await call('POST', '/api/ai/scan', { patient_id: pid, image: pdf }); ok(r.status === 200, 'scan accepts a PDF', r)
r = await call('POST', '/api/ai/patient-intake', { image: png }); ok(r.status === 200 && r.j.phone === '9876543210', 'intake from a slip photo', r)
const log = await (await fetch('http://localhost:9101/__log')).json(); console.log(JSON.stringify(log.filter(l => l.url === '/speech-to-text')))
