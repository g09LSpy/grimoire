// One row per chapter, in navigation order. The frame and the chapter pages are drawn from this table.
export type Tab = {
  icon:string
  kinds:string[]
  title?:string
  // Chapters that still link to the original single-file workbench.
  workbench?:boolean
}

export const tabs:Record<string,Tab> = {
  Campaign:{icon:'campaign',kinds:['Campaign','Arcs','Quests','Scenes','Guide'],title:'Campaign dashboard'},
  Maps:{icon:'maps',kinds:['Atlas','Places','Pins'],workbench:true},
  Characters:{icon:'characters',kinds:['Characters'],workbench:true},
  Sessions:{icon:'sessions',kinds:['Sessions']},
  Story:{icon:'story',kinds:['Story','Chapters','Adventures','Clues','Threads','Scenes','Quests','Arcs'],workbench:true},
  Notes:{icon:'notes',kinds:['Notes','Guide']},
  World:{icon:'world',kinds:['Places','Factions','Events','Lore']},
  NPCs:{icon:'npcs',kinds:['NPCs']},
  Gear:{icon:'gear',kinds:['Gear','Recipes'],workbench:true},
  Monsters:{icon:'monsters',kinds:['Monsters']},
  Prep:{icon:'prep',kinds:['Prep','Tables'],workbench:true},
  Rules:{icon:'rules',kinds:['Homebrew']},
  Vault:{icon:'vault',kinds:[]},
  Legal:{icon:'legal',kinds:[]}
}

export const recordKinds=[...new Set(Object.values(tabs).flatMap(t=>t.kinds))]
