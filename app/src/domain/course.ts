// Quasar · designed and built by Haze
/* The induction course, "Welcome to Legacy", and its game. Both are generated from the same
   constants the rest of the app runs on — shift times, the breaks, leave, the commission
   bands, the conduct deduction — so a change to any of them shows up in the course the same
   day, and a question can never ask about something the course does not say. The wrong
   answers are lifted from elsewhere in the course rather than invented. */
import { BREAKS, BREAK_ALLOWANCE, BREAK_EDGE, COMM_CAP, COMM_DOCK_EACH, CUR, CUR_COMM, DEAL_TIERS, FLOOR_OUT_MAX, JLL, SPIN_EVERY, SPIN_TYPES, WARN_LIMIT, breakDef } from './constants'
import { dur } from './dates'
import { pct, usd } from './money'
import { commissionFor, tierLabel } from './sales'

export interface CourseShift { name: string; start: string; end: string; spanMin: number }
export interface CourseFacts { shifts: CourseShift[]; fullDayMin: number }

/* ---- the text: "## " is a heading, "- " a bullet, a blank line a paragraph ---- */
export function welcomeCourseBody(f: CourseFacts) {
  const shifts = f.shifts.map(x => `- ${x.name}: ${x.start} to ${x.end} (${x.spanMin / 60} hours on site)`).join('\n')
  const breaks = BREAKS.map(b => `- ${b.name}: ${b.mins} minutes`).join('\n')
  const tiers = DEAL_TIERS.map(t => `- ${tierLabel(t)} deals: ${usd(t.rate)} each${t.from === 1 ? '' : `, so ${usd(commissionFor(t.from))} at ${t.from}`}`).join('\n')
  return [
    '## What we do here',
    'We sell, over the phone, into the United States. The day is built around calls: you are on the floor, on the phones, and the closes you log are what the month is measured by.',
    'Your job is to work your leads, close what can be closed, and log every close honestly the moment it lands.',
    '',
    '## Your hours',
    'The working week is Monday to Friday, plus two Saturdays a month that your supervisor assigns. Friday is not the weekly rest day here; Sunday is, which is why hours worked on a Sunday are paid at a higher rate.',
    'There are three shifts. You will be told which one you are on, and it shows on your card in HR:',
    shifts,
    `A shift is nine hours on site. Take off the breaks below and a full working day comes to ${dur(f.fullDayMin)}.`,
    'Clock yourself in when you arrive and out when you leave, from Operations › Today. Nobody else may do it for you.',
    '',
    '## Breaks',
    `You have ${BREAK_ALLOWANCE} minutes a shift, unpaid, split into four:`,
    breaks,
    'Start and stop each one yourself. Only the time you actually take comes off your pay, so if you come back early you keep the difference.',
    'Two rules worth knowing before your first shift:',
    '- In the first two hours only the RR is open. The rest unlock after that, and nothing is available in the last two hours.',
    '- Only two people can be off the floor at once. If two are already out, wait.',
    'Break 1 has to be finished before Break 2 opens.',
    '',
    '## Training and meetings',
    'Training and Meeting are set by a supervisor, not by you. They are paid, and they do not come out of your break allowance. Ask if you need one.',
    '',
    '## Getting paid',
    'Basic pay is a monthly figure, set for you and visible under Books › What you are owed.',
    'It is reduced only for scheduled time you did not work and that was not covered by approved leave. Approved paid leave costs you nothing.',
    'Overtime is paid on top: at least 125% of your normal rate on an ordinary day, and at least 150% for hours on the weekly holiday or a public holiday. Overtime needs your agreement.',
    'Everything in the app is gross - tax and social security are not applied here.',
    '',
    '## Commission',
    `Commission is earned on cleared deals and paid in ${CUR_COMM}. The band you land in sets the rate for every deal that month, not just the ones above the line:`,
    tiers,
    'So the tenth deal of a month is worth far more than the ninth. Log each close in Operations › Plus as it happens, with the deal id and the client id.',
    'Every five OB or Fish closes earns a spin on the wheel.',
    'Commission is filed by payroll and approved before it is owed. Until then it shows as expected, not earned.',
    '',
    '## Time off',
    `Annual leave is ${JLL.ANNUAL} days a year, rising to ${JLL.ANNUAL_5Y} after five years with us. Weekly holidays and public holidays inside a leave are not counted against it.`,
    `Sick leave is ${JLL.SICK} days a year on a doctor's report, renewable by another ${JLL.SICK_EXT}.`,
    `There is also maternity (${JLL.MATERNITY_W} weeks), paternity (${JLL.PATERNITY} days) and pilgrimage leave after five years.`,
    'Request leave yourself from HR › Leave. It goes to your supervisor and comes off your balance only once approved - a pending request changes nothing.',
    '',
    '## Conduct',
    'A documented verbal warning is a record of a conversation and affects nothing else.',
    `A written warning counts. Three live ones are grounds for dismissal without notice, and each one that stands docks ${pct(COMM_DOCK_EACH)} of your commission.`,
    `That deduction is capped at ${pct(COMM_CAP)} no matter how many are live, so at least ${pct(1 - COMM_CAP)} of what you earned is always paid. It comes off the commission only - basic pay, overtime and leave are untouched. Warnings age out after twelve months.`,
    "Clocking in, clocking out or running a break under somebody else's name is a written warning. So is using Training or Meeting to sit out of the queue.",
    '',
    '## Where things live',
    '- Operations: clock in and out, breaks, log closes, the board, your commission, the wheel, announcements',
    '- HR: the directory, your timesheet, leave, conduct, and L&D - this course and whatever else you are put on',
    '- Books: what you are owed this month',
    '- IT: the floor plan, your desk, and raising a ticket if your kit fails',
  ].join('\n')
}

/* ---- the game ---- */
export interface Question {
  q: string
  /** multiple choice: the options, with c the right one (always 0 as written; shuffled when dealt) */
  a?: string[]
  /** true/false: c is 0 for true, 1 for false */
  tf?: boolean
  /** type the answer: any of these, compared loosely */
  blank?: string[]
  c?: number
  why: string
  /** a harder, scenario wording used in the boss round */
  boss?: string
}
export interface Chapter { name: string; qs: Question[] }
export interface Quiz { name: string; chapters: Chapter[] }

export function welcomeCourseQuiz(f: CourseFacts): Quiz {
  const sh = f.shifts
  const hrs = Math.round(sh[0].spanMin / 60)
  const full = dur(f.fullDayMin)
  const edge = BREAK_EDGE / 60
  const rr = breakDef('rr'), b1 = breakDef('b1'), b2 = breakDef('b2'), lu = breakDef('lunch')
  const t1 = DEAL_TIERS[0], t2 = DEAL_TIERS[1], tTop = DEAL_TIERS[DEAL_TIERS.length - 1]
  const dl = (x: number) => `${x} deal${x === 1 ? '' : 's'}`

  /* one question per shift, with the other two shifts as the wrong answers */
  const shiftQs: Question[] = sh.map((x, i) => {
    const opts = [`${x.start} to ${x.end}`, ...sh.filter((_, j) => j !== i).map(y => `${y.start} to ${y.end}`)]
    if (opts.length < 4) opts.push(`${x.start} to ${sh[(i + 1) % sh.length].end}`)
    return { q: `What hours is ${x.name}?`, a: opts, c: 0, why: `${x.name} runs ${x.start} to ${x.end}, ${hrs} hours on site.` }
  })
  /* one per break, the other lengths as the wrong answers */
  const breakQs: Question[] = BREAKS.map(b => {
    const o = [15, 30, 45, 60, 75].filter(m => m !== b.mins)
    return { q: `How long is the ${b.name}?`, a: [`${b.mins} minutes`, `${o[0]} minutes`, `${o[1]} minutes`, `${o[2]} minutes`], c: 0,
      why: `The ${b.name} is ${b.mins} minutes.`, boss: `You are back from the ${b.name}. How many minutes should have gone?` }
  })
  /* the bands, each against the other rates on the table */
  const tierQs: Question[] = DEAL_TIERS.map((t, i): Question => {
    const o = DEAL_TIERS.filter((_, j) => j !== i)
    return { q: `You clear ${dl(t.from)} this month. What is each one worth?`, a: [usd(t.rate), usd(o[0].rate), usd(o[1].rate), usd(o[2].rate)], c: 0,
      why: `The ${tierLabel(t)} band pays ${usd(t.rate)} on every deal that month.`, boss: `You end the month on ${dl(t.from)} cleared. What is each one paid at?` }
  }).slice(0, 4).concat([
    { q: `At ${dl(tTop.from)} the month is worth`, a: [usd(commissionFor(tTop.from)), usd(commissionFor(DEAL_TIERS[4].from)), usd(commissionFor(t2.from)), usd(tTop.rate * 10)], c: 0,
      why: `${dl(tTop.from)} at ${usd(tTop.rate)} each is ${usd(commissionFor(tTop.from))}.` },
  ])

  return { name: 'Welcome to Legacy', chapters: [
    { name: 'What we do here', qs: [
      { q: 'Legacy sells', a: ['over the phone, into the United States', 'in person, across Jordan', 'by email, into the United States', 'over the phone, across the Gulf'], c: 0, why: 'We sell over the phone into the United States.' },
      { q: 'The month is measured by', a: ['the closes you log', 'the hours you sit at your desk', 'the leads you are given', 'the calls you dial'], c: 0, why: 'The closes you log are what the month is measured by.', boss: 'Two reps work the same hours and dial the same number of calls. What separates their month?' },
      { q: 'A close should be logged', a: ['the moment it lands', 'at the end of your shift', 'at the end of the week', 'once payroll asks for it'], c: 0, why: 'Log every close honestly the moment it lands.', boss: 'You close a deal an hour before you clock out. When does it go in?' },
      { q: 'True or false: your job is to work your leads, close what can be closed, and log every close honestly.', tf: true, c: 0, why: 'That is the job, in one line.' },
      { q: 'The day here is built around', a: ['calls', 'paperwork', 'email follow-up', 'walk-in appointments'], c: 0, why: 'The day is built around calls: you are on the floor, on the phones.' },
      { q: 'True or false: it is fine to log a close that has not landed yet and correct it later.', tf: true, c: 1, why: 'Log every close honestly the moment it lands.', boss: 'A deal looks certain but has not landed. Do you log it now?' },
    ] },
    { name: 'Your hours', qs: shiftQs.concat([
      { q: 'The working week is', a: ['Monday to Friday, plus two Saturdays a month', 'Sunday to Thursday', 'Monday to Friday, with no Saturdays', 'Monday to Saturday every week'], c: 0, why: 'Monday to Friday, plus two Saturdays a month that your supervisor assigns.' },
      { q: 'Who assigns the two Saturdays?', a: ['your supervisor', 'you pick them yourself', 'payroll', 'they rotate automatically'], c: 0, why: 'Your supervisor assigns them.' },
      { q: 'The weekly rest day here is', a: ['Sunday', 'Friday', 'Saturday', "there isn't one"], c: 0, why: 'Friday is not the weekly rest day here; Sunday is.', boss: 'Hours worked on which day are paid at the higher rate because it is the weekly rest day?' },
      { q: 'A shift is ____ hours on site.', blank: [String(hrs), `${hrs} hours`, `${hrs}h`], why: `A shift is ${hrs} hours on site.` },
      { q: 'Take the breaks off a shift and a full working day comes to', a: [full, dur(hrs * 60), dur(hrs * 60 - 30), dur(hrs * 60 - 120)], c: 0, why: `${hrs} hours on site less ${BREAK_ALLOWANCE} minutes of break is ${full}.`, boss: 'Your basic pay is measured against a full working day. How long is that day?' },
      { q: 'You clock yourself in and out from', a: ['Operations › Today', 'Books › What you are owed', 'Operations › Plus', 'HR › Conduct'], c: 0, why: 'Clock in and out from Operations › Today.' },
      { q: 'True or false: a colleague may clock you in if you are running late.', tf: true, c: 1, why: 'Nobody else may do it for you.' },
    ]) },
    { name: 'Breaks', qs: breakQs.concat([
      { q: 'How much break do you get a shift, in total?', a: [`${BREAK_ALLOWANCE} minutes`, '60 minutes', '45 minutes', '90 minutes'], c: 0, why: `${BREAKS.map(b => `${b.name} ${b.mins}`).join(' + ')} = ${BREAK_ALLOWANCE} minutes.` },
      { q: 'Your break time is', a: ['unpaid', 'paid', 'paid after the first hour', 'paid on Saturdays only'], c: 0, why: `You have ${BREAK_ALLOWANCE} minutes a shift, unpaid.` },
      { q: `You take a ${lu.mins}-minute ${lu.name} but come back after 20 minutes. What happens?`, a: ['you keep the difference - only what you took comes off', `the full ${lu.mins} minutes still comes off`, 'the spare 10 minutes is added to your next break', 'it is rounded up to the nearest half hour'], c: 0, why: 'Only the time you actually take comes off, so coming back early keeps the difference.' },
      { q: `In the first ${edge} hours of a shift, which break is open?`, a: [rr.name, b1.name, lu.name, 'all of them'], c: 0, why: `In the first ${edge} hours only the ${rr.name} is open.`, boss: 'You clocked in an hour ago and want to step off the floor. Which break can you take?' },
      { q: `In the last ${edge} hours of a shift`, a: ['nothing is available', `only the ${rr.name} is available`, `only ${lu.name} is available`, 'everything is still available'], c: 0, why: `Nothing is available in the last ${edge} hours.` },
      { q: 'How many people can be off the floor at once?', a: [String(FLOOR_OUT_MAX), '3', '4', 'as many as need to be'], c: 0, why: `Only ${FLOOR_OUT_MAX} people can be off the floor at once. If ${FLOOR_OUT_MAX} are already out, wait.`, boss: `${FLOOR_OUT_MAX} colleagues are already on break and you are due yours. What do you do?` },
      { q: 'Which has to be finished before the other opens?', a: [`${b1.name} before ${b2.name}`, `${b2.name} before ${b1.name}`, `${lu.name} before ${b1.name}`, `${rr.name} before ${lu.name}`], c: 0, why: `${b1.name} has to be finished before ${b2.name} opens.` },
      { q: 'Who starts and stops your breaks?', a: ['you do', 'your supervisor', 'they run automatically on a timer', 'payroll, from the roster'], c: 0, why: 'Start and stop each one yourself.' },
    ]) },
    { name: 'Training and meetings', qs: [
      { q: 'Training and Meeting are set by', a: ['a supervisor', 'you, when you need one', 'payroll', 'whoever is on the floor'], c: 0, why: 'Training and Meeting are set by a supervisor, not by you.' },
      { q: 'Time in Training or Meeting is', a: ['paid', 'unpaid', 'paid only if it runs over an hour', 'taken off your annual leave'], c: 0, why: 'They are paid.' },
      { q: `True or false: time in a meeting comes out of your ${BREAK_ALLOWANCE} minutes of break.`, tf: true, c: 1, why: 'They do not come out of your break allowance.', boss: 'You spend 40 minutes in a meeting. How much of your break allowance is left?' },
      { q: 'You think you need training. What do you do?', a: ['ask - a supervisor sets it', 'set the status yourself', 'raise a ticket with IT', 'request it as leave'], c: 0, why: 'They are set by a supervisor, not by you. Ask if you need one.' },
      { q: 'Which of these is NOT true of Training and Meeting?', a: ['they come out of your break allowance', 'they are set by a supervisor', 'they are paid', 'you ask if you need one'], c: 0, why: 'They are paid, set by a supervisor, and do not come out of your break allowance.' },
      { q: 'Sitting in Training so you can stop taking calls is', a: ['a written warning', 'allowed if you are behind', 'a verbal warning', "your supervisor's call"], c: 0, why: 'Using Training or Meeting to sit out of the queue is a written warning.' },
    ] },
    { name: 'Getting paid', qs: [
      { q: 'Basic pay is', a: ['a monthly figure set for you', 'an hourly rate', 'a share of what you close', 'a daily rate for days worked'], c: 0, why: 'Basic pay is a monthly figure, set for you.' },
      { q: 'You find what you are owed under', a: ['Books › What you are owed', 'Operations › Today', 'Operations › Commission', 'HR › Directory'], c: 0, why: 'It is visible under Books › What you are owed.' },
      { q: 'Basic pay is reduced for', a: ['scheduled time you did not work and was not covered by approved leave', 'any day you were not on the floor', 'days you took a full break allowance', 'closes that did not clear'], c: 0, why: 'It is reduced only for scheduled time not worked and not covered by approved leave.', boss: 'You were off on approved paid leave for three days. What comes off your basic pay?' },
      { q: 'Approved paid leave costs you', a: ['nothing', 'a day of basic pay each day', 'half a day of basic pay each day', 'your commission for the month'], c: 0, why: 'Approved paid leave costs you nothing.' },
      { q: 'Overtime on an ordinary day is paid at at least', a: ['125% of your normal rate', '150% of your normal rate', '100% of your normal rate', '175% of your normal rate'], c: 0, why: 'At least 125% of your normal rate on an ordinary day.' },
      { q: 'Overtime on the weekly holiday or a public holiday is paid at at least', a: ['150% of your normal rate', '125% of your normal rate', '200% of your normal rate', '100% of your normal rate'], c: 0, why: 'At least 150% for hours on the weekly holiday or a public holiday.', boss: 'You work four hours on a Sunday. Which overtime rate applies?' },
      { q: 'True or false: overtime can be worked without your agreement.', tf: true, c: 1, why: 'Overtime needs your agreement.' },
      { q: 'The figures in the app are', a: ['gross - tax and social security are not applied', 'net of tax and social security', 'net of tax only', 'net of social security only'], c: 0, why: 'Everything in the app is gross.' },
    ] },
    { name: 'Commission', qs: tierQs.concat([
      { q: 'Commission is earned on', a: ['cleared deals', 'every deal you log', 'hours on the phones', 'calls dialled'], c: 0, why: 'Commission is earned on cleared deals.' },
      { q: 'Commission is paid in', a: [CUR_COMM, CUR, 'either, your choice', 'JOD then converted'], c: 0, why: `Commission is paid in ${CUR_COMM}.` },
      { q: 'The band you land in sets the rate for', a: ['every deal that month', "only the deals above the band's line", "next month's deals", 'the deals your supervisor approves'], c: 0, why: 'The band sets the rate for every deal that month, not just the ones above the line.', boss: `You cross from ${tierLabel(t1)} into ${tierLabel(t2)}. What happens to the deals you already closed this month?` },
      { q: 'So the tenth deal of a month is worth', a: ['far more than the ninth', 'the same as the ninth', 'less than the ninth', 'double every deal before it'], c: 0, why: 'Crossing into a band lifts the rate on the whole month, so the tenth deal is worth far more than the ninth.' },
      { q: 'You log a close in', a: ['Operations › Plus', 'Books › What you are owed', 'Operations › Today', 'HR › L&D'], c: 0, why: 'Log each close in Operations › Plus as it happens.' },
      { q: 'What goes in with a close?', a: ['the deal id and the client id', 'the deal id only', 'the client id only', "the client's phone number"], c: 0, why: 'Log it with the deal id and the client id.' },
      { q: `Every ____ ${SPIN_TYPES.join(' or ')} closes earns a spin on the wheel.`, blank: [String(SPIN_EVERY)], why: `Every ${SPIN_EVERY} ${SPIN_TYPES.join(' or ')} closes earns a spin.` },
      { q: 'Until payroll files it and it is approved, your commission shows as', a: ['expected, not earned', 'owed', 'pending payment', 'paid'], c: 0, why: 'Commission is filed by payroll and approved before it is owed. Until then it shows as expected, not earned.' },
    ]) },
    { name: 'Time off', qs: [
      { q: 'Annual leave is', a: [`${JLL.ANNUAL} days a year`, `${JLL.ANNUAL_5Y} days a year`, `${JLL.SICK} days a month`, '10 days a year'], c: 0, why: `Annual leave is ${JLL.ANNUAL} days a year.` },
      { q: 'After five years with us, annual leave rises to', a: [`${JLL.ANNUAL_5Y} days`, `${JLL.ANNUAL} days`, '28 days', `${JLL.PATERNITY} days`], c: 0, why: `It rises to ${JLL.ANNUAL_5Y} days after five years.`, boss: 'You have been here six years. How many days of annual leave do you get?' },
      { q: 'A weekly holiday or a public holiday that falls inside your leave is', a: ['not counted against it', 'counted against it', 'counted at half a day', "added to next year's balance"], c: 0, why: 'Weekly holidays and public holidays inside a leave are not counted against it.' },
      { q: `Sick leave is ${JLL.SICK} days a year on`, a: ["a doctor's report", 'your word', "a supervisor's say-so", 'a note from payroll'], c: 0, why: `Sick leave is ${JLL.SICK} days a year on a doctor's report.` },
      { q: 'Sick leave is renewable by another', a: [`${JLL.SICK_EXT} days`, `${JLL.ANNUAL_5Y} days`, `${JLL.PATERNITY} days`, '7 days'], c: 0, why: `Renewable by another ${JLL.SICK_EXT} days.` },
      { q: 'Maternity leave is', a: [`${JLL.MATERNITY_W} weeks`, `${JLL.MATERNITY_W} days`, `${JLL.ANNUAL} weeks`, `${JLL.PATERNITY} weeks`], c: 0, why: `Maternity is ${JLL.MATERNITY_W} weeks.` },
      { q: 'Paternity leave is', a: [`${JLL.PATERNITY} days`, `${JLL.MATERNITY_W} days`, `${JLL.ANNUAL} days`, '1 day'], c: 0, why: `Paternity is ${JLL.PATERNITY} days.` },
      { q: 'Pilgrimage leave is available', a: ['after five years', 'from your first day', 'after one year', 'after ten years'], c: 0, why: 'There is pilgrimage leave after five years.' },
      { q: 'You request leave', a: ['yourself, from HR › Leave', 'through your supervisor, who files it', 'through payroll', 'by email to HR'], c: 0, why: 'Request leave yourself from HR › Leave.' },
      { q: 'Leave comes off your balance', a: ['only once approved', 'as soon as you request it', 'once the day passes', 'at the end of the month'], c: 0, why: 'It comes off your balance only once approved - a pending request changes nothing.', boss: 'You requested three days and nobody has answered yet. What has come off your balance?' },
    ] },
    { name: 'Conduct', qs: [
      { q: 'A documented verbal warning', a: ['is a record of a conversation and affects nothing else', 'counts towards dismissal', 'docks your commission', 'docks your basic pay'], c: 0, why: 'A documented verbal warning is a record of a conversation and affects nothing else.' },
      { q: 'How many live written warnings are grounds for dismissal without notice?', a: [String(WARN_LIMIT), '2', '4', '5'], c: 0, why: `${WARN_LIMIT} live written warnings are grounds for dismissal without notice.` },
      { q: 'Each live written warning docks ____ of your commission.', blank: [pct(COMM_DOCK_EACH), String(COMM_DOCK_EACH * 100)], why: `Each one that stands docks ${pct(COMM_DOCK_EACH)} of your commission.` },
      { q: 'However many warnings are live, the deduction stops at', a: [`${pct(COMM_CAP)} of your commission`, `${pct(COMM_CAP)} of your basic pay`, 'all of your commission', 'half of your commission'], c: 0, why: `The deduction is capped at ${pct(COMM_CAP)} of your commission.`, boss: `You have ${WARN_LIMIT} live warnings and cleared ${tTop.from} deals. How much of that commission is still paid?` },
      { q: 'So at least ____ of what you earned is always paid.', blank: [pct(1 - COMM_CAP), String((1 - COMM_CAP) * 100)], why: `The deduction never passes ${pct(COMM_CAP)}, so at least ${pct(1 - COMM_CAP)} is always paid.` },
      { q: 'The conduct deduction comes off', a: ['commission only', 'commission and basic pay', 'basic pay only', 'commission, overtime and leave'], c: 0, why: 'It comes off the commission only - basic pay, overtime and leave are untouched.' },
      { q: 'Warnings age out after', a: ['twelve months', 'six months', 'three months', 'never'], c: 0, why: 'Warnings age out after twelve months.' },
      { q: "Clocking in under somebody else's name is", a: ['a written warning', 'a verbal warning', 'a deduction from basic pay', 'dealt with informally'], c: 0, why: "Clocking in, clocking out or running a break under somebody else's name is a written warning.", boss: `A colleague asks you to start their ${b1.name} for them. What is that?` },
      { q: 'Using Training or Meeting to sit out of the queue is', a: ['a written warning', 'allowed if you are behind', 'a verbal warning', "a matter for your supervisor's discretion"], c: 0, why: 'Using Training or Meeting to sit out of the queue is a written warning.' },
    ] },
    { name: 'Where things live', qs: [
      { q: 'Where do you clock in and out and take breaks?', a: ['Operations', 'Books', 'HR', 'IT'], c: 0, why: 'Operations - Today has your clock and your breaks.' },
      { q: 'Where do you log closes and see the board?', a: ['Operations', 'HR', 'Books', 'IT'], c: 0, why: 'Operations - Plus.' },
      { q: 'Where do you find what you are owed this month?', a: ['Books', 'Operations', 'HR', 'IT'], c: 0, why: 'Books.' },
      { q: 'Your headset has died. Where do you raise a ticket?', a: ['IT', 'HR', 'Operations', 'Books'], c: 0, why: 'IT - the floor plan, your desk, and raising a ticket if your kit fails.' },
      { q: 'Where are notices and company holidays posted?', a: ['Operations › Announcements', 'HR › L&D', 'HR › Directory', 'Books › Docs'], c: 0, why: 'Operations › Announcements.' },
      { q: 'Where do you request leave and find this course?', a: ['HR', 'Operations', 'Books', 'IT'], c: 0, why: 'HR - Leave, and L&D for this course and whatever else you are put on.' },
      { q: 'Where is the wheel?', a: ['Operations', 'Books', 'HR', 'IT'], c: 0, why: 'Operations: log closes, see the board, your commission, the wheel.', boss: 'You have earned a spin. Which group do you open?' },
    ] },
  ] }
}

/* The generated courses, by the key stored on the course row. */
export const QUIZZES: Record<string, (f: CourseFacts) => Quiz> = { welcome: welcomeCourseQuiz }
export const BODIES: Record<string, (f: CourseFacts) => string> = { welcome: welcomeCourseBody }

export const GM_LIVES = 3, GM_BOSS_LIVES = 5, GM_BOSS_N = 40

export function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
  return a
}
const loose = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9%.]/g, '')
export const blankMatches = (q: Question, typed: string) => (q.blank ?? []).some(a => loose(a) === loose(typed))
export const rightAnswer = (q: Question) => q.blank ? q.blank[0] : q.tf ? (q.c === 0 ? 'True' : 'False') : q.a![q.c!]
