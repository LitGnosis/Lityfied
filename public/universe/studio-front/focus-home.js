(() => {
 'use strict';
 // Respect old bookmarks without bringing experimental content back to the homepage.
 const redirects = { '#solar-gold-quick-store': '/shop#solar-gold-quick-store', '#home-more': '/universe/explore.html#home-more', '#home-development': '/universe/explore.html#home-development', '#vault-creators': '/universe/explore.html#vault-creators', '#rank': '/universe/explore.html#rank', '#studio-title': '/universe/explore.html#studio-title' };
 const route = redirects[location.hash]; if (route) location.replace(route);
})();
