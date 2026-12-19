export const books = Object.freeze([
 {id:'core',title:'Lit Gnosis: Living Intentionally Today',tag:'Flagship • Personal transformation',description:'Explore awareness, intention and the everyday practice of self-mastery.',formats:['Hardcover','Paperback','eBook','Audiobook'],channels:['direct','amazon','ingram','digital','audio'],fallback:'catalog',fallbackLabel:'Explore the official catalog'},
 {id:'reflection',title:'The Canonical Reflection Guide & 30-Day Mastery Tracker',tag:'Companion • Guided practice',description:'Turn insight into action with reflection, daily intention and a 30-day practice.',formats:['Companion workbook'],channels:['direct','amazon','ingram','digital'],fallback:'reflection',fallbackLabel:'Explore the reflection guide'},
 {id:'workbook',title:'Free Transformation Workbook',tag:'Free • $0',description:'Start your transformation with the publisher’s free workbook and reflection resources.',formats:['Digital resource'],channels:[],fallback:'workbook',fallbackLabel:'Open free workbook'},
 {id:'continuum',title:'Illumination Continuum: The Programming Graphic Novel / Lore Compendium',tag:'Upcoming • In development',description:'A world of perception, programming and awakening, told through speculative storytelling.',formats:['Graphic novel / lore compendium'],channels:[],fallback:'lore',fallbackLabel:'Explore the story world'},
]);
export const labels={direct:'Buy direct • digital',amazon:'Amazon Global',ingram:'Bookstores • Barnes & Noble / Bookshop.org',digital:'Apple Books, Kobo & libraries',audio:'Audiobook retailers'};

export const editionTabs = [
  {id:'direct',label:'Direct Sovereign Bundle',channels:['bundle']},
  {id:'ebooks',label:'eBooks & Libraries',channels:['books2read','kindle','appleEbook','kobo','nook','bookshop','library']},
  {id:'audio',label:'Audiobooks',channels:['spotify','audible','appleAudio','libro','chirp','audioLibrary']},
];
export const editionLabels = {bundle:'Buy direct • Sovereign Bundle',books2read:'Books2Read universal link',kindle:'Amazon Kindle Global',appleEbook:'Apple Books',kobo:'Kobo',nook:'Barnes & Noble Nook',bookshop:'Bookshop.org eBooks',library:'Libby / OverDrive • eBook',spotify:'Spotify Audiobooks',audible:'Audible',appleAudio:'Apple Books Audio',libro:'Libro.fm',chirp:'Chirp',audioLibrary:'Libby / OverDrive • Audiobook'};
// These previously published Spotify show-format audio editions are separate titles,
// not evidence of a released paid audiobook for the new flagship listing.
export const existingAudio = [
 {title:'Where Illusions End and Illumination Begins',url:'https://open.spotify.com/show/1skdOKa0WdvH9gU4IaXIpl'},
 {title:'Nice Gets Played, Lit Gets Respected',url:'https://open.spotify.com/show/10u3Ik3jkwZBypehyo6wu3'},
 {title:'Why Being Poor Is Expensive',url:'https://open.spotify.com/show/5cNy7CylEaKUeywSEpnRKo'},
];
export const chapterSample = {
 title:'The Spark',
 source:'Lit Gnosis: Where Illusions End and Illumination Begins — Chapter 1 • Gnosis Deepening: Honor the First Flame',
 paragraphs:[
 'In many spiritual traditions, awakening begins as a subtle recognition rather than a dramatic revelation. Something in ordinary life suddenly becomes transparent: a habit no longer feels inevitable, a question becomes impossible to ignore, or a moment of beauty reveals how absent you have been from your own experience.',
 'The spark becomes gnosis only when you stay with it long enough to learn from it. Instead of demanding an immediate answer, practice reverent attention. Ask what the disturbance reveals about your values, your fears, and the life you are actually creating. The first spiritual discipline is not certainty. It is sincerity.'
 ],
};
