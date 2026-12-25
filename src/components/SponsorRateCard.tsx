import styles from './SponsorRateCard.module.css';

const tiers = [
  { id: 'bumper', name: 'Network Bumper Spot', price: '$150', unit: 'week', duration: '10-second bumper', description: 'Animated or voiced mid-roll creative for an eligible Lityfied TV placement.', detail: 'Request hourly rotation if a continuous feed launches, a network banner, or a pinned link if an eligible chat is active. Frequency, dates and link placement are confirmed in writing.', color: 'copper' },
  { id: 'episode', name: 'Episode & Audio Drama Integration', price: '$450', unit: 'episode', duration: '30-second host-read', description: 'Request a disclosed host-read integration by Joey Sosa (@JoeyGotMeLit) for one eligible episode or audio drama.', detail: 'Propose Lityfied Studio, YouTube, Kick, Rumble or Spotify Podcasts. The agreement identifies which channels can carry the placement; no reach or distribution is guaranteed.', color: 'gold' },
  { id: 'partner', name: 'Season Founding Partner', price: '$1,500', unit: 'month', duration: 'Custom lore integration', description: 'Discuss custom animated integration, an eligible Vault or Architect Passport placement, and social cutdowns.', detail: 'Request English, Spanish or Portuguese cutdowns where supported. Deliverables, sponsor approval, placement term, and renewal are agreed in writing; placement is not perpetual.', color: 'orchid' },
] as const;

function inquiry(tier: typeof tiers[number]) {
  const subject = 'Lityfied sponsor inquiry: ' + tier.name;
  const body = [
    'Hello Lityfied Studio,', '',
    'I would like to ask about sponsor availability and terms.',
    'Requested tier: ' + tier.name + ' (' + tier.price + ' USD / ' + tier.unit + ' starting rate)',
    'Organization and website:',
    'Preferred dates and time zone:',
    'Audience and target markets:',
    'Proposed product, creative and placement:',
    'Estimated budget:',
    '',
    'Please confirm suitable inventory and next steps. I understand this inquiry does not reserve a spot.',
  ].join('\n');
  return 'mailto:LitGnosisLLC@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}

export function SponsorRateCard() {
  return <article className={styles.shell} aria-labelledby="sponsor-title">
    <nav className={styles.breadcrumb} aria-label="Sponsor page links"><a href="/watch#lityfied-tv">Lityfied TV</a><a href="/invest">Corporate development</a></nav>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>Lityfied TV × Lit Gnosis Media Kit</p>
      <h1 id="sponsor-title">Sponsor rate card</h1>
      <p>Three ways to support original lit sci-fi, animation and audio drama. Choose a starting package and tell us the audience you want to reach.<br /><a className={styles.download} href="/studio-licensing/sponsor-one-sheet.pdf" download>Download sponsor one-sheet (PDF)</a> · <a className={styles.download} href="/corporate/sponsor-campaign.html">Open campaign proposal workspace</a></p>
    </header>
    <aside className={styles.notice} aria-label="Availability">
      <strong>Inquiries only.</strong> Rates are in USD. Lityfied offers scheduled on-demand channels. Paid placements, ad delivery and chat placements are not active or guaranteed. Availability, scheduling, creative approval, disclosures, and final deliverables require a written agreement.
    </aside>
    <div className={styles.grid}>
      {tiers.map((tier, index) => <section key={tier.name} className={styles.tile} data-color={tier.color} aria-labelledby={'sponsor-tier-' + (index + 1)}>
        <p className={styles.eyebrow}>Tier 0{index + 1} · {tier.duration}</p>
        <h2 id={'sponsor-tier-' + (index + 1)}>{tier.name}</h2>
        <p className={styles.rate}>{tier.price} <span>USD / {tier.unit}</span></p>
        <p className={styles.description}>{tier.description}</p>
        <details><summary>Placement details</summary><p>{tier.detail}</p></details>
        <a className={styles.reserve} href={'/watch/advertise?tier=' + tier.id + '#sponsor-inquiry'} aria-label={'Prepare sponsorship inquiry: ' + tier.name}>Prepare Sponsorship Inquiry</a>
        <p className={styles.meta}>Review a local brief, download it or open email. <a href={inquiry(tier)}>Email draft instead</a>. No payment or reservation.</p>
      </section>)}
    </div>
    <section className={styles.policy} aria-labelledby="sponsor-exclusions">
      <h2 id="sponsor-exclusions">Brand safety and reporting</h2>
      <p>Sponsor placements are for eligible general-audience programming, not Lil Lit or Glowville. We label sponsored content and agree in advance on which reporting we can provide. No minimum impressions, audience geography, or platform availability are guaranteed.</p>
    </section>
  </article>;
}
