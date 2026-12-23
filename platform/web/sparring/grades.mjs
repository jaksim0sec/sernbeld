// What an opponent is made of: how big it is, and how dangerous it is rated.
// Size decides how a blow moves the body; the grade shares names and colours
// with items. Health, power and technique stay with each opponent's own record.
import {getGrade} from '../../../src/core/shared-items.js';
// scale  drawn and struck at this size; brace  least share of its own health a
// body of this size takes before it loses its balance
export const sizes=Object.freeze({
 small:{label:'소형',rank:0,scale:.82,brace:0},
 human:{label:'중형',rank:1,scale:1,brace:0},
 large:{label:'대형',rank:2,scale:1.28,brace:.28},
 huge:{label:'초대형',rank:3,scale:1.9,brace:.35}
});
// Share of its health an opponent of this grade takes before a great blow
// brings it down. Lesser ones fall at once.
const braces={low:0,normal:0,high:.3,rare:.34,heroic:.4,legendary:.45};
// The item colours are made for dark panels; over a bright field they need light.
const light=hex=>'#'+[1,3,5].map(i=>Math.round(255-(255-parseInt(hex.slice(i,i+2),16))*.55).toString(16).padStart(2,'0')).join('');
export function physique({size='human',grade='low',scale}={}){
 const body=sizes[size],rated=getGrade(grade);
 if(!body||!rated)throw Error('Unknown size or grade '+size+' '+grade);
 return {size:body.rank,scale:scale??body.scale,brace:Math.max(body.brace,braces[grade]),grade:rated,
  label:rated.label+(size==='human'?'':' · '+body.label),color:light(rated.color)};
}
