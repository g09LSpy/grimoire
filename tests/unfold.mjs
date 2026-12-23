// The map editor shows one section of its panels at a time. Tests of what the controls do, not of how they fold,
// keep every section open. studio.browser.mjs, design.browser.mjs and brushes.browser.mjs cover the folding itself.
export const unfold=target=>target.addInitScript(()=>{
  const open=()=>{for(const d of document.querySelectorAll('.atlas-tools details:not([open])'))d.open=true}
  new MutationObserver(open).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
})
