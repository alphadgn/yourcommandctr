export type HistoryMessage = { id:string; created_at:string };
export function latestMessages<T extends HistoryMessage>(rows:T[]):T[] {
 return Array.from(new Map(rows.map(row=>[row.id,row])).values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)).slice(-100);
}
