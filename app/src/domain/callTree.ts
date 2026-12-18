// Quasar · designed and built by Haze
/* The Tree: the call script as a branching tree an agent follows live during a call.
   Each node is one moment of the call: what to say, a note for the agent, and the branches
   that can follow (what the caller said or chose). An objection is a branch too; it answers
   and then jumps back into the flow (goto). A node with no parent is the root of one call
   type (debt settlement, debt validation). Pure: no React, no database. */

export type NodeKind = 'step' | 'objection' | 'close' | 'end'
export const KIND_NAMES: Record<NodeKind, string> = { step: 'Step', objection: 'Objection', close: 'Close', end: 'End of call' }

export interface TreeNode {
  id: string
  parent_id: string | null
  kind: NodeKind
  /** the branch as the agent picks it: what the caller said or chose */
  label: string
  /** the step's own name, at the top of the panel */
  title: string
  /** what the agent says */
  say: string
  /** for the agent only */
  tip: string
  /** after this, carry on from that node */
  goto_id: string | null
  sort: number
}

export type Section = 'script' | 'rebuttal' | 'method'
export const SECTIONS: { id: Section; name: string; one: string }[] = [
  { id: 'script', name: 'Scripts', one: 'script' },
  { id: 'rebuttal', name: 'Rebuttals', one: 'rebuttal' },
  { id: 'method', name: 'Methods', one: 'method' },
]
export interface PlayEntry { id: string; section: Section; title: string; body: string; tags: string; sort: number }

const bySort = (a: { sort: number }, b: { sort: number }) => a.sort - b.sort

export const roots = (nodes: TreeNode[]) => nodes.filter(n => !n.parent_id).sort(bySort)
export const childrenOf = (nodes: TreeNode[], id: string) => nodes.filter(n => n.parent_id === id).sort(bySort)
export const nodeName = (n: TreeNode) => n.title || n.label || 'Untitled step'

/** where a branch leads when picked: the node itself if it has something to say or more branches, else its goto */
export function landing(nodes: TreeNode[], n: TreeNode): TreeNode {
  const hasOwn = n.say.trim() || childrenOf(nodes, n.id).length
  if (!hasOwn && n.goto_id) return nodes.find(x => x.id === n.goto_id) ?? n
  return n
}

/** the root a node sits under */
export function rootOf(nodes: TreeNode[], id: string): TreeNode | undefined {
  let n = nodes.find(x => x.id === id)
  for (let i = 0; n?.parent_id && i < 500; i++) n = nodes.find(x => x.id === n!.parent_id)
  return n
}

/** a node and everything under it (for delete) */
export function subtree(nodes: TreeNode[], id: string): string[] {
  const out = [id]
  for (let i = 0; i < out.length; i++) for (const c of nodes) if (c.parent_id === out[i]) out.push(c.id)
  return out
}

/** in the tree editor: the outline, depth-first, with each row's depth */
export function outline(nodes: TreeNode[], rootId: string): { n: TreeNode; depth: number }[] {
  const out: { n: TreeNode; depth: number }[] = []
  const walk = (id: string, depth: number) => {
    const n = nodes.find(x => x.id === id); if (!n || depth > 40) return
    out.push({ n, depth })
    for (const c of childrenOf(nodes, id)) walk(c.id, depth + 1)
  }
  walk(rootId, 0)
  return out
}

/** fill the [placeholders] the agent should say out loud with what we know */
export function fill(text: string, vals: Record<string, string | undefined>) {
  return text.replace(/\[([a-z ]+)\]/gi, (m, k: string) => vals[k.toLowerCase()]?.trim() || m)
}

/* ------------------------------------------------------------------ the starter
   Drafts for Haze's team to rewrite: plain, honest, and written with the FTC Telemarketing
   Sales Rule (16 CFR 310: no fees before a debt is settled, the required debt relief
   disclosures, calling hours, Do Not Call) and the FDCPA / Regulation F (validation rights)
   in mind. Not legal advice: have whoever handles compliance review them before use.
   Words in [brackets] are placeholders to fill in or say. */

interface Seed {
  key?: string
  kind?: NodeKind
  label?: string
  title?: string
  say?: string
  tip?: string
  goto?: string
  next?: Seed[]
}

const callback: Seed = {
  kind: 'end', label: 'Not a good time', title: 'Book a callback',
  say: 'No problem at all. When is a better time to reach you, and is this the best number?',
  tip: 'Set a follow-up on the lead for the time they give, in their time zone. Only call back inside 8 am to 9 pm their local time.',
}
const dnc: Seed = {
  kind: 'end', label: 'Did not ask / stop calling', title: 'Do not call',
  say: 'I apologise for the call. I will make sure you are not contacted again. Have a good day.',
  tip: 'End politely. Mark the lead Do Not Call straight away (TSR: honour the request). Do not argue or try to save it.',
}
const wrong: Seed = {
  kind: 'end', label: 'Wrong person', title: 'Wrong person',
  say: 'Sorry about that, I must have the wrong number. Have a good day.',
  tip: 'Do not say why you are calling or mention debt to anyone but the lead. Mark the number wrong.',
}

const objections = (back: string): Seed[] => [
  { kind: 'objection', label: '“Will this hurt my credit?”', title: 'Credit score',
    say: 'It can, and I want to be straight with you about that. While you are saving and not paying a creditor, late payments and charge-offs can lower your score. Many of the people we talk to are already behind, so their score has already taken a hit. Once debts are settled, you can start rebuilding.',
    tip: 'Never say it will not affect their credit or that it will improve it.', goto: back },
  { kind: 'objection', label: '“Is this a scam?”', title: 'Is this legit?',
    say: 'That is a smart thing to ask. We do not charge you anything until a debt is actually settled and you have approved that settlement. The money you save sits in an account in your name that you control, and you can leave any time. I will send everything in writing so you can read it before you sign.',
    tip: 'Offer to send the agreement and disclosures. Never pressure; let them take their time.', goto: back },
  { kind: 'objection', label: '“How much will I save?”', title: 'Savings',
    say: 'I cannot promise a number. It depends on each creditor and how much you are able to save. What I can do is give you a written estimate for your debts, and you approve every settlement before it happens.',
    tip: 'No guarantees: do not quote a percentage as a promise ("cut your debt in half").', goto: back },
  { kind: 'objection', label: '“What does it cost?”', title: 'Fees',
    say: 'Our fee is [fee]. It is only charged after a debt is settled, you have agreed to the settlement, and at least one payment has been made to that creditor. There is nothing to pay upfront.',
    tip: 'Fill in the real fee. TSR bans collecting any fee before a debt is settled.', goto: back },
  { kind: 'objection', label: '“I can do this myself”', title: 'Do it yourself',
    say: 'You absolutely can, and some people do. What we bring is time and experience negotiating with these creditors every day, and we handle the calls for you. If you would rather try yourself first, that is completely fine.',
    goto: back },
  { kind: 'objection', label: '“I need to think / ask my spouse”', title: 'Needs time',
    say: 'Of course, this is a big decision. Can I send you the details in writing so you can go through them together? When would be a good time to follow up?',
    tip: 'Set a follow-up. Never create false urgency ("this offer ends today").', goto: back },
  { kind: 'objection', label: '“Should I file bankruptcy?”', title: 'Bankruptcy',
    say: 'That is a legal question I am not able to answer. It is worth speaking with a bankruptcy attorney about your options; many offer a free first consultation. I am happy to keep your file open while you do.',
    tip: 'We do not give legal advice. Note it on the lead.', goto: back },
]

const settlement: Seed = {
  key: 'settle', title: 'Debt settlement call',
  say: 'Hi, may I speak with [first name]? ... Hi [first name], this is [your name] with [company]. You asked about getting help with your debts, so I am following up. This call may be recorded for quality. Is now a good time to talk for about ten minutes?',
  tip: 'Only call leads who agreed to be called, between 8 am and 9 pm their local time, and not on Do Not Call. Confirm you are speaking to the lead before you mention debt.',
  next: [
    { label: 'Yes, good time', title: 'Unsecured debt',
      say: 'Great. I will ask a few quick questions to see whether we can help. Roughly how much do you owe on things like credit cards, personal loans, medical bills or accounts in collections?',
      tip: 'Settlement is for unsecured debt. Mortgages, car loans, federal student loans, taxes and child support usually do not qualify. Note each debt on the lead\'s Debts tab.',
      next: [
        { label: '[minimum] or more unsecured', title: 'Hardship', key: 'hardship',
          say: 'Thank you. What has made it hard to keep up with the payments?',
          tip: 'Listen and note the hardship (job loss, medical, divorce, reduced hours). Do not suggest an answer.',
          next: [
            { label: 'Shared their situation', title: 'Accounts and lawsuits',
              say: 'I am sorry you are dealing with that. Are you behind on any of these accounts, and has anyone sued you or sent you court papers?',
              next: [
                { label: 'Behind, no lawsuit', title: 'Monthly budget', key: 'budget',
                  say: 'About how much could you comfortably set aside each month toward your debts, after your essentials?',
                  tip: 'Note income and expenses. The amount has to be realistic for them, not the most they can stretch to.',
                  next: [{ label: 'Gave an amount', goto: 'explain' }] },
                { label: 'Sued or court papers', title: 'Lawsuit',
                  say: 'Thank you for telling me. A lawsuit has deadlines, so please do not ignore those papers. I am going to flag this for my manager, and it may be worth talking to an attorney about the case itself.',
                  tip: 'Flag the debt as a lawsuit and tell your manager. We are not lawyers: no legal advice, no promises about the case.',
                  next: [{ label: 'Continue', goto: 'budget' }] },
                { label: 'Current on everything', title: 'Current on payments',
                  say: 'Good to hear you are still current. Settlement usually means stopping payments to creditors, which hurts your credit, so it may not be the right fit while you can keep up. A nonprofit credit counselor can look at a payment plan with you.',
                  tip: 'Do not encourage someone to stop paying to qualify.', kind: 'end' },
              ] },
          ] },
        { label: 'Under [minimum]', kind: 'end', title: 'Not a fit (amount)',
          say: 'Thank you for going through that with me. With that amount, our program likely would not save you money after fees. A nonprofit credit counseling agency can help you set up a plan, and it is often free or low cost.',
          tip: 'End kindly. Mark the lead not qualified with the reason.' },
        { label: 'Mostly secured, student loans or taxes', kind: 'end', title: 'Not a fit (type)',
          say: 'Thank you. Those kinds of debts are not something our program can settle. For federal student loans, your loan servicer can tell you about income-driven repayment options.',
          tip: 'Mark the lead not qualified with the reason. If they have collection accounts, the validation call may fit.', goto: 'validate' },
      ] },
    callback, dnc, wrong,
  ],
}

const explain: Seed = {
  key: 'explain', title: 'How the program works',
  say: 'Here is how it works. Each month you put [amount] into a dedicated account in your name, which you control. As it builds, we negotiate with your creditors to accept less than the full balance. You approve every settlement before it happens, and we do not charge any fee until a debt is settled and a payment has been made on it.',
  tip: 'Go straight on to the disclosures. Never call it a government program, debt forgiveness, or say it will stop collectors or lawsuits.',
  next: [
    { label: 'Continue', title: 'Required disclosures', key: 'disclose',
      say: 'Before you decide, there are a few important things you need to know:\n• It will take about [months] months before we can make a settlement offer to each creditor, and the whole program about [program length].\n• You would need to save about [amount per debt] before each offer.\n• If you stop paying your creditors, your credit can be hurt, they may keep collecting or sue you, and late fees and interest can raise what you owe.\n• The account is yours. You keep any interest, the account provider is not connected to us, and you can withdraw your money at any time without a penalty.\n• Debt that is forgiven may count as taxable income.',
      tip: 'Required before enrolling (TSR 16 CFR 310.3(a)(1)(viii)). Read every point; do not skip or rush. Fill in real numbers for this client.',
      next: [
        { label: 'Interested', goto: 'close' },
        ...objections('close'),
      ] },
  ],
}

const close: Seed = {
  key: 'close', kind: 'close', title: 'Next step',
  say: 'Based on what you have told me, the next step is a free review of each of your debts and a written estimate. I will send you the agreement and the disclosures to read before you sign anything. What is the best email for that?',
  tip: 'Confirm the email and spelling. They sign only after reading; never sign for them or rush them.',
  next: [
    { label: 'Yes, send it', kind: 'end', title: 'Wrap-up',
      say: 'Thank you, [first name]. You will get an email from us shortly. Take your time to read it, and call me on [your number] with any questions. I will follow up on [day].',
      tip: 'Set the follow-up on the lead and move it to the next stage.' },
    ...objections('close'),
  ],
}

const validation: Seed = {
  key: 'validate', title: 'Debt validation call',
  say: 'Hi, may I speak with [first name]? ... Hi [first name], this is [your name] with [company]. You asked about help with an account in collections, so I am following up. This call may be recorded for quality. Is now a good time to talk?',
  tip: 'Same rules: consent, 8 am to 9 pm their time, not on Do Not Call, right person before mentioning debt.',
  next: [
    { label: 'Yes, good time', title: 'Who is collecting',
      say: 'Is the account with a collection agency or a law firm now, rather than the original company you owed?',
      tip: 'Validation rights under the FDCPA apply to third-party debt collectors, not usually the original creditor.',
      next: [
        { label: 'Collector or law firm', title: 'When the letter came',
          say: 'When did you first get a letter from them about this debt?',
          tip: 'The validation notice (Regulation F) gives a validation period, usually about 30 days after they receive it. A dispute or request inside it makes the collector pause until they respond.',
          next: [
            { label: 'Within the period', key: 'vexplain', title: 'How validation works',
              say: 'You have the right to ask them, in writing, to verify the debt: that it is yours, who it is owed to and that the amount is right. Until they send that, they have to pause collecting. I want to be clear: if the debt is valid, this does not make it go away, and we cannot promise any account will be removed from your report.',
              tip: 'Never promise a debt will be erased, deleted or removed. No legal advice.',
              next: [
                { label: 'Interested', goto: 'close' },
                { kind: 'objection', label: '“So I won\'t have to pay?”', title: 'Will it go away?',
                  say: 'Not necessarily. If they verify it, the debt is still owed. What validation does is make sure you are only asked to pay what you actually owe, to the right company. If it is valid, we can look at settling it.',
                  goto: 'close' },
                { kind: 'objection', label: '“Can\'t I just send a letter myself?”', title: 'Do it yourself',
                  say: 'Yes, you can, and the CFPB has a sample letter. We handle the paperwork, the deadlines and the follow-up for you if you would rather not.',
                  goto: 'close' },
              ] },
            { label: 'Past it / not sure', title: 'After the period',
              say: 'You can still ask them for information about the debt. They are not required to pause collection the same way, but we can still review it with you.',
              next: [{ label: 'Continue', goto: 'vexplain' }] },
            { label: 'Sued or court papers', title: 'Lawsuit',
              say: 'Thank you for telling me. Please do not ignore those papers; a lawsuit has deadlines. I am going to flag this for my manager, and it is worth talking to an attorney about the case.',
              tip: 'Flag it as a lawsuit and tell your manager. No legal advice.', kind: 'end' },
          ] },
        { label: 'Still the original company', title: 'Original creditor',
          say: 'Thanks. Since it is still with the original company, validation is not the right tool. A settlement program may fit better; let me ask a couple of questions.',
          next: [{ label: 'Continue', goto: 'hardship' }] },
      ] },
    callback, dnc, wrong,
  ],
}

/** the starter tree, flattened into rows with fresh ids; gotos resolved by key */
export function starterNodes(newId: () => string = () => crypto.randomUUID()): TreeNode[] {
  const out: TreeNode[] = []
  const keys = new Map<string, string>()
  const gotos: [TreeNode, string][] = []
  const add = (s: Seed, parent: string | null, sort: number) => {
    const n: TreeNode = { id: newId(), parent_id: parent, kind: s.kind ?? 'step', label: s.label ?? '', title: s.title ?? '',
      say: s.say ?? '', tip: s.tip ?? '', goto_id: null, sort }
    out.push(n)
    if (s.key) keys.set(s.key, n.id)
    if (s.goto) gotos.push([n, s.goto])
    s.next?.forEach((c, i) => add(c, n.id, i + 1))
  }
  add(settlement, null, 1)
  add(validation, null, 2)
  /* the shared stretch of the call sits under the settlement root, after its branches */
  const root = out[0].id
  add({ ...explain, label: 'How the program works' }, root, 90)
  add({ ...close, label: 'Next step' }, root, 91)
  for (const [n, k] of gotos) n.goto_id = keys.get(k) ?? null
  return out
}

export const STARTER_PLAYBOOK: Omit<PlayEntry, 'id'>[] = [
  { section: 'method', sort: 1, title: 'Before you dial', tags: 'compliance, consent, calling hours, dnc',
    body: '• Only call leads who agreed to be called (check consent on the lead).\n• Call between 8 am and 9 pm in the lead\'s own time zone.\n• Check Do Not Call before every call. If someone asks not to be called, mark it at once.\n• Say who you are and the company name at the start of the call.\n• Confirm you have the right person before you mention debt.' },
  { section: 'method', sort: 2, title: 'Never say', tags: 'compliance, guarantees, ftc, tsr',
    body: '• That we guarantee results, a percentage saved, or a date debts will be gone.\n• That it will not hurt their credit, or that it will fix it.\n• That it will stop collection calls or lawsuits.\n• That it is a government program, or "debt forgiveness".\n• That they owe us anything before a debt is settled.\n• Legal or tax advice. Refer to an attorney or tax professional.\n• Anything that rushes them: "today only", "spots are limited".' },
  { section: 'method', sort: 3, title: 'Listen, acknowledge, explore, respond', tags: 'objections, rebuttals, laer',
    body: 'When someone pushes back:\n1. Listen to the whole objection without interrupting.\n2. Acknowledge it: "That makes sense."\n3. Explore: ask a question to understand what is behind it.\n4. Respond honestly with the facts, then check: "Does that answer it?"\nAn honest "I can\'t promise that" builds more trust than a clever comeback.' },
  { section: 'method', sort: 4, title: 'Required disclosures', tags: 'compliance, tsr, disclosures',
    body: 'Before anyone enrols in settlement, read them every point of the disclosures step in the Tree: how long before offers are made, how much they need to save, the risks of not paying creditors (credit, collection, lawsuits, fees), that the account is theirs and can be withdrawn any time, and that forgiven debt may be taxable. Fill in real numbers for them.' },
  { section: 'script', sort: 1, title: 'Voicemail', tags: 'voicemail',
    body: 'Hi, this message is for [first name]. This is [your name] with [company], returning your request for information. Please call me back at [your number]. Thank you.\n\nDo not mention debt or details in a voicemail: someone else may hear it.' },
  { section: 'script', sort: 2, title: 'Follow-up call', tags: 'follow up, callback',
    body: 'Hi [first name], this is [your name] with [company]. We spoke on [day] about your debts, and I said I would follow up. Did you get a chance to read the documents I sent? What questions do you have?' },
  { section: 'rebuttal', sort: 1, title: 'Will this hurt my credit?', tags: 'credit score',
    body: 'It can, and I want to be straight with you. While you are saving instead of paying creditors, your score can drop. Many people we talk to are already behind, and once debts are settled you can start rebuilding.' },
  { section: 'rebuttal', sort: 2, title: 'Is this a scam?', tags: 'trust, legit',
    body: 'Smart to ask. We charge nothing until a debt is settled and you approve it. Your savings stay in an account in your name. I will send everything in writing before you sign.' },
  { section: 'rebuttal', sort: 3, title: 'How much will I save?', tags: 'savings, guarantee',
    body: 'I cannot promise a number; it depends on each creditor and how much you can save. I can give you a written estimate, and you approve every settlement.' },
  { section: 'rebuttal', sort: 4, title: 'What does it cost?', tags: 'fees, price',
    body: 'Our fee is [fee], charged only after a debt is settled, you have agreed to it, and a payment has been made on it. Nothing upfront.' },
  { section: 'rebuttal', sort: 5, title: 'I need to think about it', tags: 'stall, spouse, time',
    body: 'Of course. Let me send it to you in writing so you can read it together. When is a good time for me to follow up?' },
  { section: 'rebuttal', sort: 6, title: 'I can do this myself', tags: 'diy',
    body: 'You can, and some people do. We bring experience with these creditors and handle the calls for you. If you would rather try first, that is fine.' },
]
