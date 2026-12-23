// One row per chapter, in navigation order. The frame and the chapter pages are drawn from this table.
export type Tab = {
  icon:string
  kinds:string[]
  title?:string
  // The line under the title.
  lede?:string
  // Chapters that still link to the original single-file workbench.
  workbench?:boolean
}

export const tabs:Record<string,Tab> = {
  Campaign:{icon:'campaign',kinds:['Campaign','Arcs','Quests','Scenes','Guide']},
  Combat:{icon:'combat',lede:'Steel drawn, dice cast, every wound counted',kinds:[]},
  Maps:{icon:'maps',lede:'Every coast, keep and cellar you have drawn',kinds:['Atlas','Places','Pins'],workbench:true},
  Characters:{icon:'characters',lede:'The company and those who march with it',kinds:['Characters'],workbench:true},
  Sessions:{icon:'sessions',lede:'What was said and done at the table',kinds:['Sessions']},
  Story:{icon:'story',lede:'Arcs, clues and threads still burning',kinds:['Story','Chapters','Adventures','Clues','Threads','Scenes','Quests','Arcs'],workbench:true},
  Notes:{icon:'notes',lede:'Everything worth writing by the fire',kinds:['Notes','Guide']},
  World:{icon:'world',lede:'Places, factions and old wars',kinds:['Places','Factions','Events','Lore']},
  NPCs:{icon:'npcs',lede:'Faces, motives and secrets',kinds:['NPCs']},
  Gear:{icon:'gear',lede:'Arms, wonders and what they cost',kinds:['Gear','Recipes'],workbench:true},
  Monsters:{icon:'monsters',lede:'What waits in the dark',kinds:['Monsters']},
  Prep:{icon:'prep',lede:'Make ready before they arrive',kinds:['Prep','Tables'],workbench:true},
  Rules:{icon:'rules',lede:'The 2024 rules, close at hand',kinds:['Homebrew']},
  Vault:{icon:'vault',lede:'Your journal, kept safe on this device',kinds:[]},
  Legal:{icon:'legal',lede:'Licences, artists and thanks',kinds:[]}
}

export const recordKinds=[...new Set(Object.values(tabs).flatMap(t=>t.kinds))]
