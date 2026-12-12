export type Account = { id:string; label:string; source:'vault'|'workbench'|'local'; provider:string; model:string; checked?:string; status?:string };
export type Profile = { id:string; label:string; tool:string; model:string; account:string; favorite:boolean };
export type Change = { id:string; tool:string; path:string; before:string; after:string; at:number };
export type ModelState = {locked:boolean;accounts:Account[];profiles:Profile[];history:Change[]};
export type Intent = { tool:string;model:string;account:string };
