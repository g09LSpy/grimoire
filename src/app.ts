// Entry point and composition root: connect the modules, then register the journal element.
import {Journal,guardUnload} from './app/boot.ts'
import {initDialog} from './app/dialog.ts'
import {hooks} from './app/hooks.ts'
import {render} from './app/render.ts'
import {state} from './app/state.ts'

hooks.render=render
state.side=localStorage.getItem('side')||''
initDialog()
guardUnload()
// Defining the element boots it, so this stays last.
customElements.define('dm-journal',Journal)
