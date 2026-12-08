const $ = (id) => document.getElementById(id)
const store = chrome.storage.local
let basket = [] // profiles collected across pages, until saved or cleared

const say = (text, kind = '') => { $('msg').textContent = text; $('msg').className = kind }
const keyOf = (p) => (p.recruiter_profile_url || p.linkedin_url).toLowerCase()
const persist = () => store.set({ basket })

function render() {
  $('count').textContent = basket.length ? `${basket.length} profile${basket.length > 1 ? 's' : ''} in your list` : 'No profiles yet'
  $('clear').hidden = $('csv').hidden = !basket.length
  $('submit').disabled = !basket.length
  $('list').replaceChildren(...basket.map((p, i) => {
    const li = document.createElement('li'); const box = document.createElement('div')
    const name = Object.assign(document.createElement('input'), { value: p.full_name, placeholder: 'Type the name', title: 'Edit if the name was read wrong' })
    name.onchange = () => { basket[i].full_name = name.value.trim(); persist() }
    const sub = Object.assign(document.createElement('small'), { textContent: [p.current_title, p.location].filter(Boolean).join(' · ') })
    box.append(name, sub)
    if (!p.linkedin_url) box.append(Object.assign(document.createElement('small'), { className: 'warn', textContent: 'No public link yet: open this profile and click the icon again' }))
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: '✕', title: 'Remove' })
    x.onclick = () => { basket.splice(i, 1); persist(); render() }
    li.append(box, x); return li
  }))
}

// same person seen twice (list, then their own page): keep one row and fill the blanks
function merge(found) {
  let added = 0
  for (const p of found) {
    const old = basket.find((b) => keyOf(b) === keyOf(p) || (p.linkedin_url && b.linkedin_url === p.linkedin_url) || (p.recruiter_profile_url && b.recruiter_profile_url === p.recruiter_profile_url))
    if (!old) { basket.push(p); added++ } else for (const k in p) if (!old[k] && p[k]) old[k] = p[k]
  }
  return added
}

async function scan() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!/^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(tab?.url || '')) return say('Open a LinkedIn page to collect profiles from it.')
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrapeProfiles })
  const added = merge(result || [])
  await persist(); render()
  say(result?.length ? `${added} added from this page. Scroll to load more, then click the icon again.` : 'No profiles found on this page. Scroll so they load, then reopen.')
}

/* ---------- CRM ---------- */
async function auth(grant, body) {
  const r = await fetch(`${CONFIG.url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: CONFIG.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const d = await r.json()
  if (!r.ok) throw new Error(d.error_description || d.msg || 'Sign in failed')
  const session = { access: d.access_token, refresh: d.refresh_token, expires: Date.now() + (d.expires_in - 60) * 1000 }
  await store.set({ session }); return session
}
async function token() {
  let { session } = await store.get('session')
  if (!session) return null
  if (Date.now() > session.expires) {
    try { session = await auth('refresh_token', { refresh_token: session.refresh }) } catch { await store.remove('session'); return null }
  }
  return session.access
}
async function api(path, body) {
  const t = await token()
  if (!t) { showSignedIn(false); throw new Error('Please sign in again.') }
  const r = await fetch(`${CONFIG.url}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { apikey: CONFIG.anonKey, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', 'Accept-Profile': 'crm', 'Content-Profile': 'crm' },
  })
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error(d?.message || `Request failed (${r.status})`)
  return d
}
function showSignedIn(yes) { $('login').hidden = yes; $('save').hidden = $('signout').hidden = !yes }

async function loadChoices() {
  const { lastJob = '', lastTag = '' } = await store.get(['lastJob', 'lastTag'])
  const jobs = await api('jobs?select=id,name,job_code,company_name&status=in.(Open,Active)&order=name.asc')
  $('job').replaceChildren(new Option('No job', ''), ...jobs.map((j) => new Option([j.job_code, j.name, j.company_name].filter(Boolean).join(' · '), j.id)))
  $('job').value = jobs.some((j) => j.id === lastJob) ? lastJob : ''
  $('tag').value = lastTag
  const tags = await api('rpc/candidate_tags', {}).catch(() => [])
  $('tags').replaceChildren(...(tags || []).map((t) => new Option(typeof t === 'string' ? t : t.tag)))
}

$('login').onsubmit = async (e) => {
  e.preventDefault(); say('Signing in…')
  try { await auth('password', { email: $('email').value.trim(), password: $('password').value }); $('password').value = ''; showSignedIn(true); await loadChoices(); say('Signed in.', 'ok') }
  catch (err) { say(err.message, 'err') }
}
$('signout').onclick = async () => { await store.remove('session'); showSignedIn(false) }
$('clear').onclick = async () => { basket = []; await persist(); render(); say('') }

$('save').onsubmit = async (e) => {
  e.preventDefault()
  if (basket.some((p) => !p.full_name)) return say('Type the missing name in the list first.', 'err')
  $('submit').disabled = true
  const job = $('job').value; const tag = $('tag').value.trim()
  const total = { new_people: 0, existing: 0, skipped: 0, assigned: 0, requested: 0 }
  try {
    await store.set({ lastJob: job, lastTag: tag })
    while (basket.length) { // saved rows leave the list, so a failure part-way can simply be retried
      const chunk = basket.slice(0, 50)
      const r = await api('rpc/capture_candidates', { p_rows: chunk, p_tag: tag || null, p_job: job || null, p_enrich: $('enrich').checked })
      for (const k in total) total[k] += r[k] || 0
      basket = basket.slice(chunk.length); await persist(); say(`Saving… ${basket.length} left`)
    }
    say(`Saved: ${total.new_people} new, ${total.existing} already in CRM${job ? `, ${total.assigned} added to the job` : ''}${total.requested ? `, ${total.requested} sent for enrichment` : ''}${total.skipped ? `, ${total.skipped} skipped` : ''}.`, 'ok')
  } catch (err) { say(err.message, 'err') }
  render()
}

$('csv').onclick = () => {
  // leading = + - @ would run as a formula in a spreadsheet
  const q = (v) => `"${String(v || '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
  const rows = [['Name', 'LinkedIn Profile Link', 'Recruiter Profile', 'Current Title', 'Location'], ...basket.map((p) => [p.full_name, p.linkedin_url, p.recruiter_profile_url, p.current_title, p.location])]
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' })), download: 'linkedin_profiles.csv' })
  a.click()
}

;(async () => {
  basket = (await store.get('basket')).basket || []
  render()
  try { await scan() } catch (err) { say(`Could not read this page: ${err.message}`, 'err') }
  const signedIn = !!(await token())
  showSignedIn(signedIn)
  if (signedIn) await loadChoices().catch((e) => say(e.message, 'err'))
})()
