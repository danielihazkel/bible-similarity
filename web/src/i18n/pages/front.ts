// Interface strings of the front page (DESIGN.md §11.1, D173): what the site is, and the clips that
// show how four of its features are used. English first, Hebrew typed against it.

import { register } from '../en'

export const frEn = {
  title: 'The Tanakh, read against itself',
  lede: 'For every verse, chapter and weekly portion of the Hebrew Bible, this site finds the passages most like it, in wording, in meaning or in both, and shows the patterns that run through the whole text.',
  start: 'Start reading',
  tour: 'Take a guided tour',
  facts: '39 books · 929 chapters · 23,206 verses',
  pairTitle: 'One verse, two psalms',
  pairNote: 'The same verse, word for word, except the name of God.',
  pairLink: 'See the two psalms side by side',
  resume: 'Continue',
  resumeAll: 'All recent passages',
  tryIt: 'Try it yourself',
  featuresTitle: 'What you can do here',
  features: {
    similar: {
      title: 'Find similar passages',
      text: 'Open any passage and see which others resemble it most: a psalm that repeats another, a law given again, a story that echoes an earlier one.',
      steps: ['Type a reference, such as Psalms 14', 'Open the chapter', 'Go down to “Similar chapters”', 'The closest: Psalms 53'],
    },
    compare: {
      title: 'Compare side by side',
      text: 'Put two passages next to each other. Each verse is matched with its closest partner, with the words they share marked and the places where they part in plain sight.',
      steps: ['Two psalms, verse beside verse', 'Choose a verse on one side', 'Its partner lights up on the other'],
    },
    layers: {
      title: 'Read with layers',
      text: 'Read a chapter with what the analyses found laid over its words: key words that return (Leitworte), names of God, shared phrases. Switch each layer on or off as you read.',
      steps: ['A chapter in the reader', 'Switch on “Leitworte”, the key words', 'Add “Names of God”', 'Click a word to see what was found in it'],
    },
    tree: {
      title: 'People in a family tree',
      text: 'The people the Bible names, tied to their parents, partners and children, with the verses that say so.',
      steps: ['Look for a person: David', 'The tree opens at his family', 'His card lists the verses'],
    },
    map: {
      title: 'Places on a map',
      text: 'The places it names, where they can be located: the more verses name a place, the larger its point.',
      steps: ['Every place that can be located', 'Choose one: the Jordan', 'The verses that name it'],
    },
  },
  moreTitle: 'And more',
  more: {
    findings: 'Which claims about the text hold up when tested, and which do not',
    week: 'The coming Shabbat’s portion, its haftarah and what was found in it',
    acrostics: 'Poems whose lines follow the alphabet, whole and broken',
    chronology: 'The years the text counts, laid out on one line',
    gematria: 'Words and verses by the value of their letters',
    search: 'Words, phrases and roots, anywhere in the text',
  },
  allPages: 'All the pages',
  play: (title: string) => `Play the clip: ${title}`,
  pause: (title: string) => `Pause the clip: ${title}`,
}

register('fr', frEn)
