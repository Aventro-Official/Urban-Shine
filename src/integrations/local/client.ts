/* Local-first compatibility adapter.
 * Stores application records and uploaded files in browser IndexedDB.
 * This keeps the existing query call-sites working while removing the hosted backend.
 */
type Row = Record<string, any>;
const DB_NAME = "urban-shine-local";
const DB_VERSION = 1;
const TABLES = ["chemical_prices","customers","formulations","invoices","orders","packing_materials","product_prices","settings","store_products","_assets","_auth"];
let dbPromise: Promise<IDBDatabase> | undefined;
const openDb = () => {
  if (!("indexedDB" in globalThis)) throw new Error("This browser does not support IndexedDB.");
  if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => { const db=req.result; TABLES.forEach(t=>{if(!db.objectStoreNames.contains(t)) db.createObjectStore(t,{keyPath:"id"});}); };
    req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
  return dbPromise;
};
const run = async <T,>(table:string, mode:IDBTransactionMode, fn:(store:IDBObjectStore,resolve:(v:T)=>void,reject:(e:any)=>void)=>void):Promise<T> => {
  const db=await openDb();
  return new Promise((resolve,reject)=>{const tx=db.transaction(table,mode);fn(tx.objectStore(table),resolve,reject);tx.onerror=()=>reject(tx.error);});
};
const all = (table:string) => run<Row[]>(table,"readonly",(s,res,rej)=>{const r=s.getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const put = (table:string,row:Row) => run<void>(table,"readwrite",(s,res,rej)=>{const r=s.put({...row,id:row.id||crypto.randomUUID()});r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});
const del = (table:string,id:string) => run<void>(table,"readwrite",(s,res,rej)=>{const r=s.delete(id);r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});
const matches = (row:Row, filters:Array<(r:Row)=>boolean>) => filters.every(f=>f(row));
class Query {
  private filters:Array<(r:Row)=>boolean>=[];
  private sorts:Array<{key:string;ascending:boolean}>=[];
  private action:"select"|"insert"|"update"|"delete"="select";
  private payload:any;
  private returning=false;
  constructor(private table:string) {}
  select(_columns="*"){this.returning=true;return this;}
  order(key:string,opts?:{ascending?:boolean}){this.sorts.push({key,ascending:opts?.ascending!==false});return this;}
  eq(key:string,value:any){this.filters.push(r=>r[key]===value);return this;}
  is(key:string,value:any){this.filters.push(r=>r[key]===value);return this;}
  insert(value:Row|Row[]){this.action="insert";this.payload=value;return this;}
  update(value:Row){this.action="update";this.payload=value;return this;}
  delete(){this.action="delete";return this;}
  async maybeSingle(){const result=await this.execute();return {data:Array.isArray(result.data)?result.data[0]??null:result.data,error:result.error};}
  async single(){const result=await this.execute();return {data:Array.isArray(result.data)?result.data[0]??null:result.data,error:result.error};}
  then(resolve:any,reject:any){return this.execute().then(resolve,reject);}
  private async execute():Promise<{data:any;error:any}> {
    try {
      let rows=await all(this.table);
      if(this.action==="insert"){
        const input=Array.isArray(this.payload)?this.payload:[this.payload]; const added=input.map((r:Row)=>({...r,id:r.id||crypto.randomUUID(),created_at:r.created_at||new Date().toISOString(),updated_at:new Date().toISOString()}));
        for(const row of added) await put(this.table,row);
        return {data:this.returning?added:null,error:null};
      }
      const selected=rows.filter(r=>matches(r,this.filters));
      if(this.action==="update"){
        for(const row of selected) await put(this.table,{...row,...this.payload,updated_at:new Date().toISOString()});
        return {data:this.returning?selected.map(r=>({...r,...this.payload})):null,error:null};
      }
      if(this.action==="delete"){for(const row of selected) await del(this.table,row.id);return {data:null,error:null};}
      for(const s of this.sorts.slice().reverse()) selected.sort((a,b)=>{const av=a[s.key],bv=b[s.key];const c=av==null?1:bv==null?-1:typeof av==="number"&&typeof bv==="number"?av-bv:String(av).localeCompare(String(bv));return s.ascending?c:-c;});
      return {data:selected,error:null};
    } catch(error:any){return {data:null,error:{message:error?.message||"Local database error"}};}
  }
}
const assetKey=(bucket:string,path:string)=>bucket+":"+path;
const storage={
  from:(bucket:string)=>({
    upload:async(path:string,file:Blob,_opts?:any)=>{
      try {const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);}); await put("_assets",{id:assetKey(bucket,path),data});localStorage.setItem("us_asset_"+assetKey(bucket,path),data);return {data:{path},error:null};}
      catch(error:any){return {data:null,error:{message:error?.message||"File save failed"}};}
    },
    getPublicUrl:(path:string)=>({data:{publicUrl:localStorage.getItem("us_asset_"+assetKey(bucket,path))||""}}),
    remove:async(paths:string[])=>{for(const path of paths){localStorage.removeItem("us_asset_"+assetKey(bucket,path));await del("_assets",assetKey(bucket,path));}return {data:[],error:null};}
  })
};
const listeners=new Set<(event:string,session:any)=>void>();
let session:any=null;
try{session=JSON.parse(localStorage.getItem("us_local_session")||"null");}catch{}
const auth={
  onAuthStateChange:(callback:(event:string,session:any)=>void)=>{listeners.add(callback);return {data:{subscription:{unsubscribe:()=>listeners.delete(callback)}}};},
  getSession:async()=>({data:{session},error:null}),
  getUser:async()=>({data:{user:session?.user??null},error:null}),
  signInWithPassword:async({email,password}:{email:string;password:string})=>{
    const saved=localStorage.getItem("us_local_admin");
    const expected=saved?JSON.parse(saved):{email:"admin@aventrotech.com",password:"Qwerty@123456"};
    if(email!==expected.email||password!==expected.password)return {data:null,error:{message:saved?"Invalid email or password":"Default local login: admin@aventrotech.com / Qwerty@123456"}};
    const user={id:"local-admin",email};session={access_token:"local-session",user};localStorage.setItem("us_local_session",JSON.stringify(session));listeners.forEach(l=>l("SIGNED_IN",session));return {data:{user,session},error:null};
  },
  signOut:async()=>{session=null;localStorage.removeItem("us_local_session");listeners.forEach(l=>l("SIGNED_OUT",null));return {error:null};}
};
export const supabase:any={from:(table:string)=>new Query(table),storage,auth};
export const configureLocalAdmin=(email:string,password:string)=>{localStorage.setItem("us_local_admin",JSON.stringify({email,password}));};
const DATA_TABLES = TABLES.filter((table) => !table.startsWith("_"));
export const localDatabase={
  exportAll:async()=>{const out:Record<string,Row[]>={};for(const table of DATA_TABLES)out[table]=await all(table);out._assets=await all("_assets");return out;},
  importTable:async(table:string,rows:Row[])=>{
    if(!DATA_TABLES.includes(table) && table !== "_assets") throw new Error(`Unsupported backup table: ${table}`);
    if(!Array.isArray(rows)) throw new Error(`Invalid rows for table: ${table}`);
    const db=await openDb();
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction(table,"readwrite");tx.objectStore(table).clear();tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
    for(const row of rows){if(!row || typeof row!=="object" || Array.isArray(row) || !row.id) throw new Error(`Invalid row in table: ${table}`);await put(table,row);}
    if(table==="_assets") for(const row of rows){if(typeof row.data==="string") localStorage.setItem("us_asset_"+row.id,row.data);}
  }
};
