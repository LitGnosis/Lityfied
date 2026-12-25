/** Exact publisher-reviewed raw interview renditions, not a remote manifest or a proxy. */
export const LICENSE='https://creativecommons.org/licenses/by-sa/4.0/';
export const INTERVIEWS=Object.freeze([
 Object.freeze({id:'donald-hoffman',title:'Donald Hoffman on what reality is',subject:'Perception & consciousness',duration:2921.92,source:'https://themindoftheuniverse.org/play?id=Donald_Hoffman',src:'https://peertube.beeldengeluid.nl/static/webseed/10e8d4ab-7007-40c8-84b2-eab301d8f181-1080.mp4',caption:'/universe/mindset/assets/donald-hoffman.vtt',poster:'/universe/mindset/assets/donald-hoffman.svg'}),
 Object.freeze({id:'john-list',title:'John List on changing the rules of economy',subject:'Behavioral economics',duration:2940.72,source:'https://themindoftheuniverse.org/play?id=John_List',src:'https://peertube.beeldengeluid.nl/static/webseed/305df4b1-5001-4b9d-81c2-11cb0be5047e-1080.mp4',caption:'/universe/mindset/assets/john-list.vtt',poster:'/universe/mindset/assets/john-list.svg'}),
]);
export function getInterview(id){return INTERVIEWS.find(row=>row.id===id)||null;}
export function matchesExpectedMedia(row,metadata){
 return !!row&&Number.isFinite(metadata?.duration)&&Math.abs(metadata.duration-row.duration)<2&&metadata?.height>=720&&metadata?.width>=1280;
}
