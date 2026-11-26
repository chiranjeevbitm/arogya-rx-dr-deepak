// Fake Sarvam + OpenAI on :9101 for tests/ai-e2e.mjs. Start the app with SARVAM_API_KEY=test-sarvam-key SARVAM_BASE_URL=http://localhost:9101 OPENAI_API_KEY=x OPENAI_BASE_URL=http://localhost:9101/v1
import http from 'node:http'
const log = []
const srv = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const buf = Buffer.concat(chunks)
  const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  if (req.url === '/__log') return send(200, log)
  if (req.url === '/speech-to-text') {
    const txt = buf.toString('latin1')
    const entry = { url: req.url, key: req.headers['api-subscription-key'], model: /name="model"\r\n\r\n([^\r]+)/.exec(txt)?.[1], mode: /name="mode"\r\n\r\n([^\r]+)/.exec(txt)?.[1], file: /filename="([^"]+)"/.exec(txt)?.[1], ctype: /Content-Type: ([^\r]+)/.exec(txt.slice(txt.indexOf('filename')))?.[1], bytes: buf.length }
    log.push(entry)
    if (entry.key !== 'test-sarvam-key') return send(403, { error: { message: 'Invalid API key', code: 'invalid_api_key_error' } })
    return send(200, { request_id: 'r1', transcript: 'teen din se bukhar. BP 120 by 80. Dolo 650 teen baar khane ke baad paanch din.', language_code: 'hi-IN' })
  }
  if (req.url.endsWith('/responses')) {
    const j = JSON.parse(buf.toString()); const name = j.text.format.name
    log.push({ url: req.url, schema: name, hasImage: JSON.stringify(j.input).includes('input_image') })
    let out
    if (name === 'ping') out = { ok: true }
    else if (name === 'medical_document') out = { doc_type: 'lab_report', legible: true, doc_date: '2026-11-20', source_name: 'Test Path Lab', diagnoses: ['Hypothyroidism'], allergies: [], medicines: [], labs: [{ test: 'TSH', value: '8.2', unit: 'mIU/L', ref_range: '0.4-4.0', flag: 'high' }, { test: 'HbA1c', value: '6.1', unit: '%', ref_range: '4-5.6', flag: 'high' }], notes: '', interpretation: { summary: 'TSH raised.', abnormal: [{ test: 'TSH', value: '8.2', note: 'High', severity: 'moderate' }], trend: [], watch: ['Recheck TSH in 6 weeks'] } }
    else if (name === 'rx_draft') out = { complaints: 'Fever 3 days', diagnosis: 'Viral fever', exam_notes: '', vitals: { bp: '120/80', pulse: '', spo2: '', temp: '', rr: '', grbs: '', weight: '' }, meds: [{ name: 'Dolo', strength: '650 mg', form: 'TAB', dose: '1', freq: '1-1-1', timing: 'after', days: 5, duration_text: '', instructions: '' }], investigations: ['CBC'], advice: ['Fluids'], follow_up_days: 3 }
    else if (name === 'patient_form') out = { name: 'Ramesh Kumar', sex: 'M', age_years: 45, phone: '9876543210', address: 'Bochaha', allergies: [] }
    else out = {}
    return send(200, { output_text: JSON.stringify(out), usage: { input_tokens: 10, output_tokens: 10 } })
  }
  send(404, { error: { message: 'nope ' + req.url } })
})
srv.listen(9101, () => console.log('mock on 9101'))
