// The parts of the Gear chapter. The library draws the same row above its wall.
export const gearParts=[['wares','Wares'],['shops','Shops'],['treasure','Treasure'],['stash','Party stash'],['recipes','Recipes']] as const
export type Part=typeof gearParts[number][0]
export const partsNav=(now:Part)=>`<nav class="tabs gear-nav" aria-label="Gear">${gearParts.map(([id,name])=>`<button type="button" data-gear="part" data-key="${id}"${id===now?' aria-current="true"':''}>${name}</button>`).join('')}</nav>`
