import {createRoot} from 'react-dom/client'
import {readFlow} from './model'
import {ExportedGame} from './ExportedGame'
const flow=readFlow(document.getElementById('flow')!.textContent!)
document.title=flow.name
createRoot(document.getElementById('app')!).render(<ExportedGame flow={flow}/>)
