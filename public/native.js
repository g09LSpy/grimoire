// Older Workbench workers serve cached / and /src/app.js. This new entry
// point falls outside their file list so it can retire them before boot.
async function openJournal(){
  if(window.__TAURI_INTERNALS__ && 'serviceWorker' in navigator){
    const worker=await navigator.serviceWorker.getRegistration('/')
    if(worker?.scope===location.origin+'/' && worker.active?.scriptURL===location.origin+'/sw.js'){
      await worker.unregister()
    }
  }
  // A new document is required to release the old controller.
  location.replace('/')
}
openJournal().catch(()=>{
  document.body.textContent='Cannot refresh the installed interface. Please restart Grimoire.'
})
