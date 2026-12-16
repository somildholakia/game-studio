import {createRoot} from 'react-dom/client'
import {readFlow} from './model'
import {Run} from './Run'
const flow=readFlow(document.getElementById('flow')!.textContent!)
document.title=flow.name
createRoot(document.getElementById('app')!).render(<Run flow={flow}/>)
