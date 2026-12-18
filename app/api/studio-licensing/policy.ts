import {normalize} from '../inquiries/policy';

const tracks = {
  screening: {kind:'events', label:'Screening Network', audience:'Venue/audience', timing:'Screening window'},
  rights: {kind:'licensing', label:'IP and character rights', audience:'Territory/channel', timing:'Term/window'},
  production: {kind:'licensing', label:'Commercial studio production', audience:'Audience/placement', timing:'Delivery window'},
  educator: {kind:'wholesale', label:'Education/library', audience:'Audience/age group (not names)', timing:'Teaching or order window'},
  wholesale: {kind:'wholesale', label:'Book wholesale', audience:'Retail/institutional market', timing:'Buying window'},
} as const;

const fields = new Set(['track','email','organization','country','project','audience','timeline','notes','adultRepresentative','consent','website']);

function field(value:unknown, maximum:number, minimum=0): string|null {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) return null;
  const text=value.trim().replace(/\s+/gu,' ').normalize('NFC');
  return text.length>=minimum && text.length<=maximum ? text : null;
}

export function studioBrief(value:unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v=value as Record<string,unknown>;
  if (Object.keys(v).length !== fields.size || !Object.keys(v).every(key=>fields.has(key)) ||
      v.website !== '' || v.adultRepresentative !== true || v.consent !== true ||
      typeof v.track !== 'string' || !Object.hasOwn(tracks,v.track)) return null;
  const category=tracks[v.track as keyof typeof tracks];
  const project=field(v.project,100,2), audience=field(v.audience,100), timing=field(v.timeline,70), notes=field(v.notes,320,20);
  if (!project || audience===null || timing===null || !notes) return null;
  const raw={
    kind:category.kind,email:v.email,organization:v.organization,country:v.country,
    details:[`Studio portal: ${category.label}`,`Title/project: ${project}`,
      ...(audience ? [`${category.audience}: ${audience}`] : []),
      ...(timing ? [`${category.timing}: ${timing}`] : []),`Brief: ${notes}`].join(' | '),
    adultRepresentative:true,consent:true,website:''
  };
  return normalize(raw) ? raw : null;
}
