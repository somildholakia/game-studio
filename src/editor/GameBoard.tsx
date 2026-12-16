import {useRef,useState} from 'react'
import {starter,buildBoard,themes,pieces,paint,type Piece,type Board} from '../core/gameBoard'
import type {Project} from '../core/project'
import './board.css'

export function GameBoard({apply,disabled}:{apply:(p:Project)=>void,disabled:boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [name,setName]=useState('Sunset Island')
 const [theme,setTheme]=useState<keyof typeof themes>('Apricot')
 const [tool,choose]=useState<Piece>('Gem')
 const [history,set]=useState<Board[]>(()=>[starter()])
 const board=history[history.length-1]
 const remember=(b:Board)=>set(h=>[...h.slice(-99),b])
 const missing=!board.includes('Hero')?'Place the hero':!board.includes('Exit')?'Place the exit':''
 const gems=board.filter(p=>p==='Gem').length
 const mime='application/x-studio-piece'
 return <><button className="createGame" disabled={disabled} onClick={()=>dialog.current?.showModal()}>＋ Create a game</button>
 <dialog className="builder" ref={dialog} aria-label="Island builder">
 <div className="boardRow"><b>✦ &nbsp; ISLAND BUILDER</b><button onClick={()=>dialog.current?.close()}>Close</button></div>
 <div className="boardLayout"><div>
 <input aria-label="Game name" maxLength={48} value={name} onChange={e=>setName(e.target.value)}/>
 <p>Drag a piece onto the island or choose one and tap a square. A new piece replaces what’s there.</p>
 <div className="palette">{(Object.keys(pieces) as Piece[]).map(key=>
 <button key={key} draggable aria-pressed={tool===key} onClick={()=>choose(key)}
 onDragStart={e=>{choose(key);e.dataTransfer.setData(mime,key)}}>
 <b style={{color:pieces[key][1]}}>{pieces[key][0]}</b> {key}</button>)}</div>
 <p aria-live="polite"><strong>{tool}</strong> · {pieces[tool][2]}</p>
 <div className="boardRow">{(Object.keys(themes) as Array<keyof typeof themes>).map(t=>
 <button key={t} style={{background:themes[t][0]}} aria-pressed={theme===t} onClick={()=>setTheme(t)}>{t}</button>)}</div>
 </div><div>
 <div className="island" style={{background:themes[theme][1]}}>{board.map((p,i)=>
 <button key={i} aria-label={String.fromCharCode(65+i%7)+(1+Math.floor(i/7))+' '+(p||'empty')}
 title={p||'Place '+tool} style={{color:p?pieces[p][1]:undefined}}
 onClick={()=>remember(paint(board,i,tool))}
 onDragOver={e=>{if(e.dataTransfer.types.includes(mime))e.preventDefault()}}
 onDrop={e=>{e.preventDefault();const key=e.dataTransfer.getData(mime);if(Object.hasOwn(pieces,key))remember(paint(board,i,key as Piece))}}>
 {p?pieces[p][0]:'·'}</button>)}</div>
 <div className="boardRow"><button disabled={history.length<2} onClick={()=>set(history.slice(0,-1))}>Undo placement</button>
 <button onClick={()=>remember(Array(49).fill(null))}>Clear</button><button onClick={()=>remember(starter())}>Example</button></div>
 </div></div>
 <div role="status">{missing||(gems?'Collect '+gems+' '+(gems===1?'gem':'gems')+' to unlock the exit.':'Race to the exit.')} · 5 lives</div>
 <div className="boardRow"><small>Replaces the current project. Use Undo to restore it. Press Play to try your level.</small>
 <button className="createGame" disabled={!!missing||disabled} onClick={()=>{apply(buildBoard(board,name,theme));dialog.current?.close()}}>Open in 3D →</button></div>
 </dialog></>
}
