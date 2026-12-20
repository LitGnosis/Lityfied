export const classes=[
 {key:'wisdom',name:'Wisdom',icon:'◉',color:'#a8c8ff',motif:'The archive'},
 {key:'shadow',name:'Shadow',icon:'◒',color:'#d6a4fb',motif:'The undercity'},
 {key:'light',name:'Light',icon:'✦',color:'#ffe29a',motif:'The lantern gate'},
 {key:'truth',name:'Truth',icon:'◇',color:'#a6f8ea',motif:'The mirror court'},
 {key:'illusion',name:'Illusion',icon:'◈',color:'#f5b1e3',motif:'The glass labyrinth'},
 {key:'protection',name:'Protection',icon:'⬡',color:'#aacafa',motif:'The gatewall'},
 {key:'sovereignty',name:'Sovereignty',icon:'◆',color:'#f3ca87',motif:'The throne'},
 {key:'transformation',name:'Transformation',icon:'✶',color:'#c3efae',motif:'The alchemy garden'},
];
const unit=(id,cls,name,cost,attack,health,traits=[],arrive='')=>({id,cls,name,cost,kind:'unit',attack,health,traits,arrive});
const action=(id,cls,name,cost,effect,text)=>({id,cls,name,cost,kind:'action',effect,text});
export const cards=[
 unit('archive','wisdom','Archivist Suri',2,1,3,[],'draw'),
 unit('scribe','wisdom','Signal Scribe',1,1,2),
 action('read','wisdom','Read the Unseen',2,'draw2','Draw two cards.'),
 unit('stalker','shadow','Cipher-9, Night Scout',2,2,1,['rush']),
 unit('shade','shadow','Inkwalker Nox',3,4,2),
 action('ink','shadow','Shadow Needle',2,'bolt','Deal 2 damage to a selected opposing unit or the opposing Oracle.'),
 unit('lamp','light','Lantern Keeper Iona',2,2,2,['ward']),
 unit('dawn','light','Dawnwing Arel',4,3,4,[],'heal'),
 action('flare','light','Lantern Flare',2,'heal','Restore 3 Oracle health, up to 24, and draw a card.'),
 unit('judge','truth','Mirror Judge Sef',3,3,3,[],'disarm'),
 unit('witness','truth','Witness of Glass',1,1,2),
 action('readout','truth','Name the Lie',3,'pierce','Strip Ward and deal 4 damage to an opposing unit.'),
 unit('echo','illusion','Glass Echo Vela',2,2,1,['rush']),
 unit('veil','illusion','Veil-Weaver Nyra',3,2,3,['ward']),
 action('counter','illusion','False Door',2,'counterSpell','Counter: negate the next opposing action card (not a counter).'),
 unit('wall','protection','Gate Sentinel Oren',2,1,4,['guard']),
 unit('citadel','protection','Citadel Warden Tavi',4,3,5,['guard']),
 action('ward','protection','Candle Ward',1,'counterHit','Counter: reduce the next attack on your Oracle by 3.'),
 unit('regent','sovereignty','Sovereign Regent Sol',3,3,3,[],'rally'),
 unit('marshal','sovereignty','Amber Marshal Ren',4,4,4),
 action('edict','sovereignty','Edict of Resolve',2,'rally','Give every allied unit +1 attack this turn. Draw a card.'),
 unit('forge','transformation','Lantern Alchemist Mae',2,2,2,[],'renew'),
 unit('bloom','transformation','Ashbloom Phoenix',5,5,4,['rush']),
 action('renew','transformation','Transmute',2,'evolve','Give a selected allied unit +1 attack and +2 health permanently.'),
];
export const catalogue=Object.fromEntries(cards.map(x=>[x.id,x]));
export const starters={
 'Lantern Vanguard':['wall','wall','lamp','lamp','scribe','scribe','ink','ink','forge','judge','edict','marshal'],
 'Mirror Council':['archive','scribe','stalker','shade','flare','witness','counter','veil','citadel','regent','renew','bloom'],
 'Midnight Accord':['archive','read','stalker','shade','ink','lamp','judge','echo','veil','wall','regent','forge']
};
