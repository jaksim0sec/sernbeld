// What a weapon does on its own, without mana. Blows reuse the authored motions
// with their own weight and speed, so a new weapon or a changed rhythm is data.
//  string   taps in order; the position survives techniques and dodges
//  counter  the next tap after a perfect dodge
//  rush     the first tap while running
//  plunge   a tap in the air; it lands with the body (blades only)
//  spare    taps while the shot of the string is not loaded, on whoever is close
// power multiplies the weapon's own; rate its speed. lift is how heavy a body it
// throws up (1 light, 2 strong, 3 anything but a boss), pop the upward speed.
export const styles=Object.freeze({
 sword:{
  string:[
   {move:'sword.slash',power:.75,rate:1.25,push:.35},
   {move:'sword.backhand',power:.75,rate:1.2,push:.35},
   {move:'sword.slash',power:.8,rate:1.45,push:.35},
   {move:'sword.cleave',power:1.45,rate:1.45,lift:1,pop:5,push:.65}],
  counter:{move:'sword.dash',power:2.1,rate:1.7,lift:2,pop:4.6,push:.5},
  rush:{move:'sword.dash',power:1.1,rate:1.35,push:.8},
  plunge:{move:'sword.cleave',power:1.5,rate:1.5,lift:1,pop:4.4,push:.7}},
 greatsword:{
  string:[
   {move:'greatsword.gsweep',power:.85,rate:1.15,push:.8},
   {move:'greatsword.gspin',power:.6,rate:1.25,push:.6},
   {move:'greatsword.gslam',power:1.4,rate:1.2,lift:1,pop:5.4,push:.6}],
  counter:{move:'greatsword.gspin',power:1.25,rate:1.6,lift:2,pop:4.8,push:.9},
  rush:{move:'greatsword.gsweep',power:1.15,rate:1.3,push:1.2},
  plunge:{move:'greatsword.gslam',power:1.7,rate:1.4,lift:2,pop:5,push:.9}},
 bow:{
  string:[
   {move:'bow.shot',power:.8,rate:1.3,push:.25},
   {move:'bow.shot',power:.8,rate:1.45,push:.25},
   {move:'bow.pierce',power:1.3,rate:1.4,lift:1,pop:4,push:1}],
  counter:{move:'bow.backstep',power:2.2,rate:1.4,lift:2,pop:4.4,push:.9},
  rush:{move:'bow.shot',power:1,rate:1.5,push:.4}},
 wand:{
  string:[
   {move:'wand.bolt',power:.75,rate:1.35,push:.25},
   {move:'wand.boltL',power:.75,rate:1.35,push:.25},
   {move:'wand.nova',power:1.15,rate:1.35,lift:1,pop:4.6,push:.9}],
  counter:{move:'wand.boltL',power:2.2,rate:1.6,lift:2,pop:4.6,push:.8},
  rush:{move:'wand.bolt',power:1,rate:1.5,push:.4}},
 // Drawn and cut in one, folded back with both hands, turned, and let fall from
 // one leg. Each blow is heavier and further apart than the one-handed sword's.
 hwando:{
  string:[
   {move:'hwando.hdraw',power:1.05,rate:1.2,push:.5},
   {move:'hwando.hfold',power:.85,rate:1.2,push:.4},
   {move:'hwando.hturn',power:.75,rate:1.3,push:.5},
   {move:'hwando.hrooster',power:1.6,rate:1.35,lift:1,pop:4.6,push:.7}],
  counter:{move:'hwando.hpass',power:2.4,rate:1.5,lift:2,pop:4.4,push:.4},
  rush:{move:'hwando.hpass',power:1.2,rate:1.25,push:.5},
  plunge:{move:'hwando.hrooster',power:1.6,rate:1.6,lift:1,pop:4.4,push:.7}},
 // One heavy shot, then time to load. The butt keeps them off meanwhile. After a
 // perfect dodge the ball is always in the barrel.
 jochong:{
  string:[{move:'jochong.jfire',power:3.1,rate:1.15,push:1}],
  spare:[
   {move:'jochong.jbash',power:.8,rate:1.2,push:.9},
   {move:'jochong.jheave',power:1.15,rate:1.2,lift:1,pop:4.2,push:1.3}],
  counter:{move:'jochong.jfire',power:4,rate:1.7,lift:2,pop:3.6,push:1.2}},
 none:{
  string:[
   {move:'basic.unarmed',power:.9,rate:1.35,push:.3},
   {move:'basic.unarmed',power:.9,rate:1.5,push:.3},
   {move:'basic.unarmed',power:1.8,rate:1.1,lift:1,pop:4,push:.9}],
  counter:{move:'basic.unarmed',power:3,rate:1.5,lift:2,pop:4.4,push:1}}
});
// From when another action may take over, in motion seconds. Others: where
// their recovery begins.
export const cancels=Object.freeze({'sword.cleave':.92,'greatsword.gspin':1.16,'greatsword.gslam':.84,'bow.backstep':.68,'bow.rain':.72,'wand.bloomcast':.62,'hwando.hdraw':.42,'hwando.hfold':.46,'hwando.hturn':.74,'hwando.hrooster':.86,'hwando.hpass':.66,'hwando.hflash':1.3,'jochong.jfire':.66,'jochong.jbash':.42,'jochong.jheave':.56,'jochong.jkneel':1.1,'jochong.jscatter':.74,'jochong.jpowder':1.08});
// Shots, and the seconds it takes to load the next.
export const spends=Object.freeze({'jochong.jfire':2.6});
// Techniques that throw light bodies up whatever their mana.
export const lifts=Object.freeze({'sword.cleave':[1,5],'greatsword.gspin':[1,3.8],'greatsword.gslam':[2,5.8],'wand.nova':[2,5.2],'wand.bloomcast':[2,4.8],'wand.thunder':[1,4.2],'hwando.hrooster':[1,4.6],'hwando.hflash':[2,4.6],'jochong.jheave':[1,4.2],'jochong.jpowder':[2,5.4]});
// Techniques that go off like a charge. Only these, and any technique given the
// burst nature with 14 mana or more, throw a grown body through the air;
// a blade or a fist staggers it or knocks it down where it stands.
export const blasts=Object.freeze(new Set(['greatsword.gslam','wand.nova','wand.bloomcast','wand.thunder','jochong.jpowder']));
export const TEMPOS=Object.freeze(['steady','quick','gathered']);
export const tempoIndex=id=>Math.max(0,TEMPOS.indexOf(id));
