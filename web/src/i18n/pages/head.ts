// What a page is called in a search engine's results and in the preview of a shared link
// (DESIGN.md §11.1, D175). The server fills these in, so a value stands in braces (`{label}`) and
// nothing here is a function; `lib/heads.ts` sends them with the build. English first, Hebrew typed
// against it.

import { register } from '../en'

export const hdEn = {
  closest: 'Most like it: {other}.', // after the passage's own words
  similar: 'The passages most like it',
  read: '{label} in the reader',
  neighbourhood: 'Around {label}',
  compare: '{a} ↔ {b}',
  compareNote: '{a} and {b} side by side, with the words they share marked.',
  bookNote: 'The chapters, verses and paragraphs of {book}.',
  previous: 'Previous',
  next: 'Next',
  missing: 'Page not found',
  // the pages whose menu entry has no line of its own
  pages: {
    browse: 'The 39 books of the Hebrew Bible, by chapter, verse, weekly portion and paragraph.',
    findings: 'Which claims about the text hold up when tested, and which do not.',
    search: 'Words, phrases and roots, anywhere in the Hebrew Bible.',
    compare: 'Two passages side by side, with the words they share marked.',
    notebook: 'The passages and notes you kept.',
    about: 'How the passages are compared, and where the texts and the data come from.',
    all: 'Every page of the site, with a line about each.',
  },
  cardLines: ['For every passage in the Hebrew Bible,', 'the passages most like it'],
}

register('hd', hdEn)
