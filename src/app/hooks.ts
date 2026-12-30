// Calls that point back up the module graph. The composition root fills them in, which keeps imports one-way.
export const hooks = {
  render:async():Promise<void>=>{},
  // Remembers where the open map is in view, for a redraw that the DM did not ask for.
  keepView:()=>{}
}
