// Paste a stat block: a text box, and the filled editor after it.
import {pasteMonster} from '../../homebrew/paste.ts'
import type {Draft} from './brew-draft.ts'
import {btn} from './ui.ts'

export const pasteView=()=>'<form class="panel stack paste"><div class="split"><h3>Paste a stat block</h3>'+btn('back','Back')+'</div>'+
  '<p>Copy the text of a creature from a page, a PDF or your notes. Grimoire fills in the monster form, and you check it before anything is saved.</p>'+
  '<label>Text of the stat block<textarea name="block" rows="16" required spellcheck="false" placeholder="Bog Hound&#10;Medium Beast, Unaligned&#10;AC 13&#10;HP 22 (4d8 + 4)…"></textarea></label>'+
  '<p class="error" role="alert" id="paste-error"></p>'+
  '<div class="actions"><button class="primary">Fill in the form</button></div></form>'

/** Throws a plain sentence when the text is not a stat block. */
export function pasteDraft(text:string):Draft{
  const {title,brew,notes,unread}=pasteMonster(text)
  return {title,brew,source:text,notes:['Filled in from your text. Compare it with the original before you save.',...notes,
    ...(unread.length?['These lines were not understood. Look for them under Description or Other details: '+unread.join(' / ')]:[])]}
}
