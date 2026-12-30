// Test stand-in for Firebase: fake signed-in owner and an in-memory Firestore with sample data.
(function(){
const st=[["Bengaluru","Karnataka",240],["Mumbai","Maharashtra",200],["Pune","Maharashtra",120],["Hyderabad","Telangana",90],["Chennai","Tamil Nadu",70],["New Delhi","Delhi",60],["Ahmedabad","Gujarat",40],["Kochi","Kerala",25],["Jaipur","Rajasthan",15],["Kolkata","West Bengal",12],["","Unknown",8]];
const titles=["Managing Director","Head of Sustainability","Design Director","Project Director","MEP Manager","Purchase Head","Architect","CEO","Sales Executive"];
const rows=[];let k=0;
for(const [city,state,n] of st)for(let i=0;i<n;i++){const co=`${city||"Misc"} Builders ${i%15+1}`;rows.push([`Person ${k}`,i%5===4?"":`p${k}@${i%7===0?"gmail.com":"co"+(i%15)+".in"}`,i%3?"98"+String(k).padStart(8,"0"):"",titles[k%titles.length],co,city,state,"",`u${k}`,0]);k++}
const docs={contacts:{},lists:{l1:{name:"Expo list Dec 2026",at:Date.now()-86400000*5,n:rows.length}},users:{"a@b.com":{email:"a@b.com",at:Date.now()}},admin:{},logins:{},settings:{companies:{json:JSON.stringify({"bengaluru builders 1":{name:"Bengaluru Builders 1",est:"1998",site:"bb1.example.com",res:"80%",com:"20%",std:"IGBC Gold, GRIHA",loc:"Bengaluru",ceo:"A. Kumar",desc:""},"mumbai builders 2":{name:"Mumbai Builders 2",est:"2005",res:"30%",com:"70%",std:"",loc:"Mumbai"},"pune builders 3":{name:"Pune Builders 3",res:"50%",com:"50%",std:"LEED Platinum"}})}}};
for(let i=0;i*500<rows.length;i++)docs.contacts["l1_"+String(i).padStart(3,"0")]={list:"l1",json:JSON.stringify(rows.slice(i*500,i*500+500))};

window.__writes=[];window.__drive=[];
const stamp=()=>Object.fromEntries(Object.entries(docs).map(([c,v])=>[c,(window.__ver&&window.__ver[c]||0)+"|"+Object.keys(v).length]));
window.__ver={};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{"content-type":"application/json"}});
const realFetch=window.fetch.bind(window);
window.fetch=async(u,o={})=>{
  u=String(u);
  if(u.startsWith("https://fake-drive/")){window.__drive.push(["put",o.body&&o.body.name]);return J({id:"drv"+window.__drive.length,webViewLink:"https://drive.google.com/file/d/drv"+window.__drive.length+"/view"})}
  const i=u.indexOf("/api/");if(i<0)return realFetch(u,o);
  const p=u.slice(i+5).split("?")[0].split("/").map(decodeURIComponent),m=(o.method||"GET");
  const hdr=o.headers||{};if(!hdr.authorization&&p[0]!=="session")return J({error:"Please sign in again."},401);
  const body=o.body?JSON.parse(o.body):null;
  if(p[0]==="session")return J({token:"t",email:"chiragrajbr@gmail.com",owner:true});
  if(p[0]==="me")return J({email:"chiragrajbr@gmail.com",owner:true,drive:true});
  if(p[0]==="stamp")return J(stamp());
  if(p[0]==="signals"){window.__sig=window.__sig||[];
    const S=[["MahaRERA tightens rules for Mumbai developers","MH",["policy"],[]],["Prestige plans Whitefield launch","KA",["launch"],["bengaluru builders 1"]]].map((x,i)=>({id:"s"+i,title:x[0],url:"https://example.com/"+i,source:"ET Realty",feed:"",at:new Date(Date.now()-i*36e5).toISOString(),snippet:"Snippet "+i,states:[x[1]],topics:x[2],companies:x[3],names:x[3].length?["Bengaluru Builders 1"]:[],saved:!!window.__sv?.[i]}));
    if(m==="GET"&&!p[1]){const u2=new URL(u,location.href).searchParams;window.__sigq=u2.toString();let r=S;if(u2.get("state"))r=r.filter(x=>x.states.includes(u2.get("state")));if(u2.get("company"))r=r.filter(x=>x.companies.includes(u2.get("company")));return J({items:r,next:null,status:{at:Date.now()-6e4,added:2,seen:2,tracked:5,sources:[{label:"Google News: x",ok:false,n:0,err:"HTTP 503"}]}})}
    if(m==="PUT"){window.__sv=window.__sv||{};window.__sv[p[1].slice(1)]=body.saved;return J({ok:true})}
    return J({ok:true,added:1,sources:[]})}
  if(p[0]==="col"){const c=p[1],id=p[2];docs[c]=docs[c]||{};
    if(m==="GET"&&!id){const after=new URL(u,location.href).searchParams.get("after")||"";const ids=Object.keys(docs[c]).sort().filter(k=>k>after);const lim=c==="contacts"?30:200;const part=ids.slice(0,lim);return J({docs:part.map(k=>({id:k,data:docs[c][k]})),next:ids.length>lim?part[part.length-1]:null})}
    if(m==="GET")return J(docs[c][id]?{exists:true,data:docs[c][id]}:{exists:false});
    if(m==="PUT"){window.__writes.push([c,id,body.merge?"merge":"set"]);docs[c][id]=body.merge?Object.assign({},docs[c][id]||{},body.data):body.data;window.__ver[c]=(window.__ver[c]||0)+1;return J({ok:true})}
    if(m==="DELETE"){delete docs[c][id];window.__ver[c]=(window.__ver[c]||0)+1;return J({ok:true})}}
  if(p[0]==="drive"&&p[1]==="session"){window.__drive.push(["session",body.name,body.path.join("/")]);return J({url:"https://fake-drive/up"})}
  if(p[0]==="drive"&&p[1]==="share"){window.__drive.push(["share",body.email]);return J({ok:true})}
  if(p[0]==="backup"){window.__drive.push(["backup"]);const n=Object.values(docs.contacts).reduce((a,d)=>a+JSON.parse(d.json).length,0);const note={at:Date.now(),by:"chiragrajbr@gmail.com",folder:"2026-12-17 1930",contacts:n,link:"https://drive.google.com/drive/folders/fake"};docs.settings.backup=note;window.__ver.settings=(window.__ver.settings||0)+1;return J({...note,files:["marketing-hub-backup.json","contacts.csv"]})}
  return J({error:"Not found"},404);
};
window.google={accounts:{id:{initialize:o=>{window.__gcb=o.callback},renderButton:el=>{el.innerHTML='<button id="fakeg">Sign in with Google</button>'},disableAutoSelect:()=>{}}}};
})();
