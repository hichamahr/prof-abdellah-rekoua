const $=id=>document.getElementById(id),v=id=>$(id).value.trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=new Date().toLocaleDateString('en-CA');
const supabaseClient=window.supabase?.createClient('https://aqywkjkvlkzyzjwllqax.supabase.co','sb_publishable_acD3H0EPTk9Dnit2QpW9zQ_jVhjc_Sd')||null;
let S={students:[{id:'a',nom:'Ahmed (exemple)',fil:'PC',tel:''},{id:'b',nom:'Salma (exemple)',fil:'SM',tel:''},{id:'c',nom:'Yassine (exemple)',fil:'SVT',mode:'En ligne',tel:''}],ex:[],copies:[],abs:{}};
let vue='home',role='p',page='Accueil',me='a',db,canSave=true,armed='';
let profAuthenticated=false,syncTail=Promise.resolve(),remoteStudent=null,remotePresence=[];

function idb(){return new Promise((ok,no)=>{const r=indexedDB.open('rekoua',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onsuccess=()=>ok(r.result);r.onerror=no})}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isExample=s=>/\(exemple\)/i.test(s.nom||'');
function migrateLocalIds(){
 let changed=false;
 const studentIds=new Map(),seanceIds=new Map();
 (S.students||[]).forEach(s=>{if(!UUID.test(s.id)){const old=s.id;s.id=crypto.randomUUID();studentIds.set(old,s.id);changed=true}});
 (S.seances||[]).forEach(s=>{if(!UUID.test(s.id)){const old=s.id;s.id=crypto.randomUUID();seanceIds.set(old,s.id);changed=true}});
 const remapStudent=id=>studentIds.get(id)||id;
 (S.seances||[]).forEach(s=>{const p={};Object.entries(s.p||{}).forEach(([id,status])=>p[remapStudent(id)]=status);if(JSON.stringify(p)!==JSON.stringify(s.p||{})){s.p=p;changed=true}});
 Object.values(S.abs||{}).forEach(day=>{Object.entries(day||{}).forEach(([id,status])=>{if(studentIds.has(id)){day[remapStudent(id)]=status;delete day[id];changed=true}})});
 for(const list of [S.copies,S.res,S.rep,S.msg]) (list||[]).forEach(x=>{if(studentIds.has(x.el)){x.el=remapStudent(x.el);changed=true}});
 if(studentIds.has(me)){me=remapStudent(me);changed=true}
 if(S.sync){
  (S.sync.students||[]).forEach(s=>{if(studentIds.has(s.id)){s.id=remapStudent(s.id);changed=true}});
  (S.sync.seances||[]).forEach(s=>{if(seanceIds.has(s.id)){s.id=seanceIds.get(s.id);changed=true}});
  (S.sync.attendance||[]).forEach(a=>{if(studentIds.has(a.student_id)){a.student_id=remapStudent(a.student_id);changed=true}if(seanceIds.has(a.seance_id)){a.seance_id=seanceIds.get(a.seance_id);changed=true}});
 }
 return changed;
}
function persistLocal(){if(!db||!canSave)return;try{const t=db.transaction('s','readwrite');t.objectStore('s').put(S,'d');t.onabort=()=>say('Enregistrement impossible (espace insuffisant ?).')}catch(e){say('Enregistrement impossible.')}}
async function load(){try{db=await idb();const d=await new Promise((ok,no)=>{const r=db.transaction('s').objectStore('s').get('d');r.onsuccess=()=>ok(r.result);r.onerror=no});if(d)S=d;const c=S.students.find(s=>s.id==='c');if(c&&!c.mode)c.mode='En ligne';if(migrateLocalIds())persistLocal()}catch(e){canSave=false;say('Enregistrement indisponible : les données seront perdues à la fermeture.')}render()}
function save(){persistLocal();if(profAuthenticated)queueSync()}
function say(t){$('msg').textContent=t}
function pdf(id){const f=$(id).files[0];if(!f)return null;if(!/\.pdf$/i.test(f.name)||f.size>10e6){say('Choisissez un fichier PDF de moins de 10 Mo.');return null}return f}

const st=i=>S.students.find(s=>s.id===i)||(remoteStudent?.id===i?remoteStudent:{nom:'?'});
const avg=i=>{const n=S.copies.filter(c=>c.el===i&&c.note!=='').map(c=>+c.note);return n.length?(n.reduce((a,b)=>a+b)/n.length).toFixed(1)+'/20':'pas encore de note'};
const see=(k,i,f,txt)=>`<button class="g" data-a="see" data-k="${k}" data-i="${i}" data-f="${f}">${txt}</button>`;
const del=(a,i)=>`<button class="g" data-a="${a}" data-i="${i}">${armed===a+i?'Confirmer ?':'Supprimer'}</button>`;
const filOpt=all=>(all?['Toutes']:[]).concat('PC','SM','SVT','STE','STM').map(f=>`<option>${f}</option>`).join('');

const P={
Accueil(){const wait=S.copies.filter(c=>c.note===''&&!c.rem).length,ab=Object.values(S.abs[today]||{}).filter(x=>x==='Absent').length;
return `<div class="hero"><div><h1>Bonjour,<b>Prof Rekoua</b></h1><p>Vos élèves, vos exercices et vos corrections au même endroit.</p></div><div><h1>Que voulez-vous<b>faire ?</b></h1><div class="tiles">${[['Élèves',S.students.length,'élèves'],['Séances',(S.seances||[]).length,'séances'],['Exercices',S.ex.length,'exercices envoyés'],['Copies',wait,'copies à corriger']].map(x=>`<button data-a="go" data-i="${x[0]}"><strong>${x[1]}</strong>${x[2]}</button>`).join('')}</div></div></div>`},
'Élèves'(){return `<h2>Mes<b>élèves</b></h2><div class="card row" style="justify-content:start"><textarea id="nom" rows="3" placeholder="Un nom par ligne : vous pouvez en coller plusieurs, les comptes sont créés automatiquement" aria-label="Noms des élèves" style="min-width:260px"></textarea><select id="fil" aria-label="Filière">${filOpt()}</select><select id="mode" aria-label="Groupe"><option>Groupe 1</option><option>Groupe 2</option><option>Groupe 3</option><option>Groupe 4</option></select><input id="tel2" placeholder="Téléphone de l’élève" aria-label="Téléphone de l’élève"><input id="tel" placeholder="Téléphone du parent" aria-label="Téléphone du parent"><button class="o" data-a="addS">Ajouter l’élève</button></div>`+S.students.map(s=>`<div class="card"><div class="row"><span><b>${esc(s.nom)}</b> <span class="tag">${s.fil}</span> <span class="tag">${s.mode||'Présentiel'}</span><br><span class="muted">Identifiant : ${esc(lg(s))}. ${esc(s.tel)} ${suivi(s.id)}</span></span><span class="row"><button class="g" data-a="bilan" data-i="${s.id}">Bilan</button>${del('delS',s.id)}</span></div></div>`).join('')},
'Présence'(){const d=S.abs[today]||{};return `<h2>Présence du<b>${new Date().toLocaleDateString('fr-FR')}</b></h2>`+S.students.filter(s=>s.mode!=='En ligne').map(s=>`<div class="card"><div class="row"><b>${esc(s.nom)}</b><span class="row">${['Présent','Absent','Retard','Justifié'].map(x=>`<button class="${d[s.id]===x?'on':'g'}" data-a="abs" data-i="${s.id}" data-f="${x}">${x}</button>`).join('')}</span></div></div>`).join('')},
Exercices(){return `<h2>Envoyer un<b>exercice</b></h2><div class="card row" style="align-items:end"><label>Titre<input id="titre"></label><label>Unité<select id="unite">${['Ondes mécaniques','Ondes lumineuses','Nucléaire','Électricité (RC, RL, RLC)','Mécanique','Acido-basique','Cinétique chimique'].map(u=>`<option>${u}</option>`).join('')}</select></label><label>Filière<select id="fil">${filOpt(1)}</select></label><label>Date limite<input type="date" id="lim" min="${today}"></label><label>Fichier PDF<input type="file" id="f" accept="application/pdf"></label><button class="o" data-a="addE">Envoyer l’exercice</button></div>`+(S.ex.map(e=>`<div class="card"><div class="row"><span><b>${esc(e.titre)}</b> <span class="tag">${e.fil}</span><br><span class="muted">${e.unite}${e.lim?', à rendre avant le '+e.lim:''}</span></span><span class="row">${see('ex',e.id,'file','Voir le PDF')}${del('delE',e.id)}</span></div></div>`).join('')||'<p class="muted">Aucun exercice. Ajoutez un titre et un PDF ci-dessus.</p>')},
Copies(){return `<h2>Copies et<b>corrections</b></h2>`+(S.copies.map(c=>`<div class="card"><div class="row"><span><b>${esc(st(c.el).nom)}</b><br><span class="muted">${esc((S.ex.find(e=>e.id===c.ex)||{}).titre)}, reçue le ${c.date}</span></span>${see('copies',c.id,'file','Voir la copie')}</div><textarea id="r${c.id}" rows="3" placeholder="Vos remarques et corrections" aria-label="Remarques">${esc(c.rem)}</textarea><div class="row" style="justify-content:start"><input type="number" id="n${c.id}" min="0" max="20" step="0.25" value="${c.note}" placeholder="Note /20" aria-label="Note sur 20"><label>Correction en PDF (facultatif)<input type="file" id="c${c.id}" accept="application/pdf"></label>${c.corr?see('copies',c.id,'corr','Voir la correction'):''}<button class="o" data-a="fix" data-i="${c.id}">Envoyer la correction</button></div></div>`).join('')||'<p class="muted">Aucune copie reçue. Elles apparaîtront ici dès qu’un élève en envoie une.</p>')}
};

function eleve(){const s=st(me),list=S.ex.filter(e=>e.fil==='Toutes'||e.fil===s.fil);
return `<h2>Devoirs<b>à faire</b></h2><p>Bonjour <b>${esc(s.nom)}</b> (${s.mode||'Présentiel'}). Moyenne : <b>${avg(me)}</b></p>`+(list.map(e=>{const c=S.copies.find(c=>c.ex===e.id&&c.el===me),done=c&&(c.note!==''||c.rem||c.corr);
return `<div class="card"><div class="row"><span><b>${esc(e.titre)}</b><br><span class="muted">${e.unite}${e.lim?', avant le '+e.lim:''}</span></span>${see('ex',e.id,'file','Ouvrir l’exercice')}</div>${done?`<p><span class="tag">Corrigé${c.note!==''?' : '+c.note+'/20':''}</span></p><p style="white-space:pre-wrap">${esc(c.rem)}</p>${c.corr?see('copies',c.id,'corr','Voir la correction'):''}`:`<p class="muted">${c?'Copie envoyée, en attente de correction.':'Pas encore rendu. Choisissez une ou plusieurs photos (ou un PDF).'}</p><div class="row" style="justify-content:start"><input type="file" id="u${e.id}" accept="image/*,application/pdf" multiple aria-label="Photos de ma copie"><button class="o" data-a="send" data-i="${e.id}">${c?'Remplacer ma copie':'Envoyer ma copie'}</button></div>`}</div>`}).join('')||'<p class="muted">Aucun exercice pour le moment.</p>')}

let who='';
const SP=[['prof','Professeur','Élèves, présence, exercices et corrections.'],['P','Élève en présentiel','Exercices des séances, copies et corrections.'],['M','Parent','Notes, absences et remarques de votre enfant.']];
const spaces=()=>`<div class="cols">${SP.map(([k,t,d])=>`<div class="card space ${k==='prof'?'':'alt'}"><h3>${t}</h3><p>${d}</p><button class="${k==='prof'?'':'o'}" data-a="who" data-i="${k}">Se connecter</button></div>`).join('')}</div>`;
const POSTER='assets/photo.jpg';
const home=()=>`<section class="hx"><div><div class="ey">Physique-Chimie · 2ème Bac</div><h1>Mieux comprendre.<br>Mieux <em>réussir.</em></h1><p>Le Prof Abdellah Rekoua accompagne les élèves avec des cours, des devoirs corrigés et un suivi régulier.</p><p><b>Filières (PC, SVT, Sciences Maths, STE, STM)</b></p><div class="row"><button data-a="v" data-i="login">Accéder à mon espace →</button><button class="g" data-a="sc" data-i="services">Voir les services</button></div></div><div class="ph"><img src="${POSTER}" alt="Prof Abdellah Rekoua"></div></section>
<section class="sec split" id="services"><div><div class="ey">Nos services</div><h2>Un accompagnement pour chaque étape</h2><p>Du cours au rapport mensuel, tout le travail de l’année est réuni au même endroit.</p><button data-a="v" data-i="login">Choisir mon espace →</button></div><div class="grid"><div class="sv"><i style="background:#e6e9fb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg></i><h3>Cours en PDF</h3><p>Les leçons classées par chapitre et par titre.</p></div><div class="sv"><i style="background:#fdf0df"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg></i><h3>Devoirs et corrections</h3><p>Envoyez votre copie et lisez les remarques.</p></div><div class="sv"><i style="background:#e2f4e8"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 12l3 3 5-6"/></svg></i><h3>Tests QCM</h3><p>Une note sur 20 calculée dès la validation.</p></div><div class="sv"><i style="background:#e0f1fa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/></svg></i><h3>Suivi des séances</h3><p>Présences et absences à chaque séance.</p></div><div class="sv"><i style="background:#fbe6e6"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M7 20v-6M12 20V5M17 20v-10"/></svg></i><h3>Rapports mensuels</h3><p>Un PDF clair sur les progrès de l’élève.</p></div><div class="sv"><i style="background:#efe7fa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg></i><h3>Lien avec les parents</h3><p>Messages et documents dans un seul espace.</p></div></div></section>
<section class="about" id="apropos"><img src="${POSTER}" alt="Prof Abdellah Rekoua"><div><div class="ey">À propos</div><h2>Plus qu’un cours, un suivi personnel.</h2><p>Chaque élève avance avec des objectifs clairs : il travaille, reçoit une correction et voit son évolution.</p><h3 style="margin:18px 0 8px;color:var(--n)">Contacter le professeur</h3><p><a class="bt" target="_blank" rel="noopener" href="https://wa.me/212694954104">WhatsApp</a><a class="bt" target="_blank" rel="noopener" href="tel:0694954104">Appeler 06 94 95 41 04</a><a class="bt" target="_blank" rel="noopener" href="https://www.instagram.com/prof.abdellah_phy_r.t.p/">Instagram</a><a class="bt" target="_blank" rel="noopener" href="https://www.facebook.com/share/1AHYBzvqTY/?mibextid=wwXIfr">Facebook</a><a class="bt" target="_blank" rel="noopener" href="https://www.tiktok.com/@abdellahphyr.t.p?_r=1">TikTok</a></p><div class="pts"><div><b>En présentiel</b><span>Séances suivies une par une</span></div><div><b>Par groupe</b><span>Groupes 1 à 4 suivis séparément</span></div><div><b>Avec les parents</b><span>Résultats et rapports partagés</span></div></div></div></section>
<section class="cta"><div><div class="ey">Bac 2027</div><h2>Prêt à préparer votre Bac ?</h2><p>Connectez-vous pour retrouver vos cours et vos devoirs.</p></div><button class="o" data-a="v" data-i="login">Commencer →</button></section>`;
const suivi=i=>{const a=att(i).filter(x=>x.p[i]==='Absent').length,n=S.copies.filter(c=>c.el===i).length;return `Moyenne : ${avg(i)}. Copies rendues : ${n}/${S.ex.filter(e=>e.fil==='Toutes'||e.fil===st(i).fil).length}. Absences : ${a}.`};
function parent(){const s=st(me),days=Object.entries(S.abs).filter(([,d])=>d[me]&&d[me]!=='Présent'),cs=S.copies.filter(c=>c.el===me&&(c.note!==''||c.rem));
return `<h2>Suivi de<b>${esc(s.nom)}</b></h2><p>${suivi(me)}</p><h2>Absences et<b>retards</b></h2>${days.map(([j,d])=>`<div class="card">${j} : ${d[me]}</div>`).join('')||'<p class="muted">Rien à signaler.</p>'}<h2>Remarques du<b>professeur</b></h2>${cs.map(c=>`<div class="card"><b>${esc((S.ex.find(e=>e.id===c.ex)||{}).titre)}</b>${c.note!==''?' : '+c.note+'/20':''}<p style="white-space:pre-wrap">${esc(c.rem)}</p></div>`).join('')||'<p class="muted">Aucune correction pour le moment.</p>'}`}
const lg=s=>s.nom.replace('(exemple)','').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,'.');
function login(){if(!who)return `<h2>Choisissez<b>votre espace</b></h2>${spaces()}`;
const t=SP.find(x=>x[0]===who)[1];
return `<div class="lg"><h2>Connexion<b>${t}</b></h2><div class="card form"><label>${who==='M'?'Identifiant de votre enfant':'Identifiant'}<input id="ident" autocapitalize="none" autocomplete="off"></label><label>Mot de passe<input type="password" id="mdp" autocomplete="off"></label><button data-a="in" data-i="${who}">Se connecter</button><button class="g" data-a="who" data-i="">Changer d’espace</button></div></div>`}
function render(){if(!S.students.some(s=>s.id===me)&&remoteStudent?.id!==me){me=S.students[0]?.id;if(role!=='p'&&vue==='app')vue='login'}
$('nav').innerHTML=vue==='app'&&role==='p'?Object.keys(P).map(k=>`<button class="${k===page?'on':'g'}" data-a="go" data-i="${k}">${k}</button>`).join(''):'';
$('cx').textContent=vue==='app'?'Se déconnecter':'Se connecter';
$('app').innerHTML=vue==='home'?home():vue==='login'?login():role==='p'?P[page]():role==='m'?parent():eleve()}

async function show(file){pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const box=$('view');box.style.display='block';box.innerHTML='<button class="o" data-a="close">Fermer</button>';
for(const f of [].concat(file)){try{if(f.type&&f.type.startsWith('image/')){const im=new Image();im.src=URL.createObjectURL(f);im.style.cssText='max-width:100%;display:block;margin:12px auto;background:#fff';box.append(im)}else{const doc=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise;for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i),vp=p.getViewport({scale:1.5}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;box.append(c);await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise}}}catch(e){box.insertAdjacentHTML('beforeend','<p style="color:#fff">Fichier illisible.</p>')}}}
document.addEventListener('click',async ev=>{const b=ev.target.closest('button');if(!b)return;say('');
if(b.id==='cx'){if(vue==='app'&&supabaseClient){try{const {error}=await supabaseClient.auth.signOut();if(error){say('Déconnexion impossible : '+error.message);return}}catch(e){say('Déconnexion impossible : '+(e instanceof Error?e.message:'erreur réseau.'));return}}profAuthenticated=false;remoteStudent=null;remotePresence=[];vue=vue==='app'?'home':'login';who='';return render()}
const {a,i,f,k}=b.dataset;
if(a==='close'){$('view').style.display='none';return}
if(a==='see'){const x=S[k].find(x=>x.id===i);return show(x[f])}
if((a==='delS'||a==='delE')&&armed!==a+i){armed=a+i;return render()}
if(!/^del/.test(a))armed='';
if(ACT[a]){const m=await ACT[a](i,f);if(m===false)return;save();render();if(m)say(m);return}
if(a==='go')page=i;
if(a==='v'){vue=i;who=''}
if(a==='who'){who=i;vue='login';scrollTo(0,0)}
if(a==='abs')(S.abs[today]??={})[i]=f;
if(a==='addS'){if(!v('nom'))return say('Écrivez le nom de l’élève.');S.students.push({id:uid(),nom:v('nom'),fil:v('fil'),mode:v('mode'),tel:v('tel'),tel2:v('tel2')})}
if(a==='addE'){const file=pdf('f');if(!v('titre')||!file)return say('Il faut un titre et un PDF (10 Mo maximum).');S.ex.unshift({id:uid(),titre:v('titre'),unite:v('unite'),fil:v('fil'),lim:v('lim'),file})}
if(a==='delS'){S.students=S.students.filter(s=>s.id!==i);S.copies=S.copies.filter(c=>c.el!==i)}
if(a==='delE'){S.ex=S.ex.filter(e=>e.id!==i);S.copies=S.copies.filter(c=>c.ex!==i)}
if(a==='send'){const file=pdf('u'+i);if(!file)return say('Choisissez votre copie en PDF (10 Mo maximum).');S.copies=S.copies.filter(c=>!(c.ex===i&&c.el===me));S.copies.unshift({id:uid(),ex:i,el:me,file,note:'',rem:'',date:today})}
let ok='';
if(a==='fix'){const c=S.copies.find(c=>c.id===i),n=v('n'+i);if(n!==''&&(n<0||n>20))return say('La note doit être entre 0 et 20.');if($('c'+i).files[0]){const file=pdf('c'+i);if(!file)return;c.corr=file}c.note=n;c.rem=v('r'+i);ok='Correction envoyée.'}
save();render();if(ok)say(ok)});
/* extensions */
let tab='',pm='Présentiel',opened='';
const ACT={},mode=s=>s.mode||s.groupe||'Groupe 1',idf=s=>s.login||lg(s),mine=(l,s)=>l.filter(x=>x.fil==='Toutes'||x.fil===s.fil);
const emptySync=()=>({students:[],seances:[],attendance:[]});
const rowSort=(a,b)=>String(a.id||a.seance_id).localeCompare(String(b.id||b.seance_id));
function localSyncSnapshot(){
 const students=(S.students||[]).filter(s=>!isExample(s)).map(s=>({id:s.id,nom:s.nom,fil:s.fil||'',groupe:s.groupe||mode(s),tel:s.tel||'',tel2:s.tel2||'',login:idf(s)})).sort(rowSort);
 const studentIds=new Set(students.map(s=>s.id));
 const seances=(S.seances||[]).map(s=>({id:s.id,titre:s.titre,date:s.date,groupe:s.groupe||s.mode||'Groupe 1',validated:!!s.ok})).sort(rowSort);
 const seanceIds=new Set(seances.map(s=>s.id));
 const attendance=[];
 (S.seances||[]).forEach(s=>Object.entries(s.p||{}).forEach(([student_id,status])=>{
  if(studentIds.has(student_id)&&seanceIds.has(s.id)&&status)attendance.push({seance_id:s.id,student_id,status});
 }));
 attendance.sort((a,b)=>(a.seance_id+a.student_id).localeCompare(b.seance_id+b.student_id));
 return {students,seances,attendance};
}
const jsonEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function syncDiff(current,previous,key){
 const old=new Map((previous||[]).map(x=>[key(x),x])),now=new Map(current.map(x=>[key(x),x]));
 return {upsert:current.filter(x=>!old.has(key(x))||!jsonEqual(old.get(key(x)),x)),remove:(previous||[]).filter(x=>!now.has(key(x)))};
}
async function syncDelete(table,column,values){
 if(!values.length)return;
 const {error}=await supabaseClient.from(table).delete().in(column,values);
 if(error)throw new Error(`${table}: ${error.message}`);
}
async function syncPush(){
 if(!supabaseClient)throw new Error('Supabase ne peut pas être chargé.');
 const current=localSyncSnapshot(),previous=S.sync||emptySync();
 const sd=syncDiff(current.students,previous.students,x=>x.id);
 const cd=syncDiff(current.seances,previous.seances,x=>x.id);
 const ad=syncDiff(current.attendance,previous.attendance,x=>x.seance_id+'|'+x.student_id);
 for(const a of ad.remove){
  const {error}=await supabaseClient.from('attendance').delete().eq('seance_id',a.seance_id).eq('student_id',a.student_id);
  if(error)throw new Error(`attendance: ${error.message}`);
 }
 for(const id of cd.remove.map(x=>x.id)){
  const {error}=await supabaseClient.from('attendance').delete().eq('seance_id',id);
  if(error)throw new Error(`attendance: ${error.message}`);
 }
 for(const id of sd.remove.map(x=>x.id)){
  const {error}=await supabaseClient.from('attendance').delete().eq('student_id',id);
  if(error)throw new Error(`attendance: ${error.message}`);
 }
 await syncDelete('seances','id',cd.remove.map(x=>x.id));
 await syncDelete('students','id',sd.remove.map(x=>x.id));
 if(sd.upsert.length){const {error}=await supabaseClient.from('students').upsert(sd.upsert,{onConflict:'id'});if(error)throw new Error(`students: ${error.message}`)}
 if(cd.upsert.length){const {error}=await supabaseClient.from('seances').upsert(cd.upsert,{onConflict:'id'});if(error)throw new Error(`seances: ${error.message}`)}
 if(ad.upsert.length){const {error}=await supabaseClient.from('attendance').upsert(ad.upsert,{onConflict:'seance_id,student_id'});if(error)throw new Error(`attendance: ${error.message}`)}
 S.sync=current;persistLocal();
}
function queueSync(){
 syncTail=syncTail.then(()=>syncPush()).catch(e=>say('Synchronisation Supabase impossible : '+(e instanceof Error?e.message:'erreur inconnue. Les données restent enregistrées localement.')));
}
async function syncProfessor(){
 await syncPush();
 const queries=[
  supabaseClient.from('students').select('id,nom,fil,groupe,tel,tel2,login'),
  supabaseClient.from('seances').select('id,titre,date,groupe,validated'),
  supabaseClient.from('attendance').select('seance_id,student_id,status')
 ];
 const [studentsResult,seancesResult,attendanceResult]=await Promise.all(queries);
 for(const [table,result] of [['students',studentsResult],['seances',seancesResult],['attendance',attendanceResult]])if(result.error)throw new Error(`${table}: ${result.error.message}`);
 const studentById=new Map((S.students||[]).map(s=>[s.id,s])),seanceById=new Map((S.seances||[]).map(s=>[s.id,s]));
 for(const row of studentsResult.data||[]){
  const old=studentById.get(row.id)||{};
  Object.assign(old,{id:row.id,nom:row.nom,fil:row.fil,groupe:row.groupe,mode:row.groupe,tel:row.tel||'',tel2:row.tel2||'',login:row.login});
  studentById.set(row.id,old);
 }
 const remoteP={};
 (attendanceResult.data||[]).forEach(a=>{(remoteP[a.seance_id]??={})[a.student_id]=a.status});
 for(const row of seancesResult.data||[]){
  const old=seanceById.get(row.id)||{};
  Object.assign(old,{id:row.id,titre:row.titre,date:row.date,groupe:row.groupe,mode:row.groupe,validated:row.validated,ok:row.validated,p:remoteP[row.id]||{}});
  seanceById.set(row.id,old);
 }
 S.students=(studentsResult.data||[]).map(r=>studentById.get(r.id));S.seances=(seancesResult.data||[]).map(r=>seanceById.get(r.id)).sort((a,b)=>b.date.localeCompare(a.date));
 S.sync={
  students:(studentsResult.data||[]).map(s=>({id:s.id,nom:s.nom,fil:s.fil||'',groupe:s.groupe||'',tel:s.tel||'',tel2:s.tel2||'',login:s.login||''})).sort(rowSort),
  seances:(seancesResult.data||[]).map(s=>({id:s.id,titre:s.titre,date:s.date,groupe:s.groupe||'',validated:!!s.validated})).sort(rowSort),
  attendance:(attendanceResult.data||[]).map(a=>({seance_id:a.seance_id,student_id:a.student_id,status:a.status})).sort((a,b)=>(a.seance_id+a.student_id).localeCompare(b.seance_id+b.student_id))
 };
 persistLocal();
}
const CH=['Ondes mécaniques','Ondes lumineuses','Nucléaire','Électricité (RC, RL, RLC)','Mécanique','Acido-basique','Cinétique chimique'];
const EX=['S1 contrôle 1','S1 contrôle 2','S1 contrôle 3','S2 contrôle 1','S2 contrôle 2','S2 contrôle 3'];
const chSel=`<label>Chapitre<select id="chap">${CH.map(c=>`<option>${c}</option>`).join('')}</select></label>`;
const none=t=>`<p class="muted">${t}</p>`;
const bar=(t,n)=>`<div class="card">${esc(t)} : <b>${n}/20</b><div style="height:8px;width:${n*5}%;background:var(--o);border-radius:9px"></div></div>`;
const scores=i=>[...S.copies.filter(c=>c.el===i&&c.note!=='').map(c=>({t:(S.ex.find(e=>e.id===c.ex)||{}).titre,n:+c.note,d:c.date})),...S.res.filter(r=>r.el===i).map(r=>({t:r.titre,n:r.note,d:r.date}))].sort((a,b)=>a.d.localeCompare(b.d));
const moy=l=>l.length?(l.reduce((a,x)=>a+x.n,0)/l.length).toFixed(1):'';
const exams=s=>EX.filter(k=>s.n?.[k]).map(k=>bar(k,s.n[k])).join('')||none('Pas encore de notes d’examen.');
const pres=i=>[...(remoteStudent?.id===i?remotePresence.map(x=>`<div class="card">${x.date}, ${esc(x.titre)} : ${esc(x.status)}</div>`):[]),...att(i).map(x=>`<div class="card">${x.date}, ${esc(x.titre)} : ${x.p[i]}</div>`)].join('')||none('Aucune présence validée.');
const reports=i=>S.rep.filter(r=>r.el===i).map(r=>`<div class="card row"><span>Rapport ${r.mois}</span>${see('rep',r.id,'file','Ouvrir le PDF')}</div>`).join('')||none('Aucun rapport envoyé.');
const thread=(i,from)=>S.msg.filter(m=>m.el===i).map(m=>`<div class="card"><b>${m.from==='prof'?'Professeur':'Parent'}</b> <span class="muted">${m.date}</span><p>${esc(m.txt)}</p>${m.file?see('msg',m.id,'file','PDF joint'):''}</div>`).join('')+`<textarea id="m${i}" rows="2" placeholder="Votre message" aria-label="Message"></textarea><div class="row"><input type="file" id="p${i}" accept="application/pdf" aria-label="PDF joint"><button class="o" data-a="msg" data-i="${i}" data-f="${from}">Envoyer</button></div>`;
const cours=s=>CH.map(c=>{const l=mine(S.cours,s).filter(x=>x.chap===c);return `<details class="card"><summary>${c} (${l.length})</summary>${l.map(x=>`<p class="row">${esc(x.titre)} ${see('cours',x.id,'file','Cours PDF')}</p>`).join('')||none('Pas encore de cours.')}</details>`}).join('');

P['Présence']=()=>{const d=S.abs[today]||{};return `<h2>Présence du<b>${today}</b></h2><p class="row">${[['Présentiel','Présentiel'],['En ligne','À distance']].map(([k,t])=>`<button class="${pm===k?'on':'g'}" data-a="pm" data-i="${k}">${t}</button>`).join('')}</p>`+(S.students.filter(s=>mode(s)===pm).map(s=>`<div class="card row"><b>${esc(s.nom)}</b><span class="row">${['Présent','Absent','Retard','Justifié'].map(x=>`<button class="${d[s.id]===x?'on':'g'}" data-a="abs" data-i="${s.id}" data-f="${x}">${x}</button>`).join('')}</span></div>`).join('')||none('Aucun élève dans ce groupe.'))};
P.Cours=()=>`<h2>Ajouter un<b>cours</b></h2><div class="card row">${chSel}<label>Titre du cours<input id="titre"></label><label>Filière<select id="fil">${filOpt(1)}</select></label><input type="file" id="f" accept="application/pdf" aria-label="PDF du cours"><button class="o" data-a="addC">Publier</button></div>`+S.cours.map(c=>`<div class="card row"><span><b>${esc(c.titre)}</b> ${c.chap}</span><span class="row">${see('cours',c.id,'file','Voir')}${del('delC',c.id)}</span></div>`).join('');
P.Tests=()=>`<h2>Créer un<b>test</b></h2><div class="card">${chSel}<label>Titre<input id="titre"></label><label>Une question par ligne : question | bonne réponse | fausse | fausse<textarea id="qs" rows="4"></textarea></label><button class="o" data-a="addT">Publier le test</button></div>`+S.tests.map(t=>`<div class="card"><b>${esc(t.titre)}</b> ${t.chap}, ${t.q.length} question(s), ${S.res.filter(r=>r.t===t.id).length} passage(s)</div>`).join('');
P.Notes=()=>`<h2>Notes des<b>examens</b></h2>`+S.students.map(s=>`<div class="card"><b>${esc(s.nom)}</b><div class="row">${EX.map((k,j)=>`<label>${k}<input type="number" min="0" max="20" step="0.25" id="x${j}_${s.id}" value="${s.n?.[k]??''}" style="width:110px"></label>`).join('')}<button data-a="notes" data-i="${s.id}">Enregistrer</button></div></div>`).join('');
P.Comptes=()=>`<h2>Comptes élèves<b>et parents</b></h2><button class="o" data-a="syncAccounts">Créer les comptes Supabase</button>`+S.students.map(s=>`<div class="card"><b>${esc(s.nom)}</b><div class="row">${[['l','Identifiant',idf(s)],['e','Mot de passe élève',s.pw],['r','Mot de passe parent',s.ppw],['u','Téléphone élève',s.tel2||''],['t','Téléphone parent',s.tel]].map(([k,t,val])=>`<label>${t}<input id="${k}_${s.id}" type="${k==='e'||k==='r'?'password':'text'}" value="${esc(val)}"></label>`).join('')}<button data-a="acc" data-i="${s.id}">Enregistrer</button><button class="g" data-a="regen" data-i="${s.id}">Nouveaux mots de passe</button>${s.tel?`<a class="bt" target="_blank" rel="noopener" href="${wa(s.tel,`Bonjour, accès à la plateforme du Prof Abdellah Rekoua pour ${s.nom}. Identifiant de l’enfant : ${idf(s)}. Mot de passe parent : ${s.ppw}`)}">Envoyer l’accès au parent</a>`:''}</div></div>`).join('');
P.Rapports=()=>`<h2>Rapports du<b>mois</b></h2><button class="o" data-a="allR">Créer et envoyer tous les rapports</button>`+S.students.map(s=>{const r=S.rep.find(r=>r.el===s.id&&r.mois===today.slice(0,7));let t=(s.tel||'').replace(/\D/g,'');if(t[0]==='0')t='212'+t.slice(1);
return `<div class="card row"><b>${esc(s.nom)}</b><span class="row"><button data-a="rep" data-i="${s.id}">${r?'Actualiser':'Envoyer au parent'}</button>${r?see('rep',r.id,'file','Voir le PDF')+(t?`<a href="https://wa.me/${t}?text=${encodeURIComponent(r.txt)}" target="_blank" rel="noopener">Envoyer par WhatsApp</a>`:'<span class="muted">Ajoutez son téléphone dans Comptes</span>'):''}</span></div>`}).join('');
P.Messages=()=>`<h2>Messages aux<b>parents</b></h2>`+S.students.map(s=>`<details class="card" ${opened===s.id?'open':''}><summary>Parent de ${esc(s.nom)}</summary>${thread(s.id,'prof')}</details>`).join('');

const devoirs=eleve;
eleve=()=>{const s=st(me);
if(tab==='Cours')return `<h2>Mes<b>cours</b></h2>${cours(s)}`;
if(tab==='Tests')return `<h2>Mes<b>tests</b></h2>`+CH.map(c=>S.tests.filter(t=>t.chap===c&&t.q.length).map(t=>{const r=S.res.find(r=>r.t===t.id&&r.el===me);return `<details class="card"><summary>${c} : ${esc(t.titre)} ${r?'('+r.note+'/20)':''}</summary>${r?'':t.q.map((q,j)=>`<p><b>${esc(q[0])}</b><br>${q.slice(1).sort().map(o=>`<label style="display:block"><span><input type="radio" name="${t.id}_${j}" value="${esc(o)}"> ${esc(o)}</span></label>`).join('')}</p>`).join('')+`<button class="o" data-a="pass" data-i="${t.id}">Valider mes réponses</button>`}</details>`}).join('')).join('')||none('Aucun test.');
if(tab==='Évolution')return `<h2>Mon<b>évolution</b></h2>${scores(me).map(x=>bar(x.d+' '+x.t,x.n)).join('')||none('Pas encore de notes.')}<h2>Mes<b>examens</b></h2>${exams(s)}<h2>Ma<b>présence</b></h2>${pres(me)}`;
return devoirs()};
parent=()=>{const s=st(me);
if(tab==='Rapports')return `<h2>Rapports du<b>professeur</b></h2>${reports(me)}`;
if(tab==='Messages')return `<h2>Messages<b>avec le professeur</b></h2>${thread(me,'parent')}`;
return `<h2>Suivi de<b>${esc(s.nom)}</b></h2><p>${suivi(me)}</p><h2>Ses<b>résultats</b></h2>${scores(me).map(x=>bar(x.d+' '+x.t,x.n)).join('')}${exams(s)}<h2>Sa<b>présence</b></h2>${pres(me)}`};

function report(i){const s=st(i),m=today.slice(0,7),all=scores(i),now=all.filter(x=>x.d.startsWith(m)),a=moy(now),b=moy(all.filter(x=>x.d<m)),days=Object.entries(S.abs).filter(([j])=>j.startsWith(m)).map(([,d])=>d[i]);
const ev=!a?"Pas assez de notes ce mois.":!b?"Premier mois de suivi.":+a>+b+.5?"En progression.":+a<+b-.5?"En baisse, à accompagner.":"Niveau stable.";
const lines=["Prof Abdellah Rekoua, Physique-Chimie","Rapport "+m+" : "+s.nom,"Absences : "+days.filter(x=>x==='Absent').length+", retards : "+days.filter(x=>x==='Retard').length,"Devoirs et tests notés ce mois : "+now.length,"Moyenne du mois : "+(a?a+"/20":"-"),"Évolution : "+ev,...EX.filter(k=>s.n?.[k]).map(k=>k+" : "+s.n[k]+"/20")];
const doc=new jspdf.jsPDF();lines.forEach((l,j)=>doc.text(l,20,25+j*11));
S.rep=S.rep.filter(r=>!(r.el===i&&r.mois===m));S.rep.push({id:uid(),el:i,mois:m,file:doc.output('blob'),txt:lines.join('\n')})}

async function rejectSupabaseLogin(message){
 try{const {error}=await supabaseClient.auth.signOut();if(error)message+=' Déconnexion impossible : '+error.message}
 catch(e){message+=' Déconnexion impossible : '+(e instanceof Error?e.message:'erreur réseau.')}
 say(message);return false;
}
ACT.in=async i=>{
 const n=$('ident').value.trim().toLowerCase(),p=$('mdp').value;
 if(!n||!p){say('Saisissez votre identifiant et votre mot de passe.');return false}
 if(!supabaseClient){say('Connexion impossible : le service d’authentification n’a pas pu être chargé. Rechargez la page.');return false}
 const email=i==='M'?n+'.parent@rekoua.app':n+'@rekoua.app';
 try{
  const {data,error}=await supabaseClient.auth.signInWithPassword({email,password:p});
  if(error){say(error.code==='invalid_credentials'?'Identifiant ou mot de passe incorrect.':'Connexion impossible : '+error.message);return false}
  if(!data.user)return await rejectSupabaseLogin('Connexion impossible : utilisateur authentifié introuvable.');
  const {data:profile,error:profileError}=await supabaseClient.from('profiles').select('role').eq('id',data.user.id).maybeSingle();
  if(profileError)return await rejectSupabaseLogin('Impossible de vérifier le rôle du compte : '+profileError.message);
  const expectedRole=i==='prof'?'prof':i==='M'?'parent':'eleve';
  if(profile?.role!==expectedRole)return await rejectSupabaseLogin('Accès refusé : le rôle du compte ne correspond pas à cet espace.');
  if(i==='prof'){
   role='p';page='Accueil';profAuthenticated=true;
   try{await syncProfessor()}catch(e){profAuthenticated=false;return await rejectSupabaseLogin('Connexion interrompue : synchronisation Supabase impossible. Les données restent locales. '+(e instanceof Error?e.message:''))}
  }else{
   const {data:student,error:studentError}=await supabaseClient.from('students').select('id,nom,fil,groupe,tel,tel2,login').eq('login',n).maybeSingle();
   if(studentError)return await rejectSupabaseLogin('Impossible de charger le compte élève lié : '+studentError.message);
   if(!student)return await rejectSupabaseLogin('Aucun élève correspondant à cet identifiant dans Supabase.');
   const {data:attendance,error:attendanceError}=await supabaseClient.from('attendance').select('seance_id,student_id,status').eq('student_id',student.id);
   if(attendanceError)return await rejectSupabaseLogin('Impossible de charger les présences : '+attendanceError.message);
   let seances=[];
   if(attendance?.length){
    const {data:rows,error:seanceError}=await supabaseClient.from('seances').select('id,titre,date,groupe,validated').in('id',[...new Set(attendance.map(a=>a.seance_id))]);
    if(seanceError)return await rejectSupabaseLogin('Impossible de charger les séances : '+seanceError.message);
    seances=rows||[];
   }
   const byId=new Map(seances.map(s=>[s.id,s]));
   remoteStudent={...student,mode:student.groupe||'Groupe 1'};
   remotePresence=attendance.map(a=>{const s=byId.get(a.seance_id);return s?{titre:s.titre,date:s.date,status:a.status}:null}).filter(Boolean);
   role=i==='M'?'m':'e';me=student.id;
  }
 }catch(e){profAuthenticated=false;return await rejectSupabaseLogin('Connexion impossible : '+(e instanceof Error?e.message:'erreur réseau.'))}
 vue='app';tab='';
};
ACT.tab=i=>{tab=i};ACT.pm=i=>{pm=i};
ACT.addC=()=>{const file=pdf('f');if(!v('titre')||!file){say('Il faut un titre et un PDF.');return false}S.cours.push({id:uid(),chap:v('chap'),titre:v('titre'),fil:v('fil'),file})};
ACT.addT=()=>{const q=v('qs').split('\n').map(l=>l.split('|').map(x=>x.trim()).filter(Boolean)).filter(q=>q.length);if(!v('titre')||!q.length||q.some(x=>x.length<3)){say('Titre, puis au moins une question avec deux réponses.');return false}S.tests.push({id:uid(),chap:v('chap'),titre:v('titre'),q})};
ACT.pass=i=>{const t=S.tests.find(t=>t.id===i),r=t.q.map((q,j)=>({q,a:document.querySelector(`input[name="${i}_${j}"]:checked`)}));if(r.some(x=>!x.a)){say('Répondez à toutes les questions.');return false}
S.res.push({t:i,titre:t.titre,el:me,date:today,note:Math.round(r.filter(x=>x.a.value===x.q[1]).length/r.length*200)/10});return 'Test enregistré.'};
ACT.notes=i=>{const n={};for(let j=0;j<EX.length;j++){const x=v(`x${j}_${i}`);if(x!==''&&(x<0||x>20)){say('Les notes vont de 0 à 20.');return false}n[EX[j]]=x}st(i).n=n;return 'Notes enregistrées.'};
ACT.acc=i=>{const s=st(i),l=v('l_'+i).toLowerCase();if(!l||!v('e_'+i)||!v('r_'+i)||S.students.some(x=>x!==s&&idf(x).toLowerCase()===l)){say('Champs vides ou identifiant déjà utilisé.');return false}Object.assign(s,{login:l,pw:v('e_'+i),ppw:v('r_'+i),tel:v('t_'+i),tel2:v('u_'+i)});return 'Compte enregistré.'};
ACT.syncAccounts=async()=>{if(!supabaseClient){say('Supabase ne peut pas être chargé.');return false}try{const {data,error}=await supabaseClient.functions.invoke('comptes',{body:{comptes:S.students.filter(s=>!isExample(s)).map(s=>({id:s.id,pw:s.pw,ppw:s.ppw}))}});if(error){say('Création des comptes impossible : '+error.message);return false}if(!data||!Array.isArray(data.errors)){say('Réponse invalide de la fonction comptes.');return false}return `${data.done||0} compte(s) créé(s).${data.errors.length?' Erreurs : '+JSON.stringify(data.errors):''}`}catch(e){say('Création des comptes impossible : '+(e instanceof Error?e.message:'erreur réseau.'));return false}};
ACT.rep=i=>{report(i);return 'Rapport envoyé dans l’espace parent.'};
ACT.allR=()=>{S.students.forEach(s=>report(s.id));return 'Tous les rapports sont dans les espaces parents.'};
ACT.msg=(i,from)=>{let file=null;if($('p'+i).files[0]){file=pdf('p'+i);if(!file)return false}if(!v('m'+i)&&!file){say('Écrivez un message ou joignez un PDF.');return false}opened=i;S.msg.push({id:uid(),el:i,from,txt:v('m'+i),file,date:today})};
const base=render;
render=()=>{for(const k of ['cours','tests','res','rep','msg'])S[k]??=[];base();
if(vue==='app'&&role!=='p')$('nav').innerHTML=(role==='e'?['Devoirs','Cours','Tests','Notes','Évolution']:['Suivi','Rapports','Messages']).map((k,j)=>`<button class="${(tab?tab===k:!j)?'on':'g'}" data-a="tab" data-i="${k}">${k}</button>`).join('')};
/* séances, QCM, notes élèves, rapport */
const att=i=>(S.seances||[]).filter(x=>x.ok&&x.p[i]).sort((a,b)=>b.date.localeCompare(a.date));
delete P['Présence'];
P['Séances']=()=>`<h2>Lancer une<b>séance</b></h2><div class="card row"><label>Titre de la séance<input id="titre"></label><label>Date<input type="date" id="dat" value="${today}"></label><label>Groupe<select id="grp"><option>Groupe 1</option><option>Groupe 2</option><option>Groupe 3</option><option>Groupe 4</option></select></label><button class="o" data-a="addSe">Lancer la séance</button></div>`+(S.seances.map(x=>{const l=S.students.filter(s=>mode(s)===x.mode),who=k=>l.filter(s=>x.p[s.id]===k).map(s=>esc(s.nom)).join(', ')||'personne';
return `<details class="card" ${opened===x.id?'open':''}><summary>${esc(x.titre)}, ${x.date} (${x.mode}) ${x.ok?'✓ validée':'à valider'}</summary><button class="g" data-a="delSe" data-i="${x.id}" aria-label="Supprimer la séance" title="Supprimer la séance">${armed==='delSe'+x.id?'Confirmer la suppression ?':'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>'}</button>`+(x.ok?`<p><b>Présents :</b> ${who('Présent')}<br><b>Absents :</b> ${who('Absent')}<br><b>Retards :</b> ${who('Retard')}<br><b>Justifiés :</b> ${who('Justifié')}</p><button class="g" data-a="unlock" data-i="${x.id}">Modifier</button>${pdfTools(x)}`:l.map(s=>`<div class="row card"><b>${esc(s.nom)}</b><span class="row">${['Présent','Absent','Retard','Justifié'].map(k=>`<button class="${x.p[s.id]===k?'on':'g'}" data-a="mark" data-i="${x.id}" data-f="${s.id}|${k}">${k}</button>`).join('')}</span></div>`).join('')+`<button class="o" data-a="valid" data-i="${x.id}">Valider la présence</button>`)+'</details>'}).join('')||none('Aucune séance.'));
const se=i=>S.seances.find(x=>x.id===i);
ACT.addSe=()=>{if(!v('titre')||!v('dat')){say('Écrivez le titre et la date.');return false}opened=crypto.randomUUID();S.seances.unshift({id:opened,titre:v('titre'),date:v('dat'),mode:v('grp'),p:{},ok:false})};
ACT.mark=(i,f)=>{const[s,k]=f.split('|');se(i).p[s]=k;opened=i};
ACT.valid=i=>{const x=se(i);opened=i;if(S.students.some(s=>mode(s)===x.mode&&!x.p[s.id])){say('Marquez tous les élèves avant de valider.');return false}x.ok=true;return 'Présence validée.'};
ACT.unlock=i=>{se(i).ok=false;opened=i};

P.Tests=()=>`<h2>Créer un<b>test QCM</b></h2><div class="card row">${chSel}<label>Titre du test<input id="titre"></label><button class="o" data-a="addT">Créer le test</button></div>`+S.tests.map(t=>`<details class="card" ${opened===t.id?'open':''}><summary>${t.chap} : ${esc(t.titre)} (${t.q.length} question(s))</summary><div class="card row" style="align-items:end"><label>Unité<select id="tc_${t.id}">${CH.map(c=>`<option ${c===t.chap?'selected':''}>${c}</option>`).join('')}</select></label><label>Titre du test<input id="tt_${t.id}" value="${esc(t.titre)}"></label><button data-a="upT" data-i="${t.id}">Enregistrer</button>${del('delT',t.id)}</div>${t.q.map((q,j)=>`<p><b>${j+1}. ${esc(q[0])}</b><br>✓ ${esc(q[1])}<br><span class="muted">${q.slice(2).map(esc).join(' / ')}</span><br><button class="g" data-a="delQ" data-i="${t.id}" data-f="${j}">${armed==='delQ'+t.id+j?'Confirmer ?':'Supprimer la question'}</button></p>`).join('')}<div class="form">${['Question','Bonne réponse','Fausse réponse 1','Fausse réponse 2 (facultatif)','Fausse réponse 3 (facultatif)'].map((l,j)=>`<label>${l}<input id="q${j}_${t.id}"></label>`).join('')}<button data-a="addQ" data-i="${t.id}">Ajouter la question</button></div>${S.res.filter(r=>r.t===t.id).map(r=>`<p>${esc(st(r.el).nom)} : ${r.note}/20</p>`).join('')}</details>`).join('');
const tq=i=>S.tests.find(t=>t.id===i);
ACT.addT=()=>{if(!v('titre')){say('Écrivez le titre du test.');return false}opened=uid();S.tests.push({id:opened,chap:v('chap'),titre:v('titre'),q:[]})};
ACT.addQ=i=>{const q=[0,1,2,3,4].map(j=>v(`q${j}_${i}`)).filter(Boolean);if(!v('q0_'+i)||!v('q1_'+i)||q.length<3||new Set(q.slice(1)).size<q.length-1){say('Il faut la question, la bonne réponse et au moins une fausse réponse différente.');return false}tq(i).q.push(q);opened=i};
ACT.delQ=(i,j)=>{opened=i;if(armed!=='delQ'+i+j){armed='delQ'+i+j;return}tq(i).q.splice(+j,1);armed=''};
ACT.upT=i=>{const t=tq(i);if(!v('tt_'+i)){say('Le titre ne peut pas être vide.');return false}t.titre=v('tt_'+i);t.chap=v('tc_'+i);S.res.filter(r=>r.t===i).forEach(r=>r.titre=t.titre);opened=i;return 'Test modifié.'};
ACT.delT=i=>{if(armed!=='delT'+i){armed='delT'+i;opened=i;return}S.tests=S.tests.filter(t=>t.id!==i);S.res=S.res.filter(r=>r.t!==i);armed=''};

P.Notes=()=>`<h2>Notes saisies par<b>les élèves</b></h2>`+S.students.map(s=>`<div class="card"><b>${esc(s.nom)}</b>${exams(s)}</div>`).join('');
const el2=eleve;
eleve=()=>{if(tab!=='Notes')return el2();const s=st(me);return `<h2>Mes notes<b>d’examens</b></h2><div class="card row">${EX.map((k,j)=>`<label>${k}<input type="number" min="0" max="20" step="0.25" id="x${j}_${s.id}" value="${s.n?.[k]??''}" style="width:130px"></label>`).join('')}<button class="o" data-a="notes" data-i="${s.id}">Enregistrer mes notes</button></div>`};

report=i=>{const s=st(i),m=today.slice(0,7),all=scores(i),now=all.filter(x=>x.d.startsWith(m)),a=moy(now),b=moy(all.filter(x=>x.d<m)),se=att(i).filter(x=>x.date.startsWith(m));
const ev=!a?"Pas assez de notes ce mois.":!b?"Premier mois de suivi.":+a>+b+.5?"En progression.":+a<+b-.5?"En baisse, à accompagner.":"Niveau stable.";
const c=t=>String(t).replace(/’/g,"'"),d=new jspdf.jsPDF(),sent=new Date().toLocaleDateString('fr-FR');let y=62;
d.setFillColor(28,34,96);d.rect(0,0,210,34,'F');d.setFillColor(238,154,58);d.rect(0,34,210,2,'F');
d.setTextColor(255).setFontSize(18).text("Prof Abdellah Rekoua",15,16);d.setFontSize(11).text("Physique-Chimie, 2ème Bac",15,25);d.text("Envoyé le "+sent,195,25,{align:'right'});
d.setTextColor(28,34,96).setFontSize(15).text("Rapport mensuel "+m,15,48);d.setFontSize(11).text(c("Élève : "+s.nom+"   Filière : "+s.fil),15,55);
const room=()=>{if(y>275){d.addPage();y=20}};
const part=(t,rows)=>{room();d.setFillColor(253,240,223);d.rect(15,y,180,9,'F');d.setTextColor(28,34,96).setFontSize(12).text(t,18,y+6);y+=15;d.setTextColor(40).setFontSize(10);(rows.length?rows:[["Aucune donnée",""]]).forEach(([l,r])=>{room();d.text(c(l).slice(0,75),18,y);d.text(c(r),192,y,{align:'right'});d.setDrawColor(220).line(15,y+3,195,y+3);y+=8});y+=4};
part("Assiduité",se.map(x=>[x.date+"  "+x.titre,x.p[i]]));
part("Devoirs et tests du mois",now.map(x=>[x.t||"Devoir",x.n+"/20"]));
part("Examens",EX.filter(k=>s.n?.[k]).map(k=>[k+" (saisie par l'élève)",s.n[k]+"/20"]));
const abs=se.filter(x=>x.p[i]==='Absent').length;
part("Bilan",[["Moyenne du mois",a?a+"/20":"-"],["Absences",String(abs)],["Évolution",ev]]);
S.rep=S.rep.filter(r=>!(r.el===i&&r.mois===m));S.rep.push({id:uid(),el:i,mois:m,file:d.output('blob'),txt:`Prof Abdellah Rekoua, Physique-Chimie\nRapport ${m} de ${s.nom}, envoyé le ${sent}\nMoyenne : ${a?a+'/20':'-'}\nAbsences : ${abs}\nÉvolution : ${ev}`})};
const r2=render;
render=()=>{S.seances??=[];r2()};
ACT.sc=i=>{setTimeout(()=>$(i)?.scrollIntoView({behavior:'smooth'}))};
const r3=render;
render=()=>{r3();if(vue==='home')$('nav').innerHTML='<button class="g" data-a="sc" data-i="services">Services</button><button class="g" data-a="sc" data-i="apropos">À propos</button>'};
/* pages publiques et offres */
let pub='home',edit='';
const PG=[['home','Accueil'],['services','Services'],['apropos','À propos'],['offres','Offres']];
ACT.sc=i=>{pub=i;scrollTo(0,0)};
const ou=f=>f?(f._u??=URL.createObjectURL(f)):'';
const mapUrl=l=>/^https?:\/\//i.test(l)?l:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l);
const offer=(o,btn)=>`<div class="sv">${o.photo?`<img class="ph2" src="${ou(o.photo)}" alt="${esc(o.centre)}">`:''}<h3>${esc(o.titre)}</h3><p><b>${esc(o.centre)}</b></p>${o.lieu?`<p><a href="${esc(mapUrl(o.lieu))}" target="_blank" rel="noopener" style="color:var(--b);font-weight:600">${/^https?:/i.test(o.lieu)?'Voir la localisation':esc(o.lieu)} →</a></p>`:''}<p style="white-space:pre-wrap">${esc(o.det)}</p><p class="row">${btn}</p></div>`;
P.Offres=()=>{const o=S.offres.find(x=>x.id===edit)||{};return `<h2>Gérer les<b>offres</b></h2><div class="card form"><label>Titre de l’offre<input id="ot" value="${esc(o.titre)}"></label><label>Nom du centre<input id="oc" value="${esc(o.centre)}"></label><label>Localisation (adresse ou lien Google Maps)<input id="ol" value="${esc(o.lieu)}"></label><label>Détails de l’offre, un par ligne<textarea id="od" rows="4">${esc(o.det)}</textarea></label><label>Photo du centre${o.photo?' (déjà ajoutée, laissez vide pour la garder)':''}<input type="file" id="of" accept="image/*"></label><button class="o" data-a="saveO">${o.id?'Enregistrer les changements':'Ajouter l’offre'}</button></div><div class="grid">${S.offres.map(x=>offer(x,`<button class="g" data-a="editO" data-i="${x.id}">Modifier</button>${del('delO',x.id)}`)).join('')}</div>`};
ACT.saveO=()=>{if(!v('ot')||!v('oc')){say('Écrivez le titre de l’offre et le nom du centre.');return false}const f=$('of').files[0];if(f&&(!f.type.startsWith('image/')||f.size>5e6)){say('Choisissez une image de moins de 5 Mo.');return false}const old=S.offres.find(x=>x.id===edit)||{},n={id:edit||uid(),titre:v('ot'),centre:v('oc'),lieu:v('ol'),det:v('od'),photo:f||old.photo},j=S.offres.findIndex(x=>x.id===edit);if(j<0)S.offres.push(n);else S.offres[j]=n;edit='';return 'Offre enregistrée.'};
ACT.editO=i=>{edit=i;scrollTo(0,0)};
ACT.delO=i=>{if(armed!=='delO'+i){armed='delO'+i}else{S.offres=S.offres.filter(x=>x.id!==i);armed=''}};
ACT.back=()=>{vue='home';pub='home';who='';scrollTo(0,0)};
const r4=render;
render=()=>{S.offres??=[];if(!S.seeded){if(!S.offres.length)S.offres.push({id:'o1',titre:'Offre présentiel',prix:'Prix à définir',det:'Cours en séance\nDevoirs corrigés\nSuivi de présence\nRapport mensuel'});S.seeded=true}r4();
$('cx').textContent=vue==='app'?'Se déconnecter':'Se connecter';if(vue==='login')$('app').insertAdjacentHTML('afterbegin','<button class="g" data-a="back">← Accueil</button>');if(vue!=='home')return;
$('nav').innerHTML=PG.map(([k,t])=>`<button class="${pub===k?'on':'g'}" data-a="sc" data-i="${k}">${t}</button>`).join('');
if(pub==='offres')$('app').innerHTML=`<section class="sec"><div class="ey">Abonnements</div><h2>Nos offres</h2><div class="grid">${S.offres.map(o=>offer(o,'<button data-a="v" data-i="login">Accéder à mon espace</button>')).join('')||none('Les offres seront publiées bientôt.')}</div></section>`;
else document.querySelectorAll('#app>section').forEach(x=>{const keep=pub==='home'?x.matches('.hx'):x.id===pub;if(!keep)x.remove()})};
/* groupes, PDF présence, photos, notifications */
const wn=t=>{t=(t||'').replace(/\D/g,'');return t[0]==='0'?'212'+t.slice(1):t};
const wa=(t,m)=>`https://wa.me/${wn(t)}?text=${encodeURIComponent(m)}`;
const grpOf=x=>S.students.filter(s=>mode(s)===x.mode);
const pdfTools=x=>{const l=grpOf(x),ab=l.filter(s=>x.p[s.id]==='Absent'),sum=`Prof Abdellah Rekoua, Physique-Chimie\nFeuille de présence : ${x.titre}, ${x.date}, ${x.mode}\nAbsents : ${ab.map(s=>s.nom).join(', ')||'aucun'}`;
return `<p class="row"><button class="o" data-a="pdfP" data-i="${x.id}">${x.pdf?'Régénérer le PDF':'Générer le PDF'}</button>${x.pdf?see('seances',x.id,'pdf','Voir le PDF')+`<a class="bt" target="_blank" rel="noopener" href="${wa('',sum)}">Envoyer sur WhatsApp</a>`:''}</p>`+ab.filter(s=>s.tel).map(s=>`<a class="bt" target="_blank" rel="noopener" href="${wa(s.tel,`Bonjour, ${s.nom} était absent à la séance « ${x.titre} » du ${x.date}. Prof Abdellah Rekoua`)}">Prévenir le parent de ${esc(s.nom)}</a>`).join('')};
ACT.pdfP=i=>{const x=se(i),d=new jspdf.jsPDF(),c=t=>String(t).replace(/’/g,"'");let y=62;
d.setFillColor(28,34,96);d.rect(0,0,210,34,'F');d.setFillColor(238,154,58);d.rect(0,34,210,2,'F');
d.setTextColor(255).setFontSize(18).text("Prof Abdellah Rekoua",15,16);d.setFontSize(11).text("Feuille de présence",15,25);d.text("Généré le "+new Date().toLocaleDateString('fr-FR'),195,25,{align:'right'});
d.setTextColor(28,34,96).setFontSize(15).text(c(x.titre),15,48);d.setFontSize(11).text("Date : "+x.date+"   Groupe : "+x.mode,15,55);
grpOf(x).forEach(s=>{if(y>280){d.addPage();y=20}d.setTextColor(40).setFontSize(11).text(c(s.nom)+" ("+s.fil+")",18,y);d.text(x.p[s.id]||"-",192,y,{align:'right'});d.setDrawColor(220).line(15,y+3,195,y+3);y+=9});
d.setTextColor(28,34,96).text("Présents : "+grpOf(x).filter(s=>x.p[s.id]==='Présent').length+" sur "+grpOf(x).length,15,y+6);
x.pdf=d.output('blob');opened=i;return 'PDF généré.'};
ACT.delC=i=>{if(armed!=='delC'+i){armed='delC'+i}else{S.cours=S.cours.filter(x=>x.id!==i);armed=''}};
ACT.send=i=>{const fs=[...$('u'+i).files];if(!fs.length||fs.length>12||fs.some(f=>!(f.type.startsWith('image/')||/\.pdf$/i.test(f.name))||f.size>10e6)){say('Choisissez 1 à 12 photos ou PDF (10 Mo maximum chacun).');return false}
S.copies=S.copies.filter(c=>!(c.ex===i&&c.el===me));S.copies.unshift({id:uid(),ex:i,el:me,file:fs,note:'',rem:'',date:today});return 'Copie envoyée.'};
let notif=false;ACT.bell=()=>{notif=!notif;return null};
document.addEventListener('click',e=>{if(!e.target.closest('[data-a="bell"]')){notif=false;$('np')?.remove()}},true);
const nts=()=>{if(role==='p')return[[S.copies.filter(c=>c.note===''&&!c.rem).length,'copie(s) à corriger','Copies'],[S.msg.filter(m=>m.from==='parent').length,'message(s) de parents','Messages'],[S.seances.filter(x=>!x.ok).length,'séance(s) à valider','Séances']].filter(x=>x[0]);
const s=st(me);return[[mine(S.ex,s).filter(e=>!S.copies.some(c=>c.ex===e.id&&c.el===me)).length,'devoir(s) à rendre','Devoirs'],[S.copies.filter(c=>c.el===me&&(c.note!==''||c.rem)).length,'correction(s) reçue(s)','Devoirs'],[S.tests.filter(t=>t.q.length&&!S.res.some(r=>r.t===t.id&&r.el===me)).length,'test(s) à passer','Tests']].filter(x=>x[0])};
const r5=render;
render=()=>{S.students.forEach(s=>{if(!/^Groupe/.test(s.mode||''))s.mode='Groupe 1'});(S.seances||[]).forEach(x=>{if(!/^Groupe/.test(x.mode||''))x.mode='Groupe 1'});if(S.offres)S.offres=S.offres.filter(o=>o.id!=='o2');
r5();const on=vue==='app'&&role!=='m';$('bell').hidden=!on;if(!on)return;const n=nts();$('bn').textContent=n.reduce((a,x)=>a+x[0],0)||'';
if(notif)$('app').insertAdjacentHTML('afterbegin',`<div id="np"><b>Notifications</b>${n.map(x=>`<p><button class="g" data-a="${role==='p'?'go':'tab'}" data-i="${x[2]}">${x[0]} ${x[1]}</button></p>`).join('')||'<p class="muted">Rien de nouveau.</p>'}</div>`)};
/* comptes automatiques, bilan élève */
let detail='',fresh='',shown=false;
const hide=t=>t.split('\n').map(l=>l.split(' | ').map((x,j)=>j>1?'••••••••':x).join(' | ')).join('\n');
const AL='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',gen=()=>[...crypto.getRandomValues(new Uint32Array(10))].map(x=>AL[x%AL.length]).join('');
ACT.addS=()=>{const names=v('nom').split('\n').map(x=>x.trim()).filter(Boolean);if(!names.length){say('Écrivez au moins un nom.');return false}
const out=names.map(n=>{const s={id:crypto.randomUUID(),nom:n,fil:v('fil'),mode:v('mode'),tel:names.length===1?v('tel'):'',tel2:names.length===1?v('tel2'):''};const b=lg(s);let k=b,c=2;while(S.students.some(x=>idf(x).toLowerCase()===k))k=b+(c++);Object.assign(s,{login:k,pw:gen(),ppw:gen()});S.students.push(s);return s});
shown=false;fresh=out.map(s=>`${s.nom} | ${s.login} | ${s.pw} | ${s.ppw}`).join('\n');return out.length+' compte(s) créé(s).'};
/* aucun mot de passe par défaut : un mot de passe aléatoire pour chaque compte qui n’en a pas */
const r6=render;
render=()=>{let n=0;S.students.forEach(s=>{for(const k of ['pw','ppw'])if(!s[k]){s[k]=gen();n++}});if(n)save();r6()};
ACT.regen=i=>{const s=st(i);s.pw=gen();s.ppw=gen();return 'Nouveaux mots de passe créés.'};
ACT.clr=()=>{fresh='';shown=false};ACT.voir=()=>{shown=!shown};ACT.bilan=i=>{detail=i;scrollTo(0,0)};ACT.unbilan=()=>{detail=''};
const tile=(n,t)=>`<div class="card"><b style="font-size:24px;color:var(--b)">${n}</b><br><span class="muted">${t}</span></div>`;
const bilan=()=>{const s=st(detail),ss=S.seances.filter(x=>x.ok&&x.mode===mode(s)&&x.p[s.id]),pr=k=>ss.filter(x=>x.p[s.id]===k).length,exs=mine(S.ex,s),cp=S.copies.filter(c=>c.el===s.id),tr=S.res.filter(r=>r.el===s.id),all=scores(s.id);
return `<button class="g" data-a="unbilan">← Liste des élèves</button><h2>Bilan de<b>${esc(s.nom)}</b></h2><p class="muted">${s.fil}, ${mode(s)}, identifiant ${esc(idf(s))}</p><div class="cols">${tile(pr('Présent')+pr('Retard')+'/'+ss.length,'séances suivies')}${tile(pr('Absent'),'absences')}${tile(pr('Retard'),'retards')}${tile(cp.length+'/'+exs.length,'exercices rendus')}${tile(cp.filter(c=>c.note!==''||c.rem).length,'exercices corrigés')}${tile(tr.length+'/'+S.tests.filter(t=>t.q.length).length,'tests passés')}${tile(moy(all)?moy(all)+'/20':'-','moyenne générale')}</div>
<h2>Présence<b>par séance</b></h2>${ss.map(x=>`<div class="card">${x.date}, ${esc(x.titre)} : ${x.p[s.id]}</div>`).join('')||none('Aucune séance validée.')}
<h2>Exercices et<b>tests</b></h2>${cp.map(c=>`<div class="card">${esc((S.ex.find(e=>e.id===c.ex)||{}).titre)}, rendu le ${c.date} : ${c.note!==''?c.note+'/20':'à corriger'}</div>`).join('')}${tr.map(r=>`<div class="card">Test ${esc(r.titre)} : ${r.note}/20</div>`).join('')}${cp.length||tr.length?'':none('Aucun travail rendu.')}<h2>Examens</h2>${exams(s)}`};
const pe=P['Élèves'];P['Élèves']=()=>detail?bilan():(fresh?`<div class="card"><b>Accès créés</b><p class="muted">Nom | identifiant | mot de passe élève | mot de passe parent</p><textarea rows="${fresh.split('\n').length+1}" readonly>${esc(shown?fresh:hide(fresh))}</textarea><button class="g" data-a="voir">${shown?'Masquer':'Afficher'} les mots de passe</button><button class="g" data-a="clr">Fermer</button></div>`:'')+pe();
ACT.delSe=i=>{if(armed!=='delSe'+i){armed='delSe'+i;opened=i;return}S.seances=S.seances.filter(x=>x.id!==i);armed='';opened='';return 'Séance supprimée.'};
load();
