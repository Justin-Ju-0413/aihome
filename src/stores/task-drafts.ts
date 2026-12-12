import {create} from 'zustand';
export type TaskDraft={task:string;target:string;model:string;provider:string;skill:string};
type State={drafts:Record<string,TaskDraft>;save:(root:string,draft:TaskDraft)=>void;remove:(root:string)=>void};
// Prompt drafts stay in the current tab's memory. Credentials are never included.
export const useDrafts=create<State>(set=>({
 drafts:{},save:(root,draft)=>set(state=>({drafts:{...state.drafts,[root]:draft}})),
 remove:root=>set(state=>{const drafts={...state.drafts};delete drafts[root];return {drafts}})
}));
