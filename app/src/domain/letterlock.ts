// Quasar · designed and built by Haze
/* Letterlock: find the five-letter word in six tries. After each try every letter is marked:
   hit (right letter, right place), near (in the word, elsewhere) or out (not in it, or not
   that many times). One shared word a day, or practice words as often as you like. */

export type Mark = 'hit' | 'near' | 'out'

const LIST = `about above actor acute adapt admit adopt adult after again agent agree ahead alarm album alert alike alive allow alone along alter amber among angle angry
apart apple apply arena argue arise armor array arrow aside asset atlas audio audit avoid award aware badge baker basic basin batch beach beard beast begin being
below bench berry birth black blade blame blank blast blaze blend bless blind block bloom board boast bonus boost booth bound brain brake brand brass brave bread
break brick bride brief bring broad brook brown brush build built bunch burst buyer cabin cable camel candy canoe cargo carry catch cause cedar chain chair chalk
charm chart chase cheap check cheek cheer chess chest chief child chill chord civic claim class clean clear clerk click cliff climb clock close cloth cloud coach
coast cocoa coral couch could count court cover craft crane crash cream creek crisp crowd crown crust curve cycle daily dance dealt death debut delay delta dense
depth diary digit diner dizzy dodge doing donor doubt dough draft drain drama drawn dream dress drift drill drink drive eager eagle early earth easel eight elbow
elder elect elite empty enjoy enter entry equal error essay event every exact exist extra fable faint faith false fancy feast fence ferry fever fiber field fifth
fifty fight final first flame flash fleet flesh float flock flood floor flour fluid flute focus force forge forth forty forum found frame fresh front frost fruit
funny gauge ghost giant given glass gleam globe glove grace grade grain grand grant grape graph grasp grass great green greet grief grill grind group grove guard
guess guest guide habit happy harsh haven heart heavy hedge hello hinge hobby honey honor horse hotel house human humor ideal image index inner input irony
issue ivory jelly jewel joint judge juice jumbo karma kayak knife knock known label labor large laser later laugh layer learn lease least leave legal lemon level
light limit linen liver local lodge logic loose lover lower loyal lucky lunar lunch magic major maker mango maple march match mayor medal media melon mercy merit
metal meter might minor minus mixer model money month moral motor mount mouse mouth movie music naval nerve never night noble noise north novel nurse oasis ocean
offer often olive onion opera orbit order organ other otter outer owner oxide paint panel paper party pasta patch pause peace peach pearl pedal penny phase phone
photo piano piece pilot pitch pixel pizza place plain plane plant plate plaza point polar porch pound power press price pride prime print prior prize proof proud
prove pulse punch pupil puppy quack queen query quick quiet quilt quota quote radar radio raise rally ranch range rapid ratio reach react ready realm rebel refer
relax reply rider ridge rifle right rigid rival river roast robin robot rocky roman rough round route royal rugby ruler rural salad salon sauce scale scarf scene
scent scope score scout screw sense serve seven shade shake shape share shark sharp sheep sheet shelf shell shift shine shirt shock shore short shout sight silly
since skate skill skirt slate sleep slice slide slope small smart smile smoke snack snake solar solid solve sound south space spare spark speak speed spell spend
spice spike spine spoon sport spray squad stack staff stage stair stamp stand start state steam steel steep stick still stone stool storm story stove strap straw
strip study style sugar suite sunny super surge swamp sweet swift swing sword table taste teach tempo thank theme there thick thing think third thorn three throw
thumb tiger tight timer title toast today token tooth topic torch total touch tough tower trace track trade trail train treat trend trial tribe trick truck truly
trunk trust truth tulip tumor twice twist ultra uncle under union unity until upper upset urban usage usual valid value vapor vault venue verse video vigor vinyl
virus visit vital vivid vocal voice wagon waste watch water whale wheat wheel where while white whole width witty woman world worry worth would wrist write yacht
yield young youth zebra`.split(/\s+/).filter(w => w.length === 5)

export const WORDS: readonly string[] = [...new Set(LIST)]
const SET = new Set(WORDS)
export const isWord = (w: string) => SET.has(w.toLowerCase())

/** the marks for a guess against the answer; a letter repeated in the guess is only marked
    as often as it appears in the answer, right places first */
export function mark(guess: string, answer: string): Mark[] {
  const g = guess.toLowerCase(), a = answer.toLowerCase()
  const out: Mark[] = Array(5).fill('out')
  const left: Record<string, number> = {}
  for (let i = 0; i < 5; i++) {
    if (g[i] === a[i]) out[i] = 'hit'
    else left[a[i]] = (left[a[i]] ?? 0) + 1
  }
  for (let i = 0; i < 5; i++) {
    if (out[i] === 'hit') continue
    if (left[g[i]]) { out[i] = 'near'; left[g[i]]-- }
  }
  return out
}

/** the same word for everyone on a given day */
export function wordOfDay(ymd: string) {
  let h = 2166136261
  for (const ch of `letterlock:${ymd}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return WORDS[(h >>> 0) % WORDS.length]
}
export const randomWord = (rand = Math.random) => WORDS[Math.floor(rand() * WORDS.length)]
