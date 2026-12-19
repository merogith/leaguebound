import React from 'react';
export type Lesson={kind:'preparation'|'journey';initialPosition:number;initialCaught:number;initialEvolved:number};
export function LessonGuide({steps,act,finish}:{steps:{label:string;complete:boolean;help:string;action:string}[];act:()=>void;finish:()=>void}){
 const current=steps.find(s=>!s.complete),done=steps.filter(s=>s.complete).length;
 return <section className="lesson-guide" aria-label="Active lesson"><div><b>{current?.label||'Lesson complete'}</b><p>{current?.help||'You completed the actions using the real preparation and battle controls.'}</p><ol>{steps.map(s=><li key={s.label} data-lesson-complete={s.complete?'true':'false'}>{s.complete?'✓ ':''}{s.label}</li>)}</ol></div><div><span>{done} / {steps.length} complete</span>{current?<button className="secondary" onClick={act}>{current.action==='Start training battle'?'Play lesson battle':current.action}</button>:<button className="primary" onClick={finish}>Finish lesson</button>}<button className="text-button" onClick={finish}>Leave lesson</button></div></section>;
}
