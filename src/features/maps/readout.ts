/** Change a line of text that follows the camera. A new text node would have the browser look at the style of the whole page
 *  again, for every frame of a pan or zoom. The same node with other text does not. */
export function tell(line:Element,text:string){
  const node=line.firstChild
  if(node?.nodeType!==3||node.nextSibling)line.textContent=text
  else if(node.nodeValue!==text)node.nodeValue=text
}
