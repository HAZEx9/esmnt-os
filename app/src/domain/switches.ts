// ESMNT OS · built on Quasar by Haze

/* Parts of Quasar switched off in ESMNT OS: the call-centre floor features. Nothing is deleted:
   set one back to true and its page, its menu entry and everything it does come back as they were.
   Since 17 Dec 2026, at Haze's request: the Wheel, Plus (the +1 closes board), the floor plan and
   the mini-games are off for everyone. The Rebuttal Tree stays. */
export const SWITCHES = {
  wheel: false,
  games: false,
  plus: false,
  floor: false,
}

/** who still sees the mini-games while they are switched off (person ids) */
export const GAMES_FOR: string[] = []

/** a page that is switched off for this person: its address sends them home, and no menu shows it */
export const switchedOff = (path: string, personId?: string | null) =>
  (!SWITCHES.wheel && path.startsWith('/ops/wheel'))
  || (!SWITCHES.plus && path.startsWith('/ops/plus'))
  || (!SWITCHES.floor && path.startsWith('/it/floor-plan'))
  || (!SWITCHES.games && path.startsWith('/games') && !GAMES_FOR.includes(personId ?? ''))
