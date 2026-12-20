# Oracle Wars
Entry: `/games/oracle-wars/index.html`.

A standalone original solo card strategy duel. All 24 character and action cards are available free to build twelve-card decks. The CPU's hand and draw order are private in play; it uses the same rules as the human. It chooses actions using board state and its own cards; no remote service is required. The included eight class illustrations and cover are original SVG geometry, not taken from a print edition, deck PDF, or another game's assets.

Duel state is session only; an explicitly saved legal deck is kept in local browser storage. Optional soundtrack is an original synthesized four-bar ostinato, and sound effects are generated separately. There is no signup, real money, wagering, analytics, network gameplay, or purchases. The first visit loads first-party files from the site, then the duel does not require a network service. No offline installation or offline reload guarantee. Core mechanics live in the dependency-free engine, separately from the DOM and optional local audio.

Rules tests: `node --test tests/oracle-wars-engine.test.mjs`.
