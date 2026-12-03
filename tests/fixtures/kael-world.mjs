// Preserve legacy Kael geometry regressions without a production boot mode.
import {readFile} from 'node:fs/promises';

export async function kaelFixtureSource(source){
  const patch=await readFile(new URL('../../src/world/terrain-patch.part.js',import.meta.url),'utf8');
  const selector='const region = createStarterRegion();';
  const marker='function createLegacyTerrainEdit() {';
  if(!source.includes(selector)||!source.includes(marker))throw Error('Legacy fixture insertion points changed');
  return source.replace(marker,patch+'\n'+marker).replace(selector,'const region = SERNBELD;');
}
export async function installKaelFixture(page){
  await page.route('**/game.js',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await kaelFixtureSource(await response.text())});
  });
}
