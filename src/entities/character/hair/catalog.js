export const HAIR_STYLES = Object.freeze({
 'bob-01':'01 레이어드 단발',
 'bun-07':'07 번헤어',
 'twins-08':'08 트윈테일',
 'part-11':'11 가르마컷',
 'crop-12':'12 가일컷'
});
export const HAIR_COLOR = '#dcbeb9';

export function normalizeHair(value) {
 if(value?.version!==1||typeof value.style!=='string'||!Object.hasOwn(HAIR_STYLES,value.style))return undefined;
 return {
  version:1,style:value.style,
  front:value.front==='mirrored'?'mirrored':'swept',
  flyaway:value.flyaway!==false,
  color:typeof value.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color)?value.color.toLowerCase():HAIR_COLOR
 };
}
