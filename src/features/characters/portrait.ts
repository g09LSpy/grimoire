// Portraits are stored inside the character, so they are shrunk to a small JPEG first.
export async function shrinkPortrait(file:File){
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),scale=Math.min(1,192/Math.max(bitmap.width,bitmap.height))
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg',.84)
}

export const portraitAllowed=(file:{size:number,type:string})=>
  file.size<=5e6&&['image/png','image/jpeg'].includes(file.type)
