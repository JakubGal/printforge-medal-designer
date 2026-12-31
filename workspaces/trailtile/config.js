// Settings of this site. Change the prices to your own before you take orders.
export const CONFIG = {
  name: 'Zdoláno',
  // The address of this studio. Links made by the Claude server lead there, and Claude Code gets the server from there.
  // If it moves: node scripts/address.mjs <new address>, then node scripts/llms.mjs
  site: 'https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/',
  // Zdoláno is one of the studios of PrintForge: the way back to the gallery, and where the browser keeps the language chosen there.
  partOf: { name: 'PrintForge', href: '../../', lang: 'printforge-language-v1' },
  // Where orders go. Empty = people can only download the files or copy a link.
  orderEmail: '',
  // How many days it usually takes you until an order can be sent off, for example 10. The basket and the order then say
  // "Usually ready in about 10 days, plus delivery". null = they say nothing about it.
  readyInDays: null,
  currency: '€',
  // How a price is made: base + filament + machine time + colour changes, for each nozzle. Example numbers.
  price: {
    standard: { base: 12, perGram: 0.03, perHour: 1.1, perColour: 0.8, atLeast: 19 },
    fine: { base: 16, perGram: 0.04, perHour: 1.3, perColour: 0.8, atLeast: 29 },
    // a resin map: its frame and coloured parts are added at the prices of their nozzle, and base includes washing and gluing
    resin: { base: 28, perMl: 0.09, perHour: 1.5, atLeast: 45 },
    // painting a print by hand, where it is offered (see `painting`): an hour of work, and the paint for one map; it comes on top of the print
    hand: { perHour: 14, paints: 3 },
  },
  // Painting a print by hand. false = visitors see nothing of it, and a map that somebody painted opens as the plain print. true = everybody can choose it.
  // For your own browser alone, open the page once with ?painting=on at the end of its address; ?painting=off hides it there again.
  painting: false,
};
