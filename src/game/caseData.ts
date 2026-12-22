export type Clue = { id:string; title:string; description:string; features: Partial<Record<"motive"|"opportunity"|"alibi"|"witness"|"corroboration",number>> };
export type Suspect = { id:string; name:string; role:string; initials:string; bio:string; statement:string; features:{motive:number;opportunity:number;alibi:number;witness:number;corroboration:number} };
export const CASE = { title:"The Ashcombe Murder", victim:"Elias Ashcombe", location:"Ashcombe Gallery, London", culpritId:"leon" };
export const SUSPECTS:Suspect[] = [
 {id:"mara",name:"Mara Ashcombe",role:"Daughter · Art dealer",initials:"MA",bio:"Elias's daughter. Their relationship had fractured over the future of the family collection.",statement:"I left the gallery before nine. I had no reason to go back.",features:{motive:.82,opportunity:.58,alibi:.48,witness:.5,corroboration:.25}},
 {id:"leon",name:"Leon Vale",role:"Head of security",initials:"LV",bio:"A former police officer who managed the building's security systems and held a master key.",statement:"I stayed in the security office all evening. The power issue was routine.",features:{motive:.72,opportunity:.94,alibi:.16,witness:.24,corroboration:.91}},
 {id:"ines",name:"Ines Duarte",role:"Archive curator",initials:"ID",bio:"The curator responsible for cataloguing Ashcombe's private collection and records.",statement:"I was in the archive room until the storm passed. I heard nothing unusual.",features:{motive:.38,opportunity:.51,alibi:.62,witness:.66,corroboration:.31}},
];
export const CLUES:Clue[] = [
 {id:"key",title:"Duplicate service key",description:"A freshly cut key blank is missing from the maintenance drawer.",features:{opportunity:.35,corroboration:.25}},
 {id:"glass",title:"Shattered display glass",description:"The case was broken from the inside, not forced from the gallery door.",features:{opportunity:.15}},
 {id:"mud",title:"Wet boot impression",description:"A narrow tread leads from the west service corridor toward the gallery.",features:{opportunity:.4,corroboration:.4}},
 {id:"ledger",title:"Ledger dust outline",description:"A clean rectangle in the dust marks where a heavy book was removed.",features:{motive:.2,corroboration:.15}},
 {id:"reset",title:"Power reset log",description:"The west wing circuit was manually reset from the security console at 9:27 PM.",features:{opportunity:.5,alibi:.3,corroboration:.45}},
 {id:"clock",title:"Stopped mantel clock",description:"The clock stopped at 9:32 PM after a sharp impact; the glass is cracked inward.",features:{opportunity:.15}},
 {id:"thread",title:"Dark uniform thread",description:"A short fibre caught on the service door latch matches the gallery's security uniform fabric.",features:{opportunity:.3,corroboration:.3}},
 {id:"receipt",title:"Unusual shipping receipt",description:"A courier receipt lists a private shipment arranged under a security department code.",features:{motive:.35,corroboration:.35}},
];
