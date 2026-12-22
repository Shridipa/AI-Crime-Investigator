export type Stage="briefing"|"scene"|"interviews"|"board"|"analysis"|"verdict";
export type InterviewPrompt={id:string;prompt:string;answer:string;contradiction:number;note:string};
export type Suspect={id:string;name:string;role:string;initials:string;bio:string;statement:string;features:{motive:number;opportunity:number;alibi:number;witness:number;corroboration:number}};
export type Clue={id:string;title:string;description:string;features:Partial<Record<"motive"|"opportunity"|"alibi"|"witness"|"corroboration",number>>;links:Record<string,number>};
export type Game={id:string;number:string;title:string;subtitle:string;genre:string;location:string;victim:string;time:string;weather:string;culpritId:string;keyClueIds:string[];hook:string;brief:string;quote:string;palette:string;clues:Clue[];suspects:Suspect[];questions:Record<string,InterviewPrompt[]>;reveal:string;art:string};
