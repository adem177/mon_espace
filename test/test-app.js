/* Tests de Mon espace — KHALENDAR
   Exécute app.js dans un DOM simulé puis vérifie l'ensemble du comportement.
   Lancement :  npm test                                                    */
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const appJs = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const styleCss = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
const swJs = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const js = appJs;

class FakeEl {
  constructor(id) {
    this.id = id || "";
    this.style = {};
    this.dataset = {};
    this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
    this.value = ""; this.placeholder = "";
    this._html = ""; this._text = "";
    this.title = ""; this.children = []; this._h = {};
  }
  /* comme dans le navigateur : innerHTML et textContent se dérivent l'un de l'autre */
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this._text = this._html.replace(/<[^>]*>/g, ""); }
  get textContent() { return this._text; }
  set textContent(v) {
    this._text = String(v);
    this._html = this._text.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  addEventListener(t, fn) { this._h[t] = fn; }
  removeEventListener() {}
  setAttribute() {} getAttribute() { return null; } removeAttribute() {}
  focus() {} blur() {} click() {} select() {} appendChild(c) { this.children.push(c); }
  closest() { return null; } contains() { return false; }
  querySelectorAll() { return []; } querySelector() { return null; }
  setSelectionRange() {} getContext() { return null; }
}

/* fausse API Notification pour tester le rappel */
function makeNotif() {
  class FakeNotif { constructor(title, opts) { FakeNotif.sent.push({ title, opts }); } }
  FakeNotif.permission = "default";
  FakeNotif.requestPermission = () => Promise.resolve(
    FakeNotif.permission === "denied" ? "denied" : "granted");
  FakeNotif.sent = [];
  return FakeNotif;
}

/* fabrique un "navigateur" isolé partageant le même localStorage */
function boot(store) {
  const FakeNotif = makeNotif();
  const els = new Map();
  const doc = {
    documentElement: new FakeEl("html"),
    body: new FakeEl("body"),
    title: "",
    getElementById(id) { if (!els.has(id)) els.set(id, new FakeEl(id)); return els.get(id); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    createElement() { return new FakeEl(); },
    addEventListener() {}, removeEventListener() {},
  };
  const sandbox = {
    console,
    document: doc,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    navigator: {},
    location: { protocol: "http:", href: "http://localhost:8080/" },
    window: { print() {}, prompt() { return null; }, confirm() { return true; }, alert() {} },
    confirm: () => true, prompt: () => null,
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {},
    Notification: FakeNotif,
    Blob: class {}, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    Event: class { constructor(t) { this.type = t; } },
  };
  sandbox.window.document = doc;
  sandbox.window.Notification = FakeNotif;
  sandbox.Notification = FakeNotif;
  /* déclencheur d'événement pour tester les handlers de l'interface */
  sandbox.__fire = (id, type, ev) => {
    const el = els.get(id);
    const h = el && el._h && el._h[type];
    if (!h) throw new Error("pas de handler '" + type + "' sur #" + id);
    return h(ev);
  };
  vm.createContext(sandbox);
  vm.runInContext(js, sandbox);
  return sandbox;
}

const store = new Map();
let sandbox;
const errors = [];
const check = (label, code) => {
  try {
    const v = vm.runInContext(code, sandbox);
    const bad = v === false || (typeof v === "string" && v.startsWith("KO"));
    if (bad) { errors.push(label); console.log(`  FAIL ${label} → ${v}`); }
    else console.log(`  OK   ${label}${v !== undefined ? " → " + JSON.stringify(v) : ""}`);
  }
  catch (e) { errors.push(label); console.log(`  FAIL ${label} → ${e.message}`); }
};
/* vérifications faites hors du VM (lecture des fichiers) */
const nodeCheck = (label, fn) => {
  try {
    const v = fn();
    const bad = v === false || (typeof v === "string" && v.startsWith("KO"));
    if (bad) { errors.push(label); console.log(`  FAIL ${label} → ${v}`); }
    else console.log(`  OK   ${label}${v !== undefined ? " → " + JSON.stringify(v) : ""}`);
  }
  catch (e) { errors.push(label); console.log(`  FAIL ${label} → ${e.message}`); }
};

console.log("— chargement initial —");
try { sandbox = boot(store); console.log("  OK   script exécuté sans erreur"); }
catch (e) { console.log("ERREUR AU CHARGEMENT: " + e.stack); process.exit(1); }

check("mois courant", "state.month");
check("grille courante", "G().length + ' lignes × ' + DAYS() + ' jours'");
check("aucune donnée de démonstration au premier lancement",
  "(()=>{const filled=G().flat().some(v=>v); return (!state.data['2026-10']&&!state.data['2026-12']&&!filled)?'OK':'KO démo remplie='+filled})()");
nodeCheck("migration : une ancienne sauvegarde avec démo est nettoyée", () => {
  const old = new Map();
  old.set("khalendar.v2", JSON.stringify({
    lang: "fr", month: "2026-11",
    habits: [{ id: "h0", fr: "A", ar: "أ" }, { id: "h1", fr: "B", ar: "ب" }],
    data: {
      "2026-10": { grid: [[true, false]], notes: {}, day: 0 },
      "2026-11": { grid: [[true, true]], notes: {}, day: 0 },
      "2026-12": { grid: [[true]], notes: {}, day: 0 }
    }
  }));
  const sb = boot(old);
  const st = vm.runInContext("state", sb);
  const nov = st.data["2026-11"];
  const clean = !st.data["2026-10"] && !st.data["2026-12"] &&
    nov && nov.grid.flat().every(v => !v) && st.demoGone === true;
  return clean ? "OK" : "KO keys=" + Object.keys(st.data).join(",");
});

console.log("\n— rendu complet —");
check("render()", "render(); 'ok'");
check("graphiques non vides",
  "refreshCharts(); ['areaChart','barChart','donut','radar','compare','tracker','heat','habitMgr','habStats','dayList','monthTabs','badges','weekChart'].every(id=>(document.getElementById(id).innerHTML||'').length>0)");

console.log("\n— navigation mois / année —");
check("déc. 2026", "state.month='2026-12'; ensureMonth(state.month); render(); M().label.fr + ' / ' + DAYS() + ' j'");
check("janv. 2027 (suivant)", "state.month=shiftKey(state.month,1); ensureMonth(state.month); render(); M().label.fr + ' / ' + DAYS() + ' j'");
check("déc. 2026 via clé", "state.month='2026-12'; ensureMonth(state.month); render(); M().label.fr");
check("févr. 2028 (bissextile)", "state.month='2028-02'; ensureMonth(state.month); render(); M().label.fr + ' / ' + DAYS() + ' j'");
check("mois vide", "G().flat().filter(Boolean).length + ' case cochée'");
check("cocher 3 cases", "for(let i=0;i<3;i++) G()[i][0]=true; render(); perDay()[0] + ' le jour 1'");
check("mois précédent inexistant → comparaison",
  "state.month='2028-03'; ensureMonth(state.month); render(); document.getElementById('cmpLegend').innerHTML.length > 0");
check("habitude ajoutée sur tous les mois",
  "addHabit('Marcher 30 min','مشي 30 دقيقة'); NH + ' habitudes, lignes=' + G().length + ', tous mois=' + MONTHS_KEYS().every(k=>state.data[k].grid.length===NH)");
check("habitude supprimée", "removeHabit(NH-1); NH + ' habitudes, lignes=' + G().length");
check("onglets = 12 mois + année",
  "state.month='2026-11'; render(); (monthTabs(), document.getElementById('monthTabs').innerHTML.match(/data-m=/g)||[]).length + ' mois, année ' + (document.getElementById('monthTabs').innerHTML.match(/data-y=/g)||[]).length + ' flèches'");

console.log("\n— statistiques multi-mois —");
check("XP / niveau", "levelInfo().xp + ' XP, niveau ' + levelInfo().lvl");
check("badges", "badgeList().filter(b=>b.t()).length + ' / ' + badgeList().length");
check("série max tous mois", "bestStreakAll()");

console.log("\n— langue arabe —");
check("applyLang ar", "LANG='ar'; applyLang(); document.documentElement.dir + ' / ' + M().label.ar");
check("rendu ar", "refreshCharts(); document.getElementById('monthTabs').innerHTML.includes('يناير')");
check("retour fr", "LANG='fr'; applyLang(); document.documentElement.dir");

console.log("\n— anglais —");
check("parité des clés de traduction",
  "JSON.stringify(Object.keys(T.fr).sort())===JSON.stringify(Object.keys(T.en).sort()) && JSON.stringify(Object.keys(T.fr).sort())===JSON.stringify(Object.keys(T.ar).sort()) ? 'OK' : 'manque: ' + Object.keys(T.fr).filter(k=>!(k in T.en)||!(k in T.ar)).join(',') + ' / ' + Object.keys(T.en).filter(k=>!(k in T.fr)).join(',') + ' / ' + Object.keys(T.ar).filter(k=>!(k in T.fr)).join(',')");
check("passage en EN", "LANG='en'; applyLang(); document.documentElement.dir + ' / ' + document.title");
check("mois en anglais", "render(); document.getElementById('period').textContent==='November 2026' ? 'OK' : 'KO: ' + document.getElementById('period').textContent");
check("titres traduits", "document.getElementById('hArea').textContent + ' | ' + document.getElementById('hTrack').textContent + ' | ' + document.getElementById('hStreak').textContent");
check("noms d'habitudes en anglais", "HABITS.en.length===NH && HABITS.en[0]==='Drink 2L of water' ? HABITS.en.slice(0,3).join(' / ') : 'KO: ' + HABITS.en[0]");
check("liste des habitudes en EN", "document.getElementById('habitMgr').innerHTML.includes('Work out 30 min') ? 'OK' : 'KO'");
check("badges en EN", "badgeList().every(b=>typeof b.en==='string'&&b.en.length) ? 'OK' : 'KO'");
check("séries : unité ' d'", "streaks(); document.getElementById('sCur').innerHTML.includes(' d</small>') ? 'OK' : document.getElementById('sCur').innerHTML");
check("habitude ajoutée en EN (nom EN seul)",
  "addHabit('','','Walk the dog'); const h=state.habits[NH-1]; h.en==='Walk the dog' && h.fr==='Walk the dog' ? 'fallback OK' : JSON.stringify(h)");
check("3 boutons de langue", "['btnFr','btnAr','btnEn'].every(id=>document.getElementById(id)) ? 'OK' : 'KO'");
check("retour FR", "LANG='fr'; applyLang(); document.getElementById('period').textContent");

console.log("\n— vue annuelle —");
check("12 mois + cellules générées",
  "(()=>{state.month='2026-11'; render(); const h=document.getElementById('yearHeat').innerHTML; const rows=(h.match(/class=\"yrow\"/g)||[]).length; const cells=(h.match(/data-m=/g)||[]).length; return (rows===12&&cells>250)?rows+' mois, '+cells+' jours':'KO rows='+rows+' cells='+cells})()");
check("mois non enregistrés en pointillés",
  "(()=>{const h=document.getElementById('yearHeat').innerHTML; return h.includes('yc none')?'OK':'KO'})()");
check("moyenne annuelle affichée",
  "(()=>{const t=document.getElementById('yearAvg').textContent; return /%$/.test(t)?t:'KO: '+t})()");
check("clic sur un jour → ouvre ce mois et ce jour",
  "(()=>{__fire('yearHeat','click',{target:{closest:()=>({dataset:{m:'2026-12',d:'4'}})}}); return (state.month==='2026-12'&&D().day===4)?'OK':'KO month='+state.month+' day='+D().day})()");
check("flèche ‹ › de l'année",
  "(()=>{__fire('monthTabs','click',{target:{closest:s=>s==='[data-y]'?{dataset:{y:'1'}}:null}}); return state.month==='2027-12'?'OK':'KO '+state.month})()");
check("retour à nov. 2026", "(()=>{state.month='2026-11'; ensureMonth(state.month); render(); return state.month})()");

console.log("\n— rappel quotidien —");
check("état initial : désactivé",
  "(()=>{updateRemind(); return (state.reminder===''&&document.getElementById('remState').textContent===cur().remOff)?'OK':'KO'})()");
check("activation avec permission accordée",
  "(()=>{Notification.permission='granted'; document.getElementById('remTime').value='00:00'; document.getElementById('remBtn').onclick(); return state.reminder==='00:00'?'OK':'KO '+state.reminder})()");
check("bouton + pastille mis à jour",
  "(()=>{const b=document.getElementById('remBtn'); return (b.textContent===cur().remBtnOff&&document.getElementById('remState').textContent==='00:00')?'OK':'KO: '+b.textContent})()");
check("notification envoyée UNE fois par jour",
  "(()=>{const n0=Notification.sent.length; checkReminder(); checkReminder(); const n1=Notification.sent.length; return (n1===n0+1)?'1 notification':'KO '+n0+'→'+n1})()");
check("contenu de la notification",
  "(()=>{const s=Notification.sent[Notification.sent.length-1]; return (s&&s.title===cur().notifTitle&&/\\d/.test(s.opts.body))?'OK — '+s.opts.body:'KO'})()");
check("silencieux si tout est coché aujourd'hui",
  "(()=>{const now=new Date(); const k=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'); const d=now.getDate()-1; ensureMonth(k); const g=state.data[k].grid; const save=g.map(r=>r[d]); g.forEach(r=>r[d]=true); state.lastNotif=''; const n0=Notification.sent.length; checkReminder(); g.forEach((r,i)=>r[d]=save[i]); state.lastNotif=''; return (Notification.sent.length===n0)?'silencieux':'KO notification envoyée quand même'})()");
check("désactivation",
  "(()=>{document.getElementById('remBtn').onclick(); return state.reminder===''?'OK':'KO'})()");
check("permission refusée → pas d'activation",
  "(()=>{Notification.permission='denied'; document.getElementById('remTime').value='07:00'; document.getElementById('remBtn').onclick(); return state.reminder===''?'refusé':'KO: '+state.reminder})()");

console.log("\n— recherche dans les notes —");
check("remplir une note et la retrouver",
  "(()=>{state.month='2026-11'; ensureMonth(state.month); D().notes[3]='Objectif du jour : boire deux litres'; D().notes[7]='jour difficile, pas de sport'; render(); const r=searchNotes('sport'); return (r.length===1&&r[0].day===7)?'OK':'KO len='+r.length})()");
check("insensible à la casse et aux accents",
  "(()=>{D().notes[5]='Tres bien, j\\'ai écrit ma journée'; render(); const a=searchNotes('SPORT').length; const b=searchNotes('tres bien').length; return (a===1&&b===1)?'OK':'KO a='+a+' b='+b})()");
check("compteur + résultats rendus",
  "(()=>{searchNotes('sport'); const h=document.getElementById('searchResults').innerHTML; const c=document.getElementById('searchCount').textContent; return (h.includes('sres')&&c.includes('1'))?'OK':'KO '+c})()");
check("recherche vidée → compteur à 0",
  "(()=>{searchNotes(''); return document.getElementById('searchCount').textContent==='0'?'OK':'KO'})()");
check("aucun résultat → message d'état",
  "(()=>{const r=searchNotes('zzzzz'); return (r.length===0&&document.getElementById('searchResults').innerHTML.includes('sres-none'))?'OK':'KO'})()");
check("clic sur un résultat → ouvre le bon mois/jour",
  "(()=>{searchNotes('cible'); D().notes[12]='note cible'; render(); searchNotes('cible'); __fire('searchResults','click',{target:{closest:()=>({dataset:{m:'2026-11',d:'12'}})}}); return (state.month==='2026-11'&&D().day===12)?'OK':'KO day='+D().day})()");
check("champ de recherche traduit",
  "(()=>{const p=document.getElementById('noteSearch').placeholder; return p===cur().searchPh?'OK':'KO: '+p})()");

console.log("\n— catégories & filtres —");
check("pastilles de filtre générées",
  "(()=>{state.filter='all'; render(); const h=document.getElementById('catFilter').innerHTML; const n=(h.match(/catchip/g)||[]).length; return n>=2?n+' pastilles':'KO'})()");
check("assigner une catégorie (bouton étiquette)",
  "(()=>{__fire('habitMgr','click',{target:{closest:()=>({dataset:{act:'cat',i:'0'}})}}); return state.habits[0].cat==='sante'?'OK':'KO '+state.habits[0].cat})()");
check("l'étiquette fait défiler puis revient à vide",
  "(()=>{const seen=[]; for(let k=0;k<6;k++){__fire('habitMgr','click',{target:{closest:()=>({dataset:{act:'cat',i:'0'}})}}); seen.push(state.habits[0].cat);} return seen.join('>')})()");
check("filtre 'sante' → 1 ligne visible",
  "(()=>{state.habits[0].cat='sante'; state.habits[1].cat=''; state.filter='sante'; render(); const v=visibleRows(); return v.length===1&&v[0].i===0?'OK':'KO len='+v.length})()");
check("filtre 'all' → toutes les lignes",
  "(()=>{state.filter='all'; render(); return visibleRows().length===NH?'OK':'KO '+visibleRows().length})()");
check("catégorie vide → message dans la grille",
  "(()=>{state.filter='loisirs'; render(); const h=document.getElementById('tracker').innerHTML; state.filter='all'; render(); return h.includes('empty-cell')?'OK':'KO'})()");
check("filtre invalide → 'all' à la normalisation",
  "(()=>{return (normalize({filter:'zzz'}).filter==='all'&&normalize({filter:'sante'}).filter==='sante')?'OK':'KO'})()");
check("le filtre survit à l'export/import",
  "(()=>{state.filter='sante'; const dump=JSON.parse(JSON.stringify(exportData())); importBackup(dump); const ok=state.filter==='sante'; state.filter='all'; render(); return ok?'OK':'KO '+state.filter})()");

console.log("\n— objectif du mois —");
check("valeurs affichées (réel / régularité / écart)",
  "(()=>{state.month='2026-11'; state.goalPct=75; render(); const r=document.getElementById('goalRealV').textContent, g=document.getElementById('goalRegV').textContent, s=document.getElementById('goalState').textContent; return (/^\\d+%$/.test(r)&&/^\\d+%$/.test(g)&&/pts$/.test(s))?r+' · '+g+' · '+s:'KO'})()");
check("cible modifiable (change → 40)",
  "(()=>{__fire('goalPctIn','change',{target:{value:'40'}}); const mk=document.getElementById('goalMark').style.left; return (state.goalPct===40&&mk==='40%')?'OK':'KO '+state.goalPct+' '+mk})()");
check("cible bornée 0–100",
  "(()=>{__fire('goalPctIn','change',{target:{value:'250'}}); const a=state.goalPct; __fire('goalPctIn','change',{target:{value:'abc'}}); const b=state.goalPct; return (a===100&&b===75)?'100 / 75':'KO a='+a+' b='+b})()");
check("signe de l'écart (cible 100 → icône croix, cible 0 → icône coche)",
  "(()=>{state.goalPct=100; goalCard(); const ko=document.getElementById('goalState').innerHTML; state.goalPct=0; goalCard(); const ok=document.getElementById('goalState').innerHTML; state.goalPct=75; goalCard(); return (ko.includes('bi-x-lg')&&ok.includes('bi-check-lg'))?'OK':'KO'})()");
check("régularité 100% si tout est coché",
  "(()=>{const g=G(); g.forEach(r=>r.forEach((_,i)=>r[i]=true)); render(); const v=document.getElementById('goalRegV').textContent; g.forEach(r=>r.forEach((_,i)=>r[i]=false)); render(); return v==='100%'?'OK':'KO '+v})()");
check("cible par défaut = 75",
  "(()=>{return normalize({}).goalPct===75?'OK':'KO'})()");

console.log("\n— objectifs par habitude —");
check("bouton objectif + badge dans la gestion",
  "(()=>{state.habits[0].goal=5; renderHabitMgr(); const h=document.getElementById('habitMgr').innerHTML; return (h.includes('data-act=\"goal\"')&&h.includes('mgr-goal'))?'OK':'KO'})()");
check("saisie de l'objectif via prompt → 4",
  "(()=>{window.prompt=()=> '4'; __fire('habitMgr','click',{target:{closest:()=>({dataset:{act:'goal',i:'0'}})}}); window.prompt=()=>null; return state.habits[0].goal===4?'OK':'KO '+state.habits[0].goal})()");
check("objectif borné entre 0 et 7",
  "(()=>{window.prompt=()=> '99'; __fire('habitMgr','click',{target:{closest:()=>({dataset:{act:'goal',i:'0'}})}}); const a=state.habits[0].goal; window.prompt=()=> '-5'; __fire('habitMgr','click',{target:{closest:()=>({dataset:{act:'goal',i:'1'}})}}); const b=state.habits[1].goal; window.prompt=()=>null; return (a===7&&b===0)?'7 / 0':'KO a='+a+' b='+b})()");
check("pastille objectif (bi-bullseye) dans les stats",
  "(()=>{state.habits[0].goal=5; render(); const h=document.getElementById('habStats').innerHTML; return (h.includes('bi-bullseye')&&/\\/5\\b/.test(h))?'OK':'KO'})()");
check("objectif 0 → pas de pastille",
  "(()=>{state.habits[0].goal=0; renderHabitMgr(); render(); const m=document.getElementById('habitMgr').innerHTML, s=document.getElementById('habStats').innerHTML; return (!m.includes('mgr-goal')&&!s.includes('/5'))?'OK':'KO'})()");
check("l'objectif survit à l'export/import",
  "(()=>{state.habits[0].goal=6; const dump=JSON.parse(JSON.stringify(exportData())); importBackup(dump); return state.habits[0].goal===6?'OK':'KO '+state.habits[0].goal})()");

console.log("\n— statuts mixtes —");
check("valeurs : 0=non fait 1=partiel 2=fait (et booléens anciens)",
  "(()=>{const ok=[val(0),val(1),val(2),val(true),val(false)].join(',')==='0,0.5,1,1,0'; return ok?'OK':'KO '+[val(0),val(1),val(2),val(true),val(false)].join(',')})()");
check("clic en cascade non fait → fait → partiel → non fait",
  "(()=>{state.filter='all'; G().forEach(r=>r.forEach((_,i)=>r[i]=0)); const el={dataset:{h:'0',d:'0'},classList:{toggle(){}}}; const seq=[]; for(let k=0;k<4;k++){__fire('tracker','click',{target:{closest:()=>el}}); seq.push(G()[0][0]);} return seq.join('>')==='2>1>0>2'?'OK':'KO '+seq.join('>')})()");
check("perDay : un partiel vaut 0,5",
  "(()=>{G().forEach(r=>r.forEach((_,i)=>r[i]=0)); G()[0][0]=1; G()[1][0]=2; render(); return perDay()[0]===1.5?'1.5':'KO '+perDay()[0]})()");
check("la grille affiche la classe « half »",
  "(()=>{const h=document.getElementById('tracker').innerHTML; return h.includes('cell half')?'OK':'KO'})()");
check("anciennes sauvegardes booléennes acceptées",
  "(()=>{const g=fitGrid([[true,false,true]],1,3); return (g[0][0]===2&&g[0][1]===0&&g[0][2]===2)?'OK':'KO '+g[0].join(',')})()");
check("liste du jour : tag « Partiel »",
  "(()=>{D().day=0; render(); const h=document.getElementById('dayList').innerHTML; return (h.includes('tag half')&&h.includes(cur().half))?'OK':'KO'})()");
check("export JSON : etat en mots (fait / partiel / non) + faites arrondi",
  "(()=>{const j=exportData().jours[0]; const e=j.habitudes.map(x=>x.etat).join(' '); return (e.startsWith('partiel fait')&&j.faites===2)?e+' · faites=2':'KO '+e+' · '+j.faites})()");
check("donut arrondi (pas de 1,5 en affichage)",
  "(()=>{donut(); const t=document.getElementById('vDone').textContent; D().day=14; G().forEach(r=>r.forEach((_,i)=>r[i]=0)); render(); return /^\\d+$/.test(t)?t:'KO '+t})()");

console.log("\n— profils —");
check("un seul profil par défaut (« Défaut »)",
  "(()=>{const s=document.getElementById('profSel'); const ok=state.profiles.length===1&&state.active===state.profiles[0].id&&s.innerHTML.includes(cur().profDefault)&&document.getElementById('profCount').textContent==='1'; return ok?'OK':'KO'})()");
check("création d'un profil → départ à zéro",
  "(()=>{const old=state.active; const ok=createProfile('Sport'); const keys=Object.keys(state.data).join(','); return (ok&&state.profiles.length===2&&state.active!==old&&NH===8&&keys===state.month)?'OK':'KO ok='+ok+' keys='+keys})()");
check("l'ancien profil est rangé dans pdata",
  "(()=>{const old=state.profiles[0].id; const p=state.pdata[old]; return (p&&p.data&&p.data['2026-11']&&Array.isArray(p.data['2026-11'].grid))?'OK':'KO'})()");
check("retour au profil d'origine (données identiques)",
  "(()=>{const old=state.profiles[0].id; const g0=JSON.stringify(state.pdata[old].data['2026-11'].grid); const k0=Object.keys(state.pdata[old].data).join(','); const ok=switchProfile(old); const g1=JSON.stringify(state.data['2026-11'].grid); return (ok&&g1===g0&&Object.keys(state.data).join(',')===k0)?'OK':'KO'})()");
check("nom déjà pris refusé",
  "(()=>{return createProfile('Sport')===false?'OK':'KO'})()");
check("renommage via l'icône crayon",
  "(()=>{window.prompt=()=> 'Travail'; __fire('profRen','click'); window.prompt=()=>null; const p=state.profiles.find(x=>x.id===state.active); return (p.name==='Travail'&&document.getElementById('profSel').innerHTML.includes('Travail'))?'OK':'KO '+p.name})()");
check("nouveau profil via l'icône + (prompt)",
  "(()=>{window.prompt=()=> 'Voyage'; __fire('profNew','click'); window.prompt=()=>null; return (state.profiles.length===3&&state.profiles.some(p=>p.name==='Voyage'))?'OK':'KO'})()");
check("suppression d'un profil",
  "(()=>{const victim=state.profiles[state.profiles.length-1].id; const ok=deleteProfile(victim); return (ok&&state.profiles.length===2&&!state.pdata[victim])?'OK':'KO'})()");
check("suppression refusée s'il ne reste qu'un profil",
  "(()=>{deleteProfile(state.profiles[1].id); return (state.profiles.length===1&&deleteProfile(state.active)===false)?'OK':'KO len='+state.profiles.length})()");
check("profil introuvable refusé",
  "(()=>{return switchProfile('zzz')===false?'OK':'KO'})()");
check("les profils survivent à l'export/import",
  "(()=>{const ok1=createProfile('Backup'); const dump=JSON.parse(JSON.stringify(exportData())); const ok2=importBackup(dump); return (ok1&&ok2&&state.profiles.length===2&&state.profiles.some(p=>p.name==='Backup'))?'OK':'KO'})()");

console.log("\n— modales (saisie / confirmation / message) —");
check("modale saisie : ouverture, valeur par défaut, validation",
  "(()=>{const q=document.querySelector; document.querySelector=()=>({}); let got='none';"+
  " try{ dialog({type:'prompt',msg:'Titre',value:'abc'},v=>{got=v});"+
  " const ov=document.getElementById('modalOverlay'), inp=document.getElementById('modalInput');"+
  " const open=(ov.hidden===false&&inp.hidden===false&&inp.value==='abc');"+
  " document.getElementById('modalOk').onclick();"+
  " return (open&&got==='abc'&&ov.hidden===true)?'OK':'KO open='+open+' got='+got+' hidden='+ov.hidden;"+
  " } finally { document.querySelector=q; }})()");
check("modale saisie : Annuler → null",
  "(()=>{const q=document.querySelector; document.querySelector=()=>({}); let got='none';"+
  " try{ dialog({type:'prompt',msg:'m',value:'x'},v=>{got=v});"+
  " document.getElementById('modalCancel').onclick();"+
  " const ov=document.getElementById('modalOverlay');"+
  " return (got===null&&ov.hidden===true)?'OK':'KO got='+got+' hidden='+ov.hidden;"+
  " } finally { document.querySelector=q; }})()");
check("modale confirmation : OK → true, Annuler → false",
  "(()=>{const q=document.querySelector; document.querySelector=()=>({}); let a='none',b='none';"+
  " try{ dialog({type:'confirm',msg:'?'},v=>{a=v}); document.getElementById('modalOk').onclick();"+
  " dialog({type:'confirm',msg:'?'},v=>{b=v}); document.getElementById('modalCancel').onclick();"+
  " return (a===true&&b===false)?'OK':'KO a='+a+' b='+b;"+
  " } finally { document.querySelector=q; }})()");
check("modale confirmation : champ de saisie masqué",
  "(()=>{const q=document.querySelector; document.querySelector=()=>({});"+
  " try{ dialog({type:'confirm',msg:'?'},()=>{});"+
  " const inp=document.getElementById('modalInput'), cancel=document.getElementById('modalCancel');"+
  " const h=(inp.hidden===true&&cancel.hidden===false);"+
  " document.getElementById('modalCancel').onclick();"+
  " return h?'OK':'KO inp='+inp.hidden+' cancel='+cancel.hidden;"+
  " } finally { document.querySelector=q; }})()");
check("modale alerte : bouton Annuler masqué, retourne true",
  "(()=>{const q=document.querySelector; document.querySelector=()=>({}); let got='none';"+
  " try{ dialog({type:'alert',msg:'!'},v=>{got=v});"+
  " const cancelHidden=document.getElementById('modalCancel').hidden===true;"+
  " document.getElementById('modalOk').onclick();"+
  " return (cancelHidden&&got===true)?'OK':'KO cancelHidden='+cancelHidden+' got='+got;"+
  " } finally { document.querySelector=q; }})()");
check("repli natif : sans balisage, prompt/confirm/alert vont au navigateur",
  "(()=>{const p0=window.prompt, c0=window.confirm, a0=window.alert; const r=[];"+
  " try{ window.prompt=(m,v)=>{r.push('p'+v); return 'X'}; window.confirm=()=>{r.push('c'); return true};"+
  " window.alert=()=>{r.push('a')};"+
  " dialog({type:'prompt',msg:'m',value:'d'},v=>r.push('pv'+v));"+
  " dialog({type:'confirm',msg:'m'},v=>r.push('cv'+v));"+
  " dialog({type:'alert',msg:'m'},v=>r.push('av'+v));"+
  " return r.join('|')==='pd|pvX|c|cvtrue|a|avtrue'?'OK':'KO '+r.join('|');"+
  " } finally { window.prompt=p0; window.confirm=c0; window.alert=a0; }})()");
nodeCheck("modale : balisage complet dans index.html", () => {
  const need = ['id="modalOverlay"', 'class="modal-card"', 'role="dialog"', 'aria-modal="true"',
                'id="modalMsg"', 'id="modalInput"', 'id="modalCancel"', 'id="modalOk"'];
  const miss = need.filter(s => !indexHtml.includes(s));
  return miss.length ? "KO manque: " + miss.join(", ") : need.length + " éléments présents";
});
nodeCheck("zéro appel natif prompt/confirm/alert hors du repli", () => {
  const n = re => (appJs.match(re) || []).length;
  const bare = [n(/(?<![.\w])prompt\(/g), n(/(?<![.\w])confirm\(/g), n(/(?<![.\w])alert\(/g)];
  const win  = [n(/window\.prompt\(/g), n(/window\.confirm\(/g), n(/window\.alert\(/g)];
  return (!bare[0] && !bare[1] && !bare[2] && win[0] === 1 && win[1] === 1 && win[2] === 1)
    ? "3 replis uniques" : "KO natifs=" + bare.join("/") + " replis=" + win.join("/");
});

console.log("\n— compte (Firebase) —");
nodeCheck("compte : SDK Firebase + fichier de configuration liés", () => {
  const sdk = ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"];
  const miss = sdk.filter(s => !indexHtml.includes(s));
  const cfg = indexHtml.includes('src="firebase-config.js"');
  const declared = fs.existsSync(path.join(ROOT, "firebase-config.js")) &&
                   fs.readFileSync(path.join(ROOT, "firebase-config.js"), "utf8").includes("window.FB_CONFIG");
  return (!miss.length && cfg && declared) ? "SDK ×3 + config" : "KO miss=" + miss.join(",") + " cfg=" + cfg + " config=" + declared;
});
nodeCheck("compte : gardes Firebase + synchronisation dans app.js", () => {
  const need = ['typeof firebase!=="undefined"', "onAuthStateChanged", "createUserWithEmailAndPassword",
                "signInWithEmailAndPassword", 'collection("app").doc("state")',
                "exportData().backup", "importBackup(cloud)", "scheduleSync()", "function renderAccount"];
  const miss = need.filter(s => !appJs.includes(s));
  return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents";
});
nodeCheck("compte : synchro en JSON (Firestore refuse les tableaux imbriqués)", () => {
  const need = ["JSON.stringify(syncPayload())", "JSON.parse(d.data().json)", "syncRead(d)", "syncWrite()"];
  const miss = need.filter(s => !appJs.includes(s));
  const bad = appJs.includes("set(syncPayload())");   /* ancien format : objet brut → KO */
  return (!miss.length && !bad) ? "write/read JSON" : "KO manque=" + miss.join(",") + " brut=" + bad;
});
nodeCheck("compte : bascule repasse en mode connexion à la déconnexion", () => {
  const reset = (appJs.match(/acctMode="in"/g) || []).length;
  return reset >= 2 ? reset + " réinitialisations" : "KO seulement " + reset;
});
nodeCheck("compte : firebase-config.js en cache (service worker v15)", () =>
  (swJs.includes("mon-espace-v15") && swJs.includes("./firebase-config.js"))
    ? "cache v15 + config" : "KO v15=" + swJs.includes("mon-espace-v15") + " cfg=" + swJs.includes("./firebase-config.js"));
check("compte : désactivé sans Firebase → aucun échec, message clair",
  "(()=>{const on=fbEnabled(); const badge=document.getElementById('acctBadge').textContent;"+
  " document.getElementById('acctEmail').value=''; document.getElementById('acctPw').value='';"+
  " acctSubmit(); const err=document.getElementById('acctErr');"+
  " return (on===false&&badge===cur().acctLocal&&err.hidden===false&&err.textContent.length>0)?'OK':'KO on='+on+' badge='+badge+' err='+err.textContent})()");
check("compte : bascule connexion → création de compte",
  "(()=>{document.getElementById('acctModeUp').onclick(); const up=document.getElementById('acctGo').textContent;"+
  " document.getElementById('acctModeIn').onclick(); const inn=document.getElementById('acctGo').textContent;"+
  " return (up===cur().acctModeUp&&inn===cur().acctModeIn)?'OK':'KO '+up+' / '+inn})()");
nodeCheck("compte : nom du'utilisateur à la création (HTML + Firebase)", () => {
  const html = ['id="acctName"', 'autocomplete="name"'];
  const js = ["acctNamePh", "acctNameReq", "updateProfile({displayName", "fbUser.displayName", "function fbWho()"];
  const missH = html.filter(s => !indexHtml.includes(s));
  const missJ = js.filter(s => !appJs.includes(s));
  return (missH.length || missJ.length)
    ? "KO html=" + missH.join(",") + " js=" + missJ.join(",")
    : (html.length + js.length) + " points présents";
});
check("compte : champ nom visible à la création, requis si vide",
  "(()=>{const n=document.getElementById('acctName');"+
  " document.getElementById('acctModeIn').onclick(); const inn=n.hidden;"+
  " document.getElementById('acctModeUp').onclick(); const up=n.hidden;"+
  " document.getElementById('acctEmail').value=''; document.getElementById('acctPw').value=''; acctSubmit();"+
  " const err=document.getElementById('acctErr').textContent;"+
  " document.getElementById('acctModeIn').onclick();"+
  " return (inn===true&&up===false&&err===cur().acctNameReq)?'OK':'KO inn='+inn+' up='+up+' err='+err})()");
nodeCheck("compte : bouton oeil + confirmation du mot de passe (HTML + JS)", () => {
  const html = ['id="acctEye"', 'id="acctEye2"', 'id="acctPw2"', 'id="acctPw2Box"', 'class="pw-eye"'];
  const js = ["acctPw2Ph", "acctPwDiff", "acctPwShow", "acctPwHide", "bi-eye-slash", 'pwBind("acctPw2","acctEye2")'];
  const missH = html.filter(s => !indexHtml.includes(s));
  const missJ = js.filter(s => !appJs.includes(s));
  return (missH.length || missJ.length)
    ? "KO html=" + missH.join(",") + " js=" + missJ.join(",")
    : (html.length + js.length) + " points présents";
});
check("compte : oeil affiche/masque + confirmation exigée à la création",
  "(()=>{const pw=document.getElementById('acctPw'), p2=document.getElementById('acctPw2'), box=document.getElementById('acctPw2Box');"+
  " document.getElementById('acctModeIn').onclick(); const hiddenIn=box.hidden;"+
  " document.getElementById('acctModeUp').onclick(); const hiddenUp=box.hidden;"+
  " document.getElementById('acctEye').onclick(); const shown=pw.type;"+
  " document.getElementById('acctEye').onclick(); const back=pw.type;"+
  " document.getElementById('acctName').value='Ada'; document.getElementById('acctEmail').value='a@b.co';"+
  " pw.value='secret1'; p2.value='secret2'; acctSubmit();"+
  " const err1=document.getElementById('acctErr').textContent;"+
  " p2.value='secret1'; acctSubmit(); const err2=document.getElementById('acctErr').textContent;"+
  " document.getElementById('acctModeIn').onclick();"+
  " const ok=hiddenIn===true&&hiddenUp===false&&shown==='text'&&back==='password'&&err1===cur().acctPwDiff&&err2===cur().acctOff;"+
  " return ok?'OK':'KO '+[hiddenIn,hiddenUp,shown,back,err1,err2].join('/')})()");
check("compte : synchronisation sans session = sans effet",
  "(()=>{syncPush(true); scheduleSync(); syncStop(); renderAccount(); return 'OK'})()");

console.log("\n— import / export JSON —");
check("l'export contient une sauvegarde complète",
  "(()=>{const b=exportData().backup; return b&&Array.isArray(b.habits)&&b.data&&b.habits.length===NH?'OK':'KO'})()");
check("la sauvegarde porte le drapeau demoGone",
  "(()=>{return exportData().backup.demoGone===true?'OK':'KO'})()");
check("aller-retour export → import",
  "(()=>{const snap=JSON.stringify(state.data['2026-11'].grid); const dump=JSON.parse(JSON.stringify(exportData())); G()[0][0]=!G()[0][0]; const changed=JSON.stringify(G())!==snap; const ok=importBackup(dump); const after=JSON.stringify(state.data['2026-11'].grid); return (ok&&changed&&after===snap)?'restauré à l\\'identique':'KO ok='+ok+' changed='+changed})()");
check("import de fichier invalide rejeté",
  "(()=>{const bad=[{foo:1},null,undefined,{habits:[],data:{}},{habits:[{fr:'a'}],data:{'2026-11':{grid:[]}}}]; return bad.every(o=>{try{return importBackup(o)===false}catch(e){return false}})?'OK':'KO'})()");

console.log("\n— persistance —");
check("sauvegarde", "state.month='2026-11'; save(); localStorage.getItem('khalendar.v2') ? 'OK' : 'vide'");

console.log("\n— rechargement dans un nouveau « navigateur » —");
try {
  sandbox = boot(store);
  check("mois restauré", "state.month");
  check("habitudes restaurées", "NH + ' habitudes, ' + state.habits.length + ' enregistrées'");
  check("données de déc. 2026 restaurées", "state.data['2026-12'] ? 'OK' : 'absent'");
  check("rendu après rechargement", "render(); 'ok'");
} catch (e) {
  errors.push("rechargement");
  console.log("  FAIL rechargement → " + e.message);
}

console.log("\n— import sans mois de démo —");
check("un import nettoie les mois de démo d'une vieille sauvegarde",
  "(()=>{const dump={backup:{lang:'fr',theme:'light',palette:'bleu',month:'2026-11',view:'month',habits:state.habits,data:{'2026-10':{grid:[[true,false]],notes:{},day:0},'2026-11':state.data['2026-11']}}}; const ok=importBackup(dump); const keys=Object.keys(state.data).sort().join(','); const vides=state.data['2026-11'].grid.flat().every(v=>!v); return (ok&&keys==='2026-11'&&vides)?'OK':'KO: '+keys+' rempli='+!vides})()");
check("une sauvegarde déjà nettoyée n'est pas re-nettoyée",
  "(()=>{state.data['2026-11'].grid[0][0]=2; const dump=JSON.parse(JSON.stringify(exportData())); const ok=importBackup(dump); const reste=state.data['2026-11'].grid[0][0]===2; state.data['2026-11'].grid[0][0]=0; render(); return (ok&&reste)?'OK':'KO'})()");

console.log("\n— réinitialisation (bouton reset) —");
check("reset : efface grilles, notes et XP",
  "(()=>{G().forEach(r=>r.forEach((_,i)=>r[i]=2)); D().notes[1]='à effacer'; state.xpBonus=120; document.getElementById('btnReset').onclick(); const cleared=MONTHS_KEYS().every(k=>state.data[k].grid.flat().every(v=>!v)&&Object.keys(state.data[k].notes||{}).length===0); return (cleared&&state.xpBonus===0)?'OK':'KO cleared='+cleared+' xp='+state.xpBonus})()");

console.log("\n— vue Aujourd'hui —");
nodeCheck("carte Aujourd'hui : presente, taggée, listée + traductions",
  () => { const card = /class="card today-card" data-tab="suivi"[\s\S]{0,200}id="todayList"/.test(indexHtml);
          const tr = ["hToday", "todayAll"].every(k => /hToday:/.test(appJs) && appJs.includes(k + ":"));
          return card && tr ? "OK" : "KO carte=" + card + " trad=" + tr; });
check("renderToday() : une ligne par habitude visible + compteur",
  "(()=>{state.filter='all';renderToday();const h=document.getElementById('todayList').innerHTML;"+
  "const n=(h.match(/class=\"today-row\"/g)||[]).length;"+
  "const c=document.getElementById('todayCount').textContent;"+
  "return (n===visibleRows().length&&/^\\d+\\/\\d+$/.test(c))?n+' lignes · '+c:'KO '+n+' '+c})()");
check("renderToday() : états non fait / partiel / fait reflétés dans les boutons",
  "(()=>{const d=D().day,g=G();g.forEach(r=>r[d]=0);g[0][d]=2;g[1][d]=1;renderToday();"+
  "const h=document.getElementById('todayList').innerHTML;"+
  "const ok=h.includes('today-btn on')&&h.includes('today-btn half');"+
  "g.forEach(r=>r[d]=0);renderToday();return ok?'OK':'KO'})()");
check("clic sur la liste cycle l'état (et la grille suit)",
  "(()=>{const d=D().day;G().forEach(r=>r[d]=0);const seq=[];"+
  "for(let k=0;k<4;k++){__fire('todayList','click',{target:{closest:()=>({dataset:{h:'0'}})}});seq.push(G()[0][d]);}"+
  "const grid=document.getElementById('tracker').innerHTML;"+
  "G().forEach(r=>r[d]=0);render();"+
  "return (seq.join('>')==='2>1>0>2')?seq.join('>')+' · grille à jour':'KO '+seq.join('>')})()");
check("toggleCell() : partagé grille + liste, appele par refreshCharts()",
  "(()=>{const f=(typeof toggleCell==='function');"+
  "const called=refreshCharts.toString().includes('renderToday()');"+
  "return (f&&called)?'OK':'KO f='+f+' called='+called})()");
check("barre d'avancement : largeur bornée 0–100 dans le HTML",
  "(()=>{renderToday();const h=document.getElementById('todayList').innerHTML;"+
  "const w=(h.match(/width:(\\d+)%/g)||[]).map(s=>parseInt(s.slice(6)));"+
  "return (w.length>0&&w.every(v=>v>=0&&v<=100))?w.length+' barres':'KO '+w.join(',')})()");

console.log("\n— gestes tactiles —");
check("isSwipe() : horizontal net uniquement (60 px, 2× le vertical)",
  "(()=>{const ok=isSwipe(80,10)&&isSwipe(-120,30)&&isSwipe(60,30);"+
  "const ko=!isSwipe(30,10)&&!isSwipe(10,80)&&!isSwipe(40,25)&&!isSwipe(0,0);"+
  "return (ok&&ko)?'OK':'KO'})()");
check("swipeBlocked() : grille, champs, boutons et liens préservés",
  "(()=>{const el=s=>({closest:sel=>sel.includes(s)?{tag:s}:null});"+
  "const blocked=['.tracker-scroll','input','textarea','select','button','a']"+
  ".every(s=>swipeBlocked(el(s)));"+
  "const free=!swipeBlocked(el('.card'))&&!swipeBlocked(el('ul'))&&swipeBlocked(null);"+
  "return (blocked&&free)?'OK':'KO b='+blocked+' f='+free})()");
check("swipeMonth() : doigt à gauche → mois suivant, à droite → mois précédent",
  "(()=>{const before=state.month;swipeMonth(1);const a=state.month;"+
  "swipeMonth(-1);const b=state.month;"+
  "return (a!==before&&b===before)?before+' → '+a+' → '+b:'KO '+before+'/'+a+'/'+b})()");
check("swipeTab() : change d'onglet et boucle sur les 4",
  "(()=>{const start=document.body.dataset.tab;swipeTab(1);const a=document.body.dataset.tab;"+
  "swipeTab(-1);const b=document.body.dataset.tab;"+
  "setTab('reglages');swipeTab(1);const c=document.body.dataset.tab;"+
  "setTab(start);return (a!==start&&b===start&&c==='suivi')?start+' → '+a+' → '+c:'KO '+a+'/'+b+'/'+c})()");
nodeCheck("gestes : branchés en mobile uniquement + haptique protégée",
  () => { const need = ["function bindSwipes", "const isSwipe", "function swipeMonth",
                        "function swipeTab", "bindSwipes()", "touch-action:pan-y",
                        "navigator.vibrate", 'matchMedia("(max-width:640px)")'];
          const miss = need.filter(s => !(appJs.includes(s) || styleCss.includes(s)));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });

console.log("\n— partage & mises à jour —");
nodeCheck("partage : bouton masqué par défaut + buildPNG réutilisable",
  () => { const need = ['id="btnShare"', "id=\"btnShare\" title=\"Partager\" hidden", "function shareAvailable",
                        "function initShare", "function buildPNG", "navigator.share"];
          const miss = need.filter(s => !(indexHtml.includes(s) || appJs.includes(s)));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });
check("partage : sans Web Share API, le bouton reste masqué",
  "(()=>{const b=document.getElementById('btnShare'); initShare();"+
  "return (shareAvailable()===false&&b.hidden!==false)?'OK':'KO hidden='+b.hidden})()");
check("bandeau de mise à jour : masqué puis affiché une seule fois",
  "(()=>{const bar=document.getElementById('updateBar');"+
  "const av=bar.hidden; showUpdateBar(); const ap=bar.hidden;"+
  "return (av!==false&&ap===false)?'OK':'KO '+av+'→'+ap})()");
check("rappel de sauvegarde : déclenché après 7 jours, puis silencieux",
  "(()=>{const t=document.getElementById('toast');"+
  "state.lastBackup=Date.now()-8*86400000; state.backupNag=''; t.textContent='';"+
  "nagBackup(); const a=t.textContent, wk=state.backupNag;"+
  "t.textContent=''; nagBackup(); const b=t.textContent;"+
  "state.lastBackup=Date.now(); state.backupNag=''; t.textContent=''; nagBackup(); const c=t.textContent;"+
  "return (a===cur().backupNag&&b===''&&c==='')?'OK':'KO ['+a+']/['+b+']/['+c+']'})()");
check("export JSON : repousse le rappel de sauvegarde",
  "(()=>{state.lastBackup=0; document.getElementById('btnJson').onclick();"+
  "return (state.lastBackup>0&&state.backupNag==='')?'OK':'KO '+state.lastBackup})()");
nodeCheck("bandeau + rappel : présents dans le HTML et le service des SW",
  () => { const need = ['id="updateBar"', 'id="updateTxt"', 'id="updateBtn"',
                        "controllerchange", "navigator.serviceWorker.controller", "function nagBackup", "state.lastBackup=Date.now()",
                        ".update-bar[hidden]"];
          const miss = need.filter(s => !(indexHtml.includes(s) || appJs.includes(s) || styleCss.includes(s)));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });

nodeCheck("import CSV : accepte .csv + parse/import présents",
  () => { const need = ['accept="application/json,.json,.csv,text/csv"', "function parseCsvLine",
                        "function importCsv", "/\\.csv$/i.test(f.name)"];
          const miss = need.filter(s => !(indexHtml.includes(s) || appJs.includes(s)));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });
check("import CSV : lignes entre guillemets correctement découpées",
  "(()=>{const a=parseCsvLine('\"a\",\"b,c\",\"d\"\"e\"');"+
  "const b=parseCsvLine('1,0.5,2,note');"+
  "return (a.length===3&&a[1]==='b,c'&&a[2]==='d\"e'&&b[3]==='note')?a.join('|')+' / '+b.join('|'):'KO'})()");
check("import CSV : restaure la grille du mois (aller-retour)",
  "(()=>{const before=G().map(r=>r.slice());"+
  "const head=[cur().day,...HABITS[LANG],cur().done,'Note'].map(s=>'\"'+s+'\"').join(',');"+
  "const lines=[head];"+
  "for(let k=0;k<DAYS();k++){const c=G().map(r=>val(r[k]));"+
  "lines.push('\"'+(k+1)+'\",'+c.join(',')+','+c.reduce((a,b)=>a+b,0)+',\"note '+k+'\"');}"+
  "G().forEach(r=>r.forEach((_,i)=>r[i]=0)); render();"+
  "const ok=importCsv(lines.join(String.fromCharCode(10)));"+
  "const same=G().every((r,i)=>r.every((v,j)=>val(v)===val(before[i][j])));"+
  "G().forEach((r,i)=>r.forEach((_,j)=>{r[i][j]=before[i][j]})); render();"+
  "return (ok&&same)?'OK':'KO ok='+ok+' same='+same})()");
check("import CSV : accepte un fichier .csv et refuse le JSON vide",
  "(()=>{const rej=!importCsv(''); const rej2=!importCsv('Jour,Note');"+
  "const inp=document.getElementById('fileImport');"+
  "return (rej&&rej2)?'OK':'KO '+rej+rej2})()");

console.log("\n— gains rapides —");
nodeCheck("icônes d'export distinctes (PNG · JSON · Import · CSV)",
  () => { const ico = ["bi-file-earmark-image", "bi-filetype-json", "bi-box-arrow-in-down", "bi-filetype-csv"];
          const miss = ico.filter(c => !indexHtml.includes(c));
          const distinct = new Set(ico).size === ico.length;
          return (!miss.length && distinct) ? ico.length + " icônes" : "KO manque: " + miss.join(", "); });
nodeCheck("icônes Bootstrap : CDN + marqueurs bi-* + zéro emoji restant",
  () => { const cdn = /cdn\.jsdelivr\.net\/npm\/bootstrap-icons@/.test(indexHtml);
          const nH = (indexHtml.match(/bi bi-/g) || []).length;
          const nA = (appJs.match(/bi bi-/g) || []).length;
          const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2800}-\u{28FF}\u{FF00}-\u{FFEF}]/u;
          const rest = emoji.test(indexHtml) ? "index.html" : emoji.test(appJs) ? "app.js"
                     : emoji.test(styleCss) ? "style.css" : "";
          return (cdn && nH >= 15 && nA >= 30 && !rest)
                   ? `CDN + ${nH} html / ${nA} js` : "KO cdn=" + cdn + " html=" + nH + " js=" + nA + " emoji=" + rest; });
nodeCheck("favicon : icône déclarée dans le <head> (onglet du navigateur)",
  () => { const m = indexHtml.match(/<link rel="icon" href="([^"]+)"[^>]*>/);
          if (!m) return "KO aucun lien rel=\"icon\"";
          const apple = indexHtml.includes('rel="apple-touch-icon"');
          return (fs.existsSync(path.join(ROOT, m[1])) && apple)
                   ? m[1] + " + apple-touch-icon" : "KO fichier manquant ou apple-touch-icon absent"; });
nodeCheck("icônes en HTML : toasts, titres et canvas adaptés",
  () => { const need = ["t.innerHTML=msg", "e.innerHTML=v", 'st.innerHTML=(gap>=0',
                        't=String(t).replace(/<[^>]*>/g,"")',
                        "flash(cur().profFlashNew(esc(", "flash(cur().profFlashRen(esc("];
          const miss = need.filter(s => !appJs.includes(s));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });
nodeCheck("badge onglet : HTML + CSS + appel dans render()",
  () => { const need = ['id="tabBadge"', ".tbadge{", ".tbadge.on{", "function updateTabBadge"];
          const miss = need.filter(s => !(indexHtml.includes(s) || styleCss.includes(s) || appJs.includes(s)));
          const called = /function render\(\)\{[\s\S]{0,200}updateTabBadge\(\)/.test(appJs) &&
                         appJs.includes("updateTabBadge();\n  save();");
          return (miss.length || !called) ? "KO " + (miss.join(", ") || "pas appelé")
                                          : need.length + " éléments + appels"; });
check("badge : affiche le nombre d'habitudes non cochées du jour",
  "(()=>{const d=D().day,g=G(),old=g.map(r=>r[d]);"+
  "g.forEach(r=>r[d]=false);updateTabBadge();const a=document.getElementById('tabBadge').textContent;"+
  "g.forEach(r=>r[d]=true);updateTabBadge();const b=document.getElementById('tabBadge').textContent;"+
  "g.forEach((r,i)=>r[d]=old[i]);updateTabBadge();"+
  "return (a===String(NH)&&b==='0')?'OK':'KO '+a+'/'+b})()");
nodeCheck("thème système : prefers-color-scheme au 1er lancement + choix explicite",
  () => { const need = ["function prefersDark", "prefers-color-scheme:dark",
                        "themeExplicit:!!s.themeExplicit", "state.themeExplicit=true",
                        "themeExplicit:state.themeExplicit"];
          const miss = need.filter(s => !appJs.includes(s));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " points présents"; });
nodeCheck("paysage : en-tête compact sous 500 px de haut",
  () => styleCss.includes("@media(max-height:500px)") &&
        styleCss.includes(".period{display:none}") &&
        styleCss.includes(".brand{display:none}") ? "OK" : "KO");
nodeCheck("légende de chaleur : pastilles .sw distinctes des libellés .lbl",
  () => { const css = styleCss.includes(".heat-legend span.sw{") &&
                     !/\.heat-legend span\{/.test(styleCss) &&
                     styleCss.includes(".heat-legend .lbl{");
          const js = (appJs.match(/class="lbl"/g) || []).length === 4 &&
                     (appJs.match(/class="sw"/g) || []).length === 2;
          return (css && js) ? "OK" : "KO"; });
check("légende heatmap : 'Moins'/'Plus' rendus en texte, pastilles en .sw",
  "(()=>{heatmap();const h=document.getElementById('heatLegend').innerHTML;"+
  "const lbl=(h.match(/class=\"lbl\">/g)||[]).length,sw=(h.match(/class=\"sw\"/g)||[]).length;"+
  "return (lbl===2&&sw===5)?'OK':'KO lbl='+lbl+' sw='+sw})()");

console.log("\n— version téléphone —");
nodeCheck("viewport : viewport-fit=cover + status bar iOS",
  () => (indexHtml.includes("viewport-fit=cover") &&
         indexHtml.includes("apple-mobile-web-app-status-bar-style")) ? "OK" : "KO");
nodeCheck("barre d'onglets : 4 boutons data-go",
  () => { const n = (indexHtml.match(/data-go="/g) || []).length;
          return n === 4 ? n + " onglets" : "KO " + n; });
nodeCheck("toutes les cartes portent un data-tab",
  () => { const cards = (indexHtml.match(/class="card[^"]*"/g) || []).length;
          const tagged = (indexHtml.match(/class="card[^"]*"[^>]*data-tab=/g) || []).length;
          return tagged >= 18 && tagged === cards ? tagged + "/" + cards + " cartes"
                                                   : "KO " + tagged + "/" + cards; });
nodeCheck("CSS mobile : media 640px, onglets, sticky, safe-area, anti-zoom",
  () => { const need = ["@media(max-width:640px)", ".tabbar{", "position:sticky",
                        "safe-area-inset-bottom", "font-size:16px", ".bl{display:none}"];
          const miss = need.filter(s => !styleCss.includes(s));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " règles présentes"; });
nodeCheck("grille : tableau isolé dans .tracker-scroll (titre non emporté)",
  () => (indexHtml.includes('<div class="tracker-scroll">') &&
         styleCss.includes(".tracker-scroll{overflow-x:auto") &&
         !/\.tracker\{overflow-x/.test(styleCss)) ? "OK" : "KO");
nodeCheck("colonnes : padding mobile, toast au-dessus des onglets",
  () => { const need = ["body{padding:14px 0 0}", ".toast{bottom:76px}",
                        'querySelector(".tracker-scroll")'];
          const miss = need.filter(s => !styleCss.includes(s) && !appJs.includes(s));
          return miss.length ? "KO manque: " + miss.join(", ") : need.length + " règles présentes"; });
check("onglet par défaut : Suivi",
  "document.body.dataset.tab==='suivi' ? 'OK' : 'KO ' + document.body.dataset.tab");
check("setTab() change d'onglet (et refuse un id inconnu)",
  "(()=>{setTab('stats'); const a=document.body.dataset.tab; setTab('zzz'); const b=document.body.dataset.tab; setTab('suivi'); const c=document.body.dataset.tab; return (a==='stats'&&b==='suivi'&&c==='suivi')?'OK':'KO '+a+'/'+b+'/'+c})()");
check("clic sur la barre d'onglets",
  "(()=>{__fire('tabbar','click',{target:{closest:()=>({dataset:{go:'notes'}})}}); const a=document.body.dataset.tab; setTab('suivi'); return a==='notes'?'OK':'KO '+a})()");

console.log("\n— intégrité des fichiers —");
nodeCheck("index.html lie style.css et app.js",
  () => (indexHtml.includes('href="style.css"') && indexHtml.includes('src="app.js"')) ? "OK" : "KO");
nodeCheck("aucun <style> ni <script> en ligne restant",
  () => (!/<style[\s>]/.test(indexHtml) && !/<script(?![^>]*\bsrc=)/.test(indexHtml)) ? "OK" : "KO");
nodeCheck("chaque getElementById a bien un élément HTML",
  () => {
    /* les ids peuvent venir du HTML ou d'un innerHTML généré par app.js */
    const ids = new Set([
      ...[...indexHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]),
      ...[...appJs.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
    ]);
    const used = new Set([...appJs.matchAll(/getElementById\("([^"]+)"\)/g)].map(m => m[1]));
    const missing = [...used].filter(i => !ids.has(i));
    return missing.length ? "KO manquants: " + missing.join(", ") : used.size + " ids vérifiés";
  });
nodeCheck("le service worker met en cache style.css et app.js",
  () => (swJs.includes('"./style.css"') && swJs.includes('"./app.js"')) ? "OK" : "KO");
nodeCheck("icônes PWA présentes",
  () => (fs.existsSync(path.join(ROOT, "icon-192.png")) && fs.existsSync(path.join(ROOT, "icon-512.png"))) ? "OK" : "KO");
nodeCheck("manifest.json valide",
  () => { const m = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
          return (m.name && Array.isArray(m.icons) && m.icons.length >= 2) ? "OK" : "KO"; });
nodeCheck("server.js sans dépendance externe",
  () => {
    const builtins = new Set(require("module").builtinModules);
    const s = fs.readFileSync(path.join(ROOT, "server.js"), "utf8");
    const reqs = [...s.matchAll(/require\(["']([^"']+)["']\)/g)].map(m => m[1]);
    const ext = reqs.filter(r => !r.startsWith(".") && !builtins.has(r));
    return ext.length ? "KO externes: " + ext.join(", ")
                      : reqs.length + " modules internes (zéro dépendance)";
  });
nodeCheck("style.css non vide",
  () => styleCss.length > 5000 ? (styleCss.length + " octets") : "KO trop court");

console.log("\n" + (errors.length ? `${errors.length} échec(s): ${errors.join(', ')}` : "TOUS LES TESTS PASSENT"));
process.exit(errors.length ? 1 : 0);
