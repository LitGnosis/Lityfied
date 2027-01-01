// Local-only list of known, already published originals; no player history API.
export function createOriginalsList(known){
 const allowed=new Set(known);let favorites=[],recent=[];
 const valid=(values,max)=>Array.isArray(values)?[...new Set(values.filter(id=>typeof id==='string'&&allowed.has(id)))].slice(0,max):[];
 return {
  restore(raw){try{const record=JSON.parse(raw);if(record?.enabled!==true)return false;favorites=valid(record.favorites,allowed.size);recent=valid(record.recent,8);return true;}catch{return false;}},
  serialize(){return JSON.stringify({enabled:true,favorites,recent});},
  has(id){return favorites.includes(id);},
  toggle(id){if(!allowed.has(id))return;if(favorites.includes(id))favorites=favorites.filter(v=>v!==id);else favorites.unshift(id);},
  open(id){if(allowed.has(id))recent=[id,...recent.filter(v=>v!==id)].slice(0,8);},
  clear(){favorites=[];recent=[];},
  favorites(){return [...favorites];},recent(){return [...recent];}
 };
}
