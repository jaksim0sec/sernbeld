// The original loading screen (index.html, .loading), there from the first
// paint until the first picture is complete. Pages without it are unaffected.
const cover=()=>document.getElementById('loading');
let shown=0;
export const loading={
 // share: 0..1 of the way; it never goes back.
 step(share){
  shown=Math.max(shown,Math.min(1,share));const n=cover();if(!n)return;
  n.querySelector('b').style.width=(shown*100).toFixed(1)+'%';
 },
 fail(message){
  const n=cover();if(!n)return;n.querySelector('p').textContent='불러오지 못했어 · 새로고침해 줘';
  const d=document.createElement('small');d.textContent=String(message).slice(0,200);n.append(d);
 },
 done(){const n=cover();if(!n||n.classList.contains('done'))return;loading.step(1);n.classList.add('done');setTimeout(()=>n.remove(),700);},
 get open(){const n=cover();return !!n&&!n.classList.contains('done');}
};
