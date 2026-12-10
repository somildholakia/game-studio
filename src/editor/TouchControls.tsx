import {useEffect,useRef} from 'react';import {bindTouchControls,type Control} from '../runtime/controls';
export function TouchControls({onChange,onVirtualJump,canJump=true}:{canJump?:boolean;onChange:(control:Control,active:boolean)=>void;onVirtualJump:()=>boolean}){
 const root=useRef<HTMLDivElement>(null);const callbacks=useRef({onChange,onVirtualJump});callbacks.current={onChange,onVirtualJump};
 useEffect(()=>bindTouchControls(root.current!,(c,v)=>callbacks.current.onChange(c,v),()=>callbacks.current.onVirtualJump()).dispose,[]);
 return <div ref={root} className="touch-controls" role="group" aria-label="Game movement controls">{(['up','left','down','right','jump'] as const).map((c,i)=><button key={c} type="button" hidden={c==='jump'&&!canJump} data-control={c} aria-label={['Move forward','Move left','Move backward','Move right','Jump'][i]}>{['↑','←','↓','→','Jump'][i]}</button>)}</div>;
}
