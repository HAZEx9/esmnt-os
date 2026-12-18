// Quasar · designed and built by Haze
/* US calling rules for debt relief leads (TCPA and the FTC Telemarketing Sales Rule):
   call only someone who agreed to be called, and only between 8 AM and 9 PM where they are.
   A lead's state gives its time zones; a state that spans two zones must be inside the window
   in both. With no state, the window that is safe everywhere in the lower 48 is used. */

const ZONES: Record<string, string[]> = {
  AL: ['America/Chicago'], AK: ['America/Anchorage', 'America/Adak'], AZ: ['America/Phoenix'], AR: ['America/Chicago'],
  CA: ['America/Los_Angeles'], CO: ['America/Denver'], CT: ['America/New_York'], DE: ['America/New_York'],
  DC: ['America/New_York'], FL: ['America/New_York', 'America/Chicago'], GA: ['America/New_York'], HI: ['Pacific/Honolulu'],
  ID: ['America/Boise', 'America/Los_Angeles'], IL: ['America/Chicago'], IN: ['America/Indiana/Indianapolis', 'America/Chicago'],
  IA: ['America/Chicago'], KS: ['America/Chicago', 'America/Denver'], KY: ['America/New_York', 'America/Chicago'],
  LA: ['America/Chicago'], ME: ['America/New_York'], MD: ['America/New_York'], MA: ['America/New_York'],
  MI: ['America/Detroit', 'America/Chicago'], MN: ['America/Chicago'], MS: ['America/Chicago'],
  MO: ['America/Chicago'], MT: ['America/Denver'], NE: ['America/Chicago', 'America/Denver'],
  NV: ['America/Los_Angeles', 'America/Denver'], NH: ['America/New_York'], NJ: ['America/New_York'],
  NM: ['America/Denver'], NY: ['America/New_York'], NC: ['America/New_York'], ND: ['America/Chicago', 'America/Denver'],
  OH: ['America/New_York'], OK: ['America/Chicago'], OR: ['America/Los_Angeles', 'America/Boise'],
  PA: ['America/New_York'], RI: ['America/New_York'], SC: ['America/New_York'], SD: ['America/Chicago', 'America/Denver'],
  TN: ['America/Chicago', 'America/New_York'], TX: ['America/Chicago', 'America/Denver'], UT: ['America/Denver'],
  VT: ['America/New_York'], VA: ['America/New_York'], WA: ['America/Los_Angeles'], WV: ['America/New_York'],
  WI: ['America/Chicago'], WY: ['America/Denver'], PR: ['America/Puerto_Rico'],
}
const LOWER48 = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles']
const OPEN = 8, CLOSE = 21

function hourIn(zone: string, now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now)
  const h = Number(parts.find(p => p.type === 'hour')?.value ?? 0), m = Number(parts.find(p => p.type === 'minute')?.value ?? 0)
  return h + m / 60
}
function timeIn(zone: string, now: Date) {
  return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(now)
}

export interface CallCheck {
  /** may an agent call this lead right now */
  call: boolean
  /** may an agent text this lead right now */
  text: boolean
  /** why not, in a sentence the agent can read; '' when both are fine */
  reason: string
  /** the lead's local time, e.g. "7:42 PM CST", or '' with no known state */
  local: string
}

export function callCheck(lead: { state?: string | null; consent_calls?: boolean | null; consent_sms?: boolean | null }, now = new Date()): CallCheck {
  const st = String(lead.state ?? '').trim().toUpperCase()
  const zones = ZONES[st] ?? LOWER48
  const inHours = zones.every(z => { const h = hourIn(z, now); return h >= OPEN && h < CLOSE })
  const local = ZONES[st] ? timeIn(zones[0], now) : ''
  const hoursWhy = ZONES[st]
    ? `It is ${local} in ${st}; calls and texts only between 8 AM and 9 PM their time.`
    : 'Their state is not on file, so calls and texts are allowed only while it is 8 AM to 9 PM across the whole US. Add the state.'
  const callOk = !!lead.consent_calls && inHours
  const textOk = !!lead.consent_sms && inHours
  const reason = !lead.consent_calls ? 'Do not call: this lead has not agreed to be called.' + (lead.consent_sms ? '' : ' No texts either.')
    : !inHours ? hoursWhy : ''
  return { call: callOk, text: textOk, reason, local }
}
