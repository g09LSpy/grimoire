// Pictures from the vault, shown in lists and beside entries.
const urls=new WeakMap<Blob,string>()
/** One address per picture for as long as the vault holds it, so a list that is drawn again does not load it again. */
export function pictureUrl(blob?:Blob){
  if(!blob?.type.startsWith('image/'))return
  let url=urls.get(blob)
  if(!url)urls.set(blob,url=URL.createObjectURL(blob))
  return url
}
/** A portrait kept inside a character is a small JPEG. Anything else is not shown. */
export const savedPortrait=(value:unknown)=>
  typeof value==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(value)?value:undefined
