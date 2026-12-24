// Marketing page: the playable hero deck, the monthly ribbon, click tracking.
(function () {
  var $ = function (s) { return document.querySelector(s); };
  function track(name, data) { if (window.gtag) window.gtag('event', name, data || {}); }

  // Starter questions, all from Layer 1. Replaced by the live set once it loads.
  var decks = {
    friends: { name: 'Friends', q: ['Real tree or fake tree, and why?', 'What is the best gift you could get for under twenty dollars?', 'Which holiday character would you invite to your party?'] },
    family: { name: 'Family', q: ['What is the one holiday treat we should never run out of?', 'Who in this family gives the best hugs during the holidays?', 'Who here is the best gift wrapper, and who needs the most help?'] },
    lovers: { name: 'Lovers', q: ['What is the cutest holiday date we could go on this weekend?', 'Snowy cabin or beach getaway for the holidays?', 'Which of us would win a gingerbread house contest?'] },
    coworkers: { name: 'Coworkers', q: ['If this team were a holiday movie, what would it be called?', 'What is the funniest gift you could get at a work gift exchange?', 'White elephant or secret Santa: which should we do this year?'] },
    strangers: { name: 'Strangers', q: ['Do you prefer giving gifts or getting them?', 'Would you rather build a snowman or have a snowball fight?', 'What is your favorite thing about winter?'] }
  };
  var current = 'friends', at = 0, timer;
  var card = $('#card'), next = $('#next');

  function paint() {
    var d = decks[current];
    card.style.setProperty('--c', 'var(--' + current + ')');
    $('#card-deck').textContent = d.name;
    $('#card-q').textContent = d.q[at % d.q.length];
  }
  function deal() {
    clearTimeout(timer);
    card.classList.remove('in');
    card.classList.add('out');
    timer = setTimeout(function () {
      paint();
      card.classList.remove('out');
      card.classList.add('in');
      void card.offsetWidth;
      card.classList.remove('in');
    }, 160);
  }
  next.addEventListener('click', function () { at++; deal(); track('hero_next_question', { deck: current }); });
  document.querySelectorAll('.chips button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.chips button').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
      current = b.dataset.deck; at = 0; deal();
      track('hero_pick_deck', { deck: current });
    });
  });

  // This month's Layer 1 and Layer 3 questions, from the same public table the game reads.
  var key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsY2VxZXhhbmlnbHFxcml3ZHB0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwMjg0NzIsImV4cCI6MjA5MDYwNDQ3Mn0.ArOvZyWEhTvBzj60DOpIlhjPHK0L-ETJ1dAOsRItGhU';
  fetch('https://ulceqexaniglqqriwdpt.supabase.co/rest/v1/questions?active=eq.true&layer=in.(1,3)&select=deck,layer,text_en', { headers: { apikey: key, Authorization: 'Bearer ' + key } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (rows) {
      Object.keys(decks).forEach(function (k) {
        var live = rows.filter(function (r) { return r.deck === k && r.layer === 1 && r.text_en.length < 84; }).map(function (r) { return r.text_en; });
        var deep = rows.filter(function (r) { return r.deck === k && r.layer === 3 && r.text_en.length < 84; }).map(function (r) { return r.text_en; });
        if (live.length < 5) return;
        // Keep starters that are still in the game, then add the rest.
        var keep = decks[k].q.filter(function (q) { return live.indexOf(q) > -1; });
        decks[k].q = keep.concat(live.filter(function (q) { return keep.indexOf(q) < 0; }));
        // Same for the sample on each deck's tile.
        var tile = document.querySelector('[data-sample="' + k + '"]');
        if (tile && deep.length && deep.indexOf(tile.textContent.trim()) < 0) tile.textContent = deep[0];
      });
      if (at === 0) paint();
    })
    .catch(function () { /* the starters stay */ });

  // The ribbon names a month's set, so it only shows during that month.
  var strip = $('.strip[data-month]'), now = new Date();
  if (strip && strip.dataset.month === now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2)) strip.hidden = false;

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-cta]');
    if (a) track('cta_click', { cta: a.dataset.cta, link_url: a.href });
  });
})();
