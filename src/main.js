// Wires the quote list to the page (docs/TDD.md, piece 3). The build inlines this file after
// src/pick.js, as one plain script at the end of <body>, so the first quote is on the page before
// the first paint. Quote text goes in with textContent, never as HTML.
const quotes = JSON.parse(document.getElementById('quotes').textContent);
const figure = document.getElementById('quote');
const textEl = figure.querySelector('blockquote');
const authorEl = figure.querySelector('figcaption');
const button = document.getElementById('another');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// The index on screen. It starts from pickIndex and is always the one shown, so nextIndex gets a
// valid `current` (PR #15 review, Note 3).
let current = pickIndex(quotes.length);

function show(index) {
  current = index;
  const quote = quotes[index];
  textEl.textContent = quote.text;
  authorEl.textContent = quote.author;
  // Long quotes get a smaller size, so a 200-character quote still fits a 375 × 667 screen.
  figure.classList.toggle('long', [...quote.text].length > 120);
}

show(current);

button.addEventListener('click', () => {
  show(nextIndex(current, quotes.length));
  if (!reduceMotion.matches && figure.animate) {
    figure.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  }
});
