// What each screen's owl says when tapped, when the screen has no real data
// to say something about. From the reference files' MSG arrays
// (design/owl-handoff/reference/*.dc.html), minus lines that would be untrue
// or unkind here:
//   - Profile "Hoot hoot, Aarav!" uses the student's real name instead (in the screen),
//     "Try dark mode at night." is left out (the owl look is light only for now).
//   - Result "Best score yet!" is left out (it isn't always true).
//   - TestPaused "Stay in the app this time." is left out (it reads as blame;
//     pauses are never accusatory).
// Plain TypeScript, no React Native imports.

export const OWL_TIPS = {
  home: ['Small steps, big marks.'],
  // Every tap on the login owl says this.
  login: ['Welcome to Quest..!'],
  tests: ['Read every question twice.', 'Start with the ones you know.', 'You’ve got this!'],
  syllabus: ['Every chapter counts.'],
  practice: ['PYQs are gold!', '10 minutes a day adds up.', 'Pick a topic, let’s go!'],
  profile: ['Glad you’re here!'],
  result: ['Hoot hoot hooray!', 'XP for effort, always.'],
  lowScore: ['Mistakes show what to practise next.', 'Your weak topics show what to do next.'],
  midScore: ['Good effort! A bit more practice to go.', 'Look over the ones you missed.'],
  resultLoss: ['Every test is practice for the next.', 'XP for effort, always.'],
  submitted: ['Your answers are in.', 'Hoot hoot hooray!'],
  empty: ['Zzz… nothing here yet.', 'Hoot! Check back soon.'],
  error: ['Hmm, that didn’t load.', 'Check your internet, then try again.'],
  offline: ['Hmm, no signal up here.', 'Check your internet, then try again.'],
  testInstructions: ['Read every question twice.', 'Start with the ones you know.', 'Deep breath. You’ve got this!'],
  exam: ['Read every option first.', 'Unsure? Mark it and move on.', 'Watch the units!', 'You’re doing great.'],
  submit: ['Check the unanswered ones first.', 'Take your time.'],
  paused: ['Your answers are safe.', 'Hang tight!'],
} as const;

export type OwlTipsKey = keyof typeof OWL_TIPS;

/**
 * A result's owl, by the score shown on that result (the same percentage as
 * its badge, negative marks included): under 30% the sad owl, 30–60% the
 * friendly hello owl ("normal"), over 60% the cheering owl. Used by every
 * result screen (practice tests and teachers' tests). Each with kind tips: a
 * low score is never scolded or read back.
 */
export function resultOwlByScore(percent: number): { mood: 'sad' | 'hello' | 'cheer'; tips: string[] } {
  const shown = Math.round(percent);
  if (percent < 30) return { mood: 'sad', tips: owlTips('lowScore') };
  if (percent <= 60) return { mood: 'hello', tips: owlTips('midScore', [`You scored ${shown}%.`]) };
  return { mood: 'cheer', tips: owlTips('result', [`You scored ${shown}%. Hoot hoot!`]) };
}

/** The screen's real tips first (falsy ones dropped), then its fallbacks, without repeats. */
export function owlTips(key: OwlTipsKey, real: (string | null | undefined | false)[] = []): string[] {
  const out: string[] = [];
  for (const t of [...real, ...OWL_TIPS[key]]) if (t && !out.includes(t)) out.push(t);
  return out;
}
