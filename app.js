/* ================= MODÈLE ================= */
let NH = 8;

/* ---- calendrier dynamique : n'importe quel mois / n'importe quelle année ---- */
const MONTH_NAMES = {
  fr:["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"],
  ar:["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"],
  en:["January","February","March","April","May","June","July","August","September","October","November","December"]
};
const pad2=n=>String(n).padStart(2,"0");
const daysIn=(y,m)=>new Date(y,m,0).getDate();          /* m = 1..12 (gère les années bissextiles) */
const mKey=(y,m)=>`${y}-${pad2(m)}`;
const keyParts=k=>{const [y,m]=k.split("-").map(Number); return {y,m};};
function makeMonth(key){
  const {y,m}=keyParts(key);
  return {key, y, m, days:daysIn(y,m),
    label:{fr:`${MONTH_NAMES.fr[m-1]} ${y}`, ar:`${MONTH_NAMES.ar[m-1]} ${y}`, en:`${MONTH_NAMES.en[m-1]} ${y}`}};
}
/* décale une clé de mois : shiftKey("2026-12", 1) → "2027-01" */
function shiftKey(key,delta){
  const {y,m}=keyParts(key);
  const t=y*12+(m-1)+delta;
  return mKey(Math.floor(t/12), (t%12)+1);
}
const isKey=k=>/^\d{4}-(0[1-9]|1[0-2])$/.test(k||"");
const DEFAULT_HABITS = {
  fr:["Boire 2L d'eau","Lire 20 pages","Sport 30 min","Méditation",
      "Se coucher tôt","Pas de sucre","Écrire un journal","Apprendre une langue"],
  ar:["شرب 2 لتر ماء","قراءة 20 صفحة","رياضة 30 دقيقة","تأمل",
      "النوم مبكراً","لا سكر","كتابة يوميات","تعلّم لغة"],
  en:["Drink 2L of water","Read 20 pages","Work out 30 min","Meditate",
      "Sleep early","No sugar","Keep a journal","Learn a language"]
};
const LANGS=["fr","ar","en"];
/* catégories d'habitudes (filtre de la grille) */
const CATS=["sante","esprit","travail","social","loisirs"];
const normGoal=g=>(Number.isInteger(g)&&g>=0&&g<=7)?g:0;
const normCat=c=>CATS.includes(c)?c:"";
const validHabits=a=>Array.isArray(a)&&a.length>=2&&
  a.every(h=>h&&typeof h.fr==="string"&&typeof h.ar==="string");
let HABITS = {fr:DEFAULT_HABITS.fr.slice(), ar:DEFAULT_HABITS.ar.slice(), en:DEFAULT_HABITS.en.slice()};
const THRESHOLD = 6;
function syncHabits(){
  NH = state.habits.length;
  HABITS = {fr:state.habits.map(h=>h.fr), ar:state.habits.map(h=>h.ar), en:state.habits.map(h=>h.en||h.fr)};
}
function fitGrid(grid,rows,days){
  const g=[];
  for(let i=0;i<rows;i++){
    const src=Array.isArray(grid)&&Array.isArray(grid[i])?grid[i]:null;
    g.push(Array.from({length:days},(_,d)=>cell(src?src[d]:0)));
  }
  return g;
}
/* ---- statuts de case : 0 = non fait · 1 = partiel · 2 = fait ----
   (les anciennes sauvegardes en booléen restent valides) */
const cell=v=>(v===1||v==="~")?1:(v?2:0);
const val=v=>(v===true||v===2)?1:(v===1||v==="~"?0.5:0);
const isOn=v=>v===true||v===2;
const isHalf=v=>v===1||v==="~";
const nextCell=v=>isOn(v)?1:(isHalf(v)?0:2);

/* Mois de démonstration : plus générés. Ces clés ne servent qu'à la migration
   qui efface les anciennes données de démonstration au premier lancement. */
const DEMO_KEYS=["2026-10","2026-11","2026-12"];

const LS="khalendar.v2", OLD="khalendar.v1";
const DEF_PROFILE="@default";   /* nom de profil affiché dans la langue courante */
/* Normalise le contenu « données » d'un profil :
   habitudes, mois/notes, objectifs de suivi. Tous les mois sont vides
   au premier lancement (aucune donnée de démonstration). */
function normalizePayload(s){
  s=s||{};
  const habits=(Array.isArray(s.habits)&&s.habits.length>=2&&
      s.habits.every(h=>h&&typeof h.fr==="string"&&typeof h.ar==="string"))
    ? s.habits.map((h,i)=>({id:h.id||("h"+i), fr:h.fr, ar:h.ar,
                            en:(typeof h.en==="string"&&h.en.trim())?h.en:h.fr,
                            goal:normGoal(h.goal), cat:normCat(h.cat)}))
    : DEFAULT_HABITS.fr.map((f,i)=>({id:"h"+i, fr:f, ar:DEFAULT_HABITS.ar[i],
                            en:DEFAULT_HABITS.en[i], goal:0, cat:""}));
  const n=habits.length;
  const data={};
  /* mois conservés : ceux déjà présents + le mois courant (tous créés vides) */
  const keys=new Set(Object.keys(s.data||{}));
  keys.add(isKey(s.month)?s.month:"2026-11");
  keys.forEach(k=>{
    if(!isKey(k)) return;
    const src=(s.data&&s.data[k])||null;
    const valid=src&&Array.isArray(src.grid);
    const days=makeMonth(k).days;
    data[k]={
      grid: fitGrid(valid?src.grid:[], n, days),
      notes: valid?(src.notes||{}):{},
      day: Math.min(Math.max(0,valid?(src.day??14):14), days-1)
    };
  });
  return {habits, data, month:isKey(s.month)?s.month:"2026-11",
          xpBonus:s.xpBonus||0, visited:s.visited||[],
          reminder:s.reminder||"", lastNotif:s.lastNotif||"",
          /* filtre de catégorie : "all" | "" (autre) | une clé de CATS */
          filter:(s.filter==="all"||s.filter===""||CATS.includes(s.filter))?s.filter:"all",
          /* objectif de réussite mensuel (en %) */
          goalPct:(Number.isInteger(s.goalPct)&&s.goalPct>=0&&s.goalPct<=100)?s.goalPct:75};
}
/* Suppression des données de démonstration : les mois Oct.–Déc. 2026 sont
   vidés (mois courant) ou supprimés (autres). Fait une seule fois : dès que
   l'état contient demoGone, la migration ne tourne plus. */
function stripDemo(p){
  DEMO_KEYS.forEach(k=>{
    if(!p.data[k]) return;
    if(k===p.month){
      const days=makeMonth(k).days;
      p.data[k]={grid:fitGrid([],NH,days),notes:{},day:Math.min(14,days-1)};
    } else delete p.data[k];
  });
}
/* Liste des profils + données des profils non actifs (pdata).
   Le profil actif vit lui au niveau supérieur de l'état. */
function normalizeProfiles(s,fresh){
  const meta=(Array.isArray(s.profiles)?s.profiles:[])
    .filter(p=>p&&typeof p.id==="string"&&p.id&&typeof p.name==="string"&&p.name.trim())
    .map(p=>({id:p.id,name:p.name.trim().slice(0,24)}));
  const seen=new Set(), profiles=[];
  meta.forEach(p=>{ if(!seen.has(p.id)){ seen.add(p.id); profiles.push(p); } });
  if(!profiles.length) profiles.push({id:"p1",name:DEF_PROFILE});
  const pdata={}, raw=(s.pdata&&typeof s.pdata==="object")?s.pdata:{};
  profiles.forEach(p=>{
    const src=raw[p.id];
    if(src&&validHabits(src.habits)&&src.data&&typeof src.data==="object"&&
       Object.keys(src.data).some(isKey)){
      pdata[p.id]=normalizePayload(src);
      if(fresh) stripDemo(pdata[p.id]);
    }
  });
  const active=(typeof s.active==="string"&&seen.has(s.active))?s.active:profiles[0].id;
  return {profiles, active, pdata};
}
/* préférence système : mode sombre si demandé par l'OS/navigateur */
function prefersDark(){
  try{ return !!(window.matchMedia&&window.matchMedia("(prefers-color-scheme:dark)").matches); }
  catch(e){ return false; }
}
/* Normalise un état brut (localStorage OU fichier importé). */
function normalize(s){
  s=s||{};
  const fresh=!s.demoGone;   /* migration : effacer les anciennes données de démo */
  const payload=normalizePayload(s);
  if(fresh) stripDemo(payload);
  return Object.assign(payload, normalizeProfiles(s,fresh), {
    lang:LANGS.includes(s.lang)?s.lang:"fr",
    /* thème : explicite si choisi, sinon on suit la préférence système au 1er lancement */
    theme:(s.theme==="dark"||s.theme==="light")?s.theme:prefersDark()?"dark":"light",
    themeExplicit:!!s.themeExplicit,
    palette:s.palette||"bleu",
    view:s.view==="week"?"week":"month", demoGone:true,
    /* sauvegarde : date du dernier export JSON + tampon anti-rappel hebdo */
    lastBackup:Number.isFinite(s.lastBackup)?s.lastBackup:Date.now(),
    backupNag:typeof s.backupNag==="string"?s.backupNag:""});
}
function loadState(){
  let s=null;
  try{ s=JSON.parse(localStorage.getItem(LS)); }catch(e){}
  if(!s){
    try{
      const o=JSON.parse(localStorage.getItem(OLD));
      if(o&&Array.isArray(o.grid)) s={lang:o.lang,theme:o.theme,view:"month",
        data:{"2026-11":{grid:o.grid,notes:o.notes||{},day:o.day??14}}};
    }catch(e){}
  }
  return normalize(s||{});
}
let state=loadState();
if(!isKey(state.month)) state.month="2026-11";
syncHabits();
/* crée (au besoin) la grille du mois courant */
function ensureMonth(key){
  if(state.data[key]) return state.data[key];
  const days=makeMonth(key).days;
  state.data[key]={
    grid:Array.from({length:NH},()=>new Array(days).fill(false)),
    notes:{}, day:Math.min(14,days-1)
  };
  return state.data[key];
}
ensureMonth(state.month);
/* tous les mois qui ont des données, du plus ancien au plus récent */
const loadedMonths=()=>Object.keys(state.data).sort().map(makeMonth);
const MONTHS_KEYS=()=>Object.keys(state.data);
/* état du compte Firebase — déclaré avant save(), qui déclenche la synchronisation */
let fbUser=null, fbAuth=null, fbDb=null, syncTimer=null, acctMode="in";
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(state))}catch(e){} scheduleSync();};

/* Échappement HTML : les noms d'habitudes viennent de l'utilisateur,
   ils doivent être insérés en texte, jamais en HTML. */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let LANG=state.lang;
const T={
  fr:{
    title:"Mon espace", sub:"Suivi des habitudes · 2026",
    hArea:"Progression quotidienne (%)", hBar:"Habitudes complétées par jour",
    hTrack:"Suivi journalier", hDonut:"Progression mensuelle", hList:"Éléments du jour",
    hToday:"Aujourd'hui", todayAll:"Tout est coché",
    share:"Partager", updBar:"Nouvelle version disponible", updBtn:"Recharger",
    backupNag:"Pensez à exporter votre sauvegarde JSON — cela fait plus d'une semaine.",
    hStreak:"Séries <i class='bi bi-fire'></i>", hNotes:"Notes du jour", hHeat:"Heatmap du mois", hYear:"Vue annuelle",
    hHabStats:"Stats par habitude",
    lgDone:"Complétées", lgMiss:"Manquées", lPct:"Réussite", lHab:"Habitudes",
    lgLine:"Quotidien", lgTrend:"Tendance 7 j",
    done:"Fait", half:"Partiel", miss:"Manqué", ttDay:"jour", unit:"habitudes",
    sCur:"Série en cours", sBest:"Meilleure série", sPerf:"Jours réussis",
    day:"Jour", dayDone:"habitudes",
    hint:"Cliquez sur une case : <i class='bi bi-x-lg'></i> non fait <i class='bi bi-arrow-right'></i> <i class='bi bi-check-lg'></i> fait <i class='bi bi-arrow-right'></i> <i class='bi bi-dash'></i> partiel.",
    yearHint:"Cliquez sur un jour pour l'ouvrir dans son mois.",
    moisData:"mois enregistrés",
    hintStreak:`Un jour est « réussi » quand ${THRESHOLD} habitudes ou plus sont cochées.`,
    ph:"Écris ta note du jour…", saved:"<i class='bi bi-check-lg'></i> Enregistré", clear:"<i class='bi bi-trash'></i> Effacer",
    quick:["Objectif du jour","Moment fort","Difficulté","Gratitude"],
    notesCount:n=>`${n} note${n>1?'s':''}`,
    viewM:"Mois", viewS:"Semaine",
    predLbl:"Projection fin de mois",
    predSub:(cur,days)=>`Moyenne actuelle ${cur}% · tendance mesurée sur ${days} jours écoulés.`,
    predDelta:(d)=>`${d>=0?'+':''}${d} pts`,
    heatLess:"Moins", heatMore:"Plus",
    hXp:"Niveau & badges", hRadar:"Profil des habitudes", hWeek:"Performance par jour de semaine",
    hCompare:"Comparaison des mois", hMgr:"Mes habitudes",
    lvl:["Débutant","Motivé","Régulier","Assidu","Discipliné","Inébranlable","Légende"],
    xpT:(v,max)=>`${v} / ${max} XP`, xpTotal:v=>`${v} XP cumulés`,
    badges:n=>`${n} badge${n>1?'s':''}`,
    add:"Ajouter", phFr:"Nom en français", phAr:"Nom en arabe", phEn:"Nom en anglais",
    del:"Supprimer", edit:"Modifier", mgrHint:"Glisse une ligne pour réordonner · <i class='bi bi-pencil'></i> pour renommer · <i class='bi bi-trash'></i> pour supprimer",
    addHint:"Ajoute ta propre habitude (ex. Marcher 30 min)",
    week:["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"],
    bOk:"Débloqué", bNo:"Verrouillé",
    palette:"Palette de couleurs",
    footer:"Mon espace",
    reset:"Effacer toutes les données (grilles, notes, XP) ?",
    avg:"moyenne", dayUnit:" j", prevYear:"Année précédente", nextYear:"Année suivante",
    imp:"Importer", impAsk:"Restaurer cette sauvegarde ? Les données actuelles seront remplacées.",
    impOk:"<i class='bi bi-check-lg'></i> Sauvegarde restaurée", impErr:"<i class='bi bi-x-lg'></i> Fichier de sauvegarde invalide",
    goalAsk:"Objectif par semaine (0 = aucun, 1 à 7) :", goalTip:"Objectif hebdomadaire",
    goalWeek:"cette semaine", goalFlash:g=>g?"<i class='bi bi-bullseye'></i> Objectif : "+g+"× / semaine":"<i class='bi bi-bullseye'></i> Objectif désactivé",
    catTip:"Catégorie (clique pour changer)",
    filterEmpty:"Aucune habitude dans cette catégorie.",
    hGoalCard:"Objectif du mois", goalRealL:"Réel", goalRegL:"Régularité", goalTgtL:"Cible",
    goalHint:"La régularité = part de jours réussis (≥ seuil du jour). Cliquez sur la cible pour la changer.",
    hProfiles:"Profils", profDefault:"Défaut",
    tbSuivi:"Suivi", tbStats:"Stats", tbNotes:"Notes", tbReglages:"Réglages",
    profHint:"Chaque profil garde ses propres habitudes, mois et notes.",
    profNewT:"Nouveau profil", profRenT:"Renommer le profil", profDelT:"Supprimer le profil",
    profAskNew:"Nom du nouveau profil :", profAskRen:"Nouveau nom du profil :",
    dlgOk:"OK", dlgCancel:"Annuler",
    hAcct:"Compte", acctLocal:"Local", acctCloud:"Connecté",
    acctModeIn:"Se connecter", acctModeUp:"Créer un compte",
    acctNamePh:"Nom", acctNameReq:"Indiquez votre nom pour créer le compte.",
    acctPw2Ph:"Confirmer le mot de passe", acctPwDiff:"Les deux mots de passe ne correspondent pas.",
    acctPwShow:"Afficher le mot de passe", acctPwHide:"Masquer le mot de passe",
    acctEmailPh:"Adresse e-mail", acctPwPh:"Mot de passe", acctOutT:"Se déconnecter",
    acctHint:"Sans compte, vos données restent uniquement sur cet appareil.",
    acctHi:n=>"Connecté : "+n,
    acctWait:"<i class='bi bi-arrow-repeat'></i> Synchronisation…",
    acctSynced:"<i class='bi bi-check-lg'></i> Synchronisé à ",
    acctSyncErr:"<i class='bi bi-exclamation-triangle-fill'></i> Échec de synchronisation",
    acctLocalS:"<i class='bi bi-hard-drive'></i> Stockage local",
    acctErr:"Connexion impossible. Réessayez.",
    acctErrs:{
      "auth/email-already-in-use":"Cette adresse est déjà utilisée.",
      "auth/invalid-email":"Adresse e-mail invalide.",
      "auth/weak-password":"Mot de passe trop faible (6 caractères minimum).",
      "auth/user-not-found":"Aucun compte avec cette adresse.",
      "auth/wrong-password":"Mot de passe incorrect.",
      "auth/invalid-credential":"Identifiants incorrects.",
      "auth/invalid-login-credentials":"Identifiants incorrects.",
      "auth/too-many-requests":"Trop de tentatives, réessayez plus tard.",
      "auth/network-request-failed":"Réseau indisponible.",
      "auth/operation-not-allowed":"Connexion e-mail/mot de passe à activer dans Firebase."
    },
    acctEmailReq:"Renseignez l'adresse e-mail et le mot de passe.",
    acctInOk:"<i class='bi bi-check-lg'></i> Connexion réussie",
    acctUpOk:"<i class='bi bi-check2-circle'></i> Compte créé",
    acctOutOk:"<i class='bi bi-box-arrow-right'></i> Déconnecté",
    acctAskPull:"Récupérer les données du compte ? Vos données locales seront remplacées.",
    acctPullOk:"<i class='bi bi-cloud-download'></i> Données du compte chargées",
    acctOff:"Compte non configuré : renseignez firebase-config.js.",
    profAskDel:n=>"Supprimer le profil « "+n+" » ? Ses données seront perdues.",
    profFlashNew:n=>"<i class='bi bi-person-badge'></i> Profil « "+n+" » créé",
    profFlashRen:n=>"<i class='bi bi-person-badge'></i> Profil renommé « "+n+" »",
    profFlashDel:n=>"<i class='bi bi-person-badge'></i> Profil « "+n+" » supprimé",
    profSwitched:n=>"<i class='bi bi-person-badge'></i> Profil « "+n+" »",
    profErr:"<i class='bi bi-x-lg'></i> Opération impossible",
    cats:{all:"Toutes", none:"Autre", sante:"Santé", esprit:"Esprit",
          travail:"Travail", social:"Social", loisirs:"Loisirs"},
    hRemind:"Rappel quotidien", remOff:"Désactivé", remBtnOn:"Activer", remBtnOff:"Désactiver",
    remHintOff:"Recevez une alerte le soir si des habitudes restent à cocher.",
    remHintOn:t=>`Rappel tous les jours à ${t} (l'onglet doit rester ouvert).`,
    remDenied:"<i class='bi bi-x-lg'></i> Permission de notification refusée",
    remNoApi:"Notifications non prises en charge",
    remFlashOn:t=>"<i class='bi bi-bell-fill'></i> Rappel activé à "+t, remFlashOff:"<i class='bi bi-bell-slash-fill'></i> Rappel désactivé",
    notifTitle:"Mon espace — habitudes restantes",
    notifBody:(rest,done)=>`${rest} habitude${rest>1?'s':''} à cocher · ${done}/${NH} faites`,
    hSearch:"Recherche dans les notes",
    searchPh:"Rechercher dans toutes les notes…",
    searchNone:"Aucune note trouvée.",
    searchCount:n=>`${n} résultat${n>1?'s':''}`,
    searchHint:"La recherche porte sur tous les mois enregistrés.",
    searchMore:(a,b)=>`Seuls les ${a} premiers résultats sont affichés (${b} au total).`,
    heatTip:(d,c,p)=>`Jour ${d} : ${c}/${NH} habitudes (${p}%)`
  },
  ar:{
    title:"مساحتي", sub:"تتبّع العادات · 2026",
    hArea:"التقدّم اليومي (%)", hBar:"العادات المنجزة يومياً",
    hTrack:"التتبّع اليومي", hDonut:"التقدّم الشهري", hList:"عناصر اليوم",
    hToday:"اليوم", todayAll:"تمّ كل شيء",
    share:"مشاركة", updBar:"نسخة جديدة متاحة", updBtn:"إعادة التحميل",
    backupNag:"لا تنسَ تصدير نسختك الاحتياطية JSON — مرّ أسبوعٌ على آخر تصدير.",
    hStreak:"السلاسل <i class='bi bi-fire'></i>", hNotes:"ملاحظات اليوم", hHeat:"خريطة الشهر", hYear:"عرض السنة",
    hHabStats:"إحصائيات العادات",
    lgDone:"منجزة", lgMiss:"فاتت", lPct:"نسبة النجاح", lHab:"العادات",
    lgLine:"يومي", lgTrend:"اتجاه 7 أيام",
    done:"تم", half:"جزئي", miss:"فاتت", ttDay:"اليوم", unit:"عادات",
    sCur:"السلسلة الحالية", sBest:"أفضل سلسلة", sPerf:"أيام ناجحة",
    day:"اليوم", dayDone:"عادات",
    hint:"اضغط على أي مربع: <i class='bi bi-x-lg'></i> غير منجز <i class='bi bi-arrow-right'></i> <i class='bi bi-check-lg'></i> منجز <i class='bi bi-arrow-right'></i> <i class='bi bi-dash'></i> جزئي.",
    yearHint:"اضغط على أي يوم لفتحه في شهره.",
    moisData:"شهر محفوظ",
    hintStreak:`يُعتبر اليوم «ناجحاً» عند إنجاز ${THRESHOLD} عادات أو أكثر.`,
    ph:"اكتب ملاحظتك لليوم…", saved:"<i class='bi bi-check-lg'></i> تم الحفظ", clear:"<i class='bi bi-trash'></i> حذف",
    quick:["هدف اليوم","اللحظة الأجمل","الصعوبة","الامتنان"],
    notesCount:n=>`${n} ملاحظة`,
    viewM:"الشهر", viewS:"الأسبوع",
    predLbl:"التوقع لنهاية الشهر",
    predSub:(cur,days)=>`المتوسط الحالي ${cur}% · الاتجاه محسوب على ${days} يوماً منقضية.`,
    predDelta:(d)=>`${d>=0?'+':''}${d} نقطة`,
    heatLess:"أقل", heatMore:"أكثر",
    hXp:"المستوى والشارات", hRadar:"ملف العادات", hWeek:"الأداء حسب أيام الأسبوع",
    hCompare:"مقارنة الأشهر", hMgr:"عاداتي",
    lvl:["مبتدئ","متحمس","منتظم","مثابر","منظّم","لا يُقهر","أسطورة"],
    xpT:(v,max)=>`${v} / ${max} XP`, xpTotal:v=>`${v} XP إجمالي`,
    badges:n=>`${n} شارة`,
    add:"إضافة", phFr:"الاسم بالفرنسية", phAr:"الاسم بالعربية", phEn:"الاسم بالإنجليزية",
    del:"حذف", edit:"تعديل", mgrHint:"اسحب لإعادة الترتيب · <i class='bi bi-pencil'></i> للتسمية · <i class='bi bi-trash'></i> للحذف",
    addHint:"أضف عادتك الخاصة (مثال: مشي 30 دقيقة)",
    week:["اثن","ثلا","أرب","خمي","جمع","سبت","أحد"],
    bOk:"مفتوحة", bNo:"مقفلة",
    palette:"ألوان الواجهة",
    footer:"مساحتي",
    reset:"حذف كل البيانات (الشبكات والملاحظات والنقاط)؟",
    avg:"متوسط", dayUnit:" يوم", prevYear:"السنة السابقة", nextYear:"السنة التالية",
    imp:"استيراد", impAsk:"استعادة هذه النسخة الاحتياطية؟ ستُستبدل البيانات الحالية.",
    impOk:"<i class='bi bi-check-lg'></i> تمت الاستعادة", impErr:"<i class='bi bi-x-lg'></i> ملف غير صالح",
    goalAsk:"الهدف الأسبوعي (0 = بدون، 1 إلى 7) :", goalTip:"الهدف الأسبوعي",
    goalWeek:"هذا الأسبوع", goalFlash:g=>g?"<i class='bi bi-bullseye'></i> الهدف: "+g+" مرات/أسبوع":"<i class='bi bi-bullseye'></i> تم إلغاء الهدف",
    catTip:"الفئة (اضغط للتغيير)",
    filterEmpty:"لا توجد عادات في هذه الفئة.",
    hGoalCard:"هدف الشهر", goalRealL:"الفعلي", goalRegL:"الانتظام", goalTgtL:"الهدف",
    goalHint:"الانتظام = نسبة الأيام الناجحة (≥ حد اليوم). اضغط على الهدف لتغييره.",
    hProfiles:"الملفات الشخصية", profDefault:"الافتراضي",
    tbSuivi:"المتابعة", tbStats:"إحصائيات", tbNotes:"ملاحظات", tbReglages:"إعدادات",
    profHint:"كل ملف يحتفظ بعاداته وأشهره وملاحظاته الخاصة.",
    profNewT:"ملف جديد", profRenT:"إعادة تسمية الملف", profDelT:"حذف الملف",
    profAskNew:"اسم الملف الجديد :", profAskRen:"الاسم الجديد للملف :",
    dlgOk:"موافق", dlgCancel:"إلغاء",
    hAcct:"الحساب", acctLocal:"محلي", acctCloud:"متصل",
    acctModeIn:"تسجيل الدخول", acctModeUp:"إنشاء حساب",
    acctNamePh:"الاسم", acctNameReq:"أدخل اسمك لإنشاء الحساب.",
    acctPw2Ph:"تأكيد كلمة المرور", acctPwDiff:"كلمتا المرور غير متطابقتين.",
    acctPwShow:"إظهار كلمة المرور", acctPwHide:"إخفاء كلمة المرور",
    acctEmailPh:"البريد الإلكتروني", acctPwPh:"كلمة المرور", acctOutT:"تسجيل الخروج",
    acctHint:"بدون حساب، تبقى بياناتك على هذا الجهاز فقط.",
    acctHi:n=>"متصل: "+n,
    acctWait:"<i class='bi bi-arrow-repeat'></i> جارٍ المزامنة…",
    acctSynced:"<i class='bi bi-check-lg'></i> تمت المزامنة في ",
    acctSyncErr:"<i class='bi bi-exclamation-triangle-fill'></i> فشلت المزامنة",
    acctLocalS:"<i class='bi bi-hard-drive'></i> تخزين محلي",
    acctErr:"تعذّر تسجيل الدخول. أعد المحاولة.",
    acctErrs:{
      "auth/email-already-in-use":"هذا البريد مستخدم بالفعل.",
      "auth/invalid-email":"بريد إلكتروني غير صالح.",
      "auth/weak-password":"كلمة المرور ضعيفة (6 أحرف على الأقل).",
      "auth/user-not-found":"لا يوجد حساب بهذا البريد.",
      "auth/wrong-password":"كلمة المرور خاطئة.",
      "auth/invalid-credential":"بيانات الدخول غير صحيحة.",
      "auth/invalid-login-credentials":"بيانات الدخول غير صحيحة.",
      "auth/too-many-requests":"محاولات كثيرة، أعد المحاولة لاحقًا.",
      "auth/network-request-failed":"الشبكة غير متاحة.",
      "auth/operation-not-allowed":"فعّل تسجيل الدخول بالبريد/كلمة المرور في Firebase."
    },
    acctEmailReq:"أدخل البريد الإلكتروني وكلمة المرور.",
    acctInOk:"<i class='bi bi-check-lg'></i> تم تسجيل الدخول",
    acctUpOk:"<i class='bi bi-check2-circle'></i> تم إنشاء الحساب",
    acctOutOk:"<i class='bi bi-box-arrow-right'></i> تم تسجيل الخروج",
    acctAskPull:"استرجاع بيانات الحساب؟ ستُستبدل بياناتك المحلية.",
    acctPullOk:"<i class='bi bi-cloud-download'></i> تم تحميل بيانات الحساب",
    acctOff:"الحساب غير مهيّأ: أكمل firebase-config.js.",
    profAskDel:n=>"حذف الملف « "+n+" »؟ ستُفقد بياناته.",
    profFlashNew:n=>"<i class='bi bi-person-badge'></i> تم إنشاء الملف « "+n+" »",
    profFlashRen:n=>"<i class='bi bi-person-badge'></i> أُعيدت تسمية الملف إلى « "+n+" »",
    profFlashDel:n=>"<i class='bi bi-person-badge'></i> حُذف الملف « "+n+" »",
    profSwitched:n=>"<i class='bi bi-person-badge'></i> الملف « "+n+" »",
    profErr:"<i class='bi bi-x-lg'></i> عملية غير ممكنة",
    cats:{all:"الكل", none:"أخرى", sante:"صحة", esprit:"عقل", travail:"عمل",
          social:"اجتماعي", loisirs:"ترفيه"},
    hRemind:"التذكير اليومي", remOff:"معطّل", remBtnOn:"تفعيل", remBtnOff:"إيقاف",
    remHintOff:"استقبل تنبيهاً مساءً إذا بقيت عادات غير منجزة.",
    remHintOn:t=>`تذكير يومي في ${t} (يجب بقاء التبويب مفتوحاً).`,
    remDenied:"<i class='bi bi-x-lg'></i> رُفضت إذن الإشعارات",
    remNoApi:"الإشعارات غير مدعومة",
    remFlashOn:t=>"<i class='bi bi-bell-fill'></i> تم تفعيل التذكير في "+t, remFlashOff:"<i class='bi bi-bell-slash-fill'></i> تم إيقاف التذكير",
    notifTitle:"مساحتي — عادات متبقية",
    notifBody:(rest,done)=>`${rest} عادة متبقية · ${done}/${NH} منجزة`,
    hSearch:"البحث في الملاحظات",
    searchPh:"ابحث في كل الملاحظات…",
    searchNone:"لا توجد ملاحظات.",
    searchCount:n=>`${n} نتيجة`,
    searchHint:"البحث يشمل كل الأشهر المحفوظة.",
    searchMore:(a,b)=>`تُعرض أول ${a} نتيجة فقط (${b} إجمالاً).`,
    heatTip:(d,c,p)=>`اليوم ${d} : ${c}/${NH} عادات (${p}%)`
  },
  en:{
    title:"My space", sub:"Habit tracker · 2026",
    hArea:"Daily progress (%)", hBar:"Habits completed per day",
    hTrack:"Daily tracker", hDonut:"Monthly progress", hList:"Items of the day",
    hToday:"Today", todayAll:"All checked",
    share:"Share", updBar:"New version available", updBtn:"Reload",
    backupNag:"Remember to export your JSON backup — it's been over a week.",
    hStreak:"Streaks <i class='bi bi-fire'></i>", hNotes:"Notes of the day", hHeat:"Monthly heatmap", hYear:"Year view",
    hHabStats:"Stats per habit",
    lgDone:"Completed", lgMiss:"Missed", lPct:"Success rate", lHab:"Habits",
    lgLine:"Daily", lgTrend:"7-day trend",
    done:"Done", half:"Partial", miss:"Missed", ttDay:"Day", unit:"habits",
    sCur:"Current streak", sBest:"Best streak", sPerf:"Successful days",
    day:"Day", dayDone:"habits",
    hint:"Click a box: <i class='bi bi-x-lg'></i> not done <i class='bi bi-arrow-right'></i> <i class='bi bi-check-lg'></i> done <i class='bi bi-arrow-right'></i> <i class='bi bi-dash'></i> partial.",
    yearHint:"Click any day to open it in its month.",
    moisData:"months saved",
    hintStreak:`A day counts as “successful” when ${THRESHOLD} habits or more are checked.`,
    ph:"Write your note for the day…", saved:"<i class='bi bi-check-lg'></i> Saved", clear:"<i class='bi bi-trash'></i> Clear",
    quick:["Goal of the day","Highlight","Difficulty","Gratitude"],
    notesCount:n=>`${n} note${n>1?'s':''}`,
    viewM:"Month", viewS:"Week",
    predLbl:"End-of-month projection",
    predSub:(cur,days)=>`Current average ${cur}% · trend measured over ${days} elapsed days.`,
    predDelta:(d)=>`${d>=0?'+':''}${d} pts`,
    heatLess:"Less", heatMore:"More",
    hXp:"Level & badges", hRadar:"Habit profile", hWeek:"Performance by weekday",
    hCompare:"Month comparison", hMgr:"My habits",
    lvl:["Beginner","Motivated","Regular","Devoted","Disciplined","Unshakable","Legend"],
    xpT:(v,max)=>`${v} / ${max} XP`, xpTotal:v=>`${v} XP total`,
    badges:n=>`${n} badge${n>1?'s':''}`,
    add:"Add", phFr:"Name in French", phAr:"Name in Arabic", phEn:"Name in English",
    del:"Delete", edit:"Rename", mgrHint:"Drag a row to reorder · <i class='bi bi-pencil'></i> to rename · <i class='bi bi-trash'></i> to delete",
    addHint:"Add your own habit (e.g. Walk 30 min)",
    week:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],
    bOk:"Unlocked", bNo:"Locked",
    palette:"Colour palette",
    footer:"My space",
    reset:"Delete all data (grids, notes, XP)?",
    avg:"average", dayUnit:" d", prevYear:"Previous year", nextYear:"Next year",
    imp:"Import", impAsk:"Restore this backup? Current data will be replaced.",
    impOk:"<i class='bi bi-check-lg'></i> Backup restored", impErr:"<i class='bi bi-x-lg'></i> Invalid backup file",
    goalAsk:"Weekly goal (0 = none, 1 to 7):", goalTip:"Weekly goal",
    goalWeek:"this week", goalFlash:g=>g?"<i class='bi bi-bullseye'></i> Goal: "+g+"× / week":"<i class='bi bi-bullseye'></i> Goal off",
    catTip:"Category (click to change)",
    filterEmpty:"No habit in this category.",
    hGoalCard:"Monthly target", goalRealL:"Actual", goalRegL:"Consistency", goalTgtL:"Target",
    goalHint:"Consistency = share of successful days (≥ daily threshold). Click the target to change it.",
    hProfiles:"Profiles", profDefault:"Default",
    tbSuivi:"Track", tbStats:"Stats", tbNotes:"Notes", tbReglages:"Settings",
    profHint:"Each profile keeps its own habits, months and notes.",
    profNewT:"New profile", profRenT:"Rename profile", profDelT:"Delete profile",
    profAskNew:"New profile name:", profAskRen:"New profile name:",
    dlgOk:"OK", dlgCancel:"Cancel",
    hAcct:"Account", acctLocal:"Local", acctCloud:"Signed in",
    acctModeIn:"Sign in", acctModeUp:"Create account",
    acctNamePh:"Full name", acctNameReq:"Enter your name to create the account.",
    acctPw2Ph:"Confirm password", acctPwDiff:"The two passwords do not match.",
    acctPwShow:"Show password", acctPwHide:"Hide password",
    acctEmailPh:"Email address", acctPwPh:"Password", acctOutT:"Sign out",
    acctHint:"Without an account, your data stays on this device only.",
    acctHi:n=>"Signed in: "+n,
    acctWait:"<i class='bi bi-arrow-repeat'></i> Syncing…",
    acctSynced:"<i class='bi bi-check-lg'></i> Synced at ",
    acctSyncErr:"<i class='bi bi-exclamation-triangle-fill'></i> Sync failed",
    acctLocalS:"<i class='bi bi-hard-drive'></i> Local storage",
    acctErr:"Sign-in failed. Try again.",
    acctErrs:{
      "auth/email-already-in-use":"This address is already in use.",
      "auth/invalid-email":"Invalid email address.",
      "auth/weak-password":"Password too weak (6 characters minimum).",
      "auth/user-not-found":"No account with this address.",
      "auth/wrong-password":"Wrong password.",
      "auth/invalid-credential":"Wrong credentials.",
      "auth/invalid-login-credentials":"Wrong credentials.",
      "auth/too-many-requests":"Too many attempts, try again later.",
      "auth/network-request-failed":"Network unavailable.",
      "auth/operation-not-allowed":"Enable email/password sign-in in Firebase."
    },
    acctEmailReq:"Enter your email address and password.",
    acctInOk:"<i class='bi bi-check-lg'></i> Signed in",
    acctUpOk:"<i class='bi bi-check2-circle'></i> Account created",
    acctOutOk:"<i class='bi bi-box-arrow-right'></i> Signed out",
    acctAskPull:"Load the account data? Your local data will be replaced.",
    acctPullOk:"<i class='bi bi-cloud-download'></i> Account data loaded",
    acctOff:"Account not configured: fill in firebase-config.js.",
    profAskDel:n=>"Delete the profile “"+n+"”? Its data will be lost.",
    profFlashNew:n=>"<i class='bi bi-person-badge'></i> Profile “"+n+"” created",
    profFlashRen:n=>"<i class='bi bi-person-badge'></i> Profile renamed “"+n+"”",
    profFlashDel:n=>"<i class='bi bi-person-badge'></i> Profile “"+n+"” deleted",
    profSwitched:n=>"<i class='bi bi-person-badge'></i> Profile “"+n+"”",
    profErr:"<i class='bi bi-x-lg'></i> Operation not possible",
    cats:{all:"All", none:"Other", sante:"Health", esprit:"Mind", travail:"Work",
          social:"Social", loisirs:"Leisure"},
    hRemind:"Daily reminder", remOff:"Off", remBtnOn:"Enable", remBtnOff:"Disable",
    remHintOff:"Get an alert in the evening if habits are still unchecked.",
    remHintOn:t=>`Reminder every day at ${t} (this tab must stay open).`,
    remDenied:"<i class='bi bi-x-lg'></i> Notification permission denied",
    remNoApi:"Notifications not supported",
    remFlashOn:t=>"<i class='bi bi-bell-fill'></i> Reminder set for "+t, remFlashOff:"<i class='bi bi-bell-slash-fill'></i> Reminder off",
    notifTitle:"My space — habits left",
    notifBody:(rest,done)=>`${rest} habit${rest>1?'s':''} left · ${done}/${NH} done`,
    hSearch:"Search notes",
    searchPh:"Search all notes…",
    searchNone:"No notes found.",
    searchCount:n=>`${n} result${n>1?'s':''}`,
    searchHint:"Search covers every saved month.",
    searchMore:(a,b)=>`Only the first ${a} results are shown (${b} total).`,
    heatTip:(d,c,p)=>`Day ${d}: ${c}/${NH} habits (${p}%)`
  }
};
const cur=()=>T[LANG];
const M=()=>makeMonth(state.month);
const D=()=>state.data[state.month];
const DAYS=()=>M().days;
const G=()=>D().grid;
const perDay=()=>Array.from({length:DAYS()},(_,d)=>G().reduce((s,r)=>s+val(r[d]),0));
const pctOf=n=>Math.round(n/NH*100);
function weekDays(){
  const d=D().day, n=DAYS();
  const s=Math.max(0,Math.min(d-3,n-7));
  return Array.from({length:7},(_,i)=>s+i);
}

/* ================= XP · NIVEAUX · BADGES ================= */
const XP_PER=500;
/* grille d'un mois SANS le créer (le graphique de comparaison
   consulte des mois qui peuvent ne pas exister encore) */
const monthGrid=k=>{
  const d=state.data[k];
  if(d&&Array.isArray(d.grid)) return d.grid;
  const days=makeMonth(k).days;
  return Array.from({length:NH},()=>new Array(days).fill(false));
};
const allDone=()=>loadedMonths().reduce((s,m)=>s+monthGrid(m.key).flat().reduce((t,v)=>t+val(v),0),0);
const allNotes=()=>loadedMonths().reduce((s,m)=>s+Object.values(ensureMonth(m.key).notes).filter(v=>v&&v.trim()).length,0);
function bestStreakAll(){
  let best=0;
  loadedMonths().forEach(m=>{
    const pd=Array.from({length:m.days},(_,d)=>monthGrid(m.key).reduce((s,r)=>s+val(r[d]),0));
    let run=0;
    pd.forEach(n=>{ run = n>=THRESHOLD ? run+1 : 0; best=Math.max(best,run); });
  });
  return best;
}
const perfectDay=()=>loadedMonths().some(m=>Array.from({length:m.days},(_,d)=>
  monthGrid(m.key).reduce((s,r)=>s+val(r[d]),0)).some(n=>n>=NH));
const anyMonthAt=p=>loadedMonths().some(m=>{
  const g=monthGrid(m.key), tot=NH*m.days;
  return tot? g.flat().reduce((s,v)=>s+val(v),0)/tot*100>=p : false;
});
function levelInfo(){
  const xp=allDone()*10+(state.xpBonus||0);
  const lvl=Math.floor(xp/XP_PER)+1;
  const inLvl=xp%XP_PER;
  const names=T[LANG].lvl;
  return {xp, lvl, inLvl, pct:inLvl/XP_PER*100,
          name:names[Math.min(lvl-1,names.length-1)]};
}
function badgeList(){
  const li=levelInfo();
  return [
    {i:"bi-rocket-takeoff-fill", fr:"Premier pas",   ar:"الخطوة الأولى",  en:"First step",      t:()=>allDone()>=1},
    {i:"bi-fire", fr:"Série de 7",    ar:"سلسلة 7 أيام",   en:"7-day streak",    t:()=>bestStreakAll()>=7},
    {i:"bi-gem", fr:"Série de 14",   ar:"سلسلة 14 يوماً", en:"14-day streak",   t:()=>bestStreakAll()>=14},
    {i:"bi-award", fr:"Jour parfait",  ar:"يوم مثالي",       en:"Perfect day",     t:()=>perfectDay()},
    {i:"bi-pencil-square", fr:"Plume active",  ar:"قلم نشط",         en:"Active pen",      t:()=>allNotes()>=5},
    {i:"bi-bullseye", fr:"Régulier",      ar:"منتظم",           en:"Consistent",      t:()=>anyMonthAt(60)},
    {i:"bi-hand-thumbs-up-fill", fr:"500 vérifications", ar:"500 تحديد",   en:"500 checkmarks",  t:()=>allDone()>=500},
    {i:"bi-trophy-fill", fr:"Légende",       ar:"أسطورة",          en:"Legend",          t:()=>li.lvl>=5}
  ];
}
/* libellé d'un badge dans la langue courante */
const bl=b=>LANG==="ar"?b.ar:(b.en||b.fr);
function renderXp(){
  const li=levelInfo();
  const set=(id,v)=>{const e=document.getElementById(id); if(e)e.innerHTML=v};
  set("lvlNum",li.lvl); set("lvlName",li.name);
  set("xpTxt",T[LANG].xpT(li.inLvl,XP_PER)); set("xpTotal",T[LANG].xpTotal(li.xp));
  const f=document.getElementById("xpFill"); if(f) f.style.width=li.pct+"%";
  const list=badgeList(), got=list.filter(b=>b.t()).length;
  set("badgeCount",T[LANG].badges(got));
  const box=document.getElementById("badges");
  if(box) box.innerHTML=list.map(b=>{
    const on=b.t();
    return `<div class="badge ${on?'on':''}" title="${bl(b)} — ${on?T[LANG].bOk:T[LANG].bNo}">
      <span class="bi ${b.i}"></span><span class="bl">${bl(b)}</span></div>`;
  }).join("");
}

/* ================= CRUD HABITUDES ================= */
function addHabit(fr,ar,en){
  fr=(fr||"").trim(); ar=(ar||"").trim(); en=(en||"").trim();
  const base=fr||ar||en;
  if(!base) return false;
  state.habits.push({id:"h"+Date.now().toString(36)+Math.floor(Math.random()*99),
                     fr:fr||base, ar:ar||base, en:en||base, goal:0, cat:""});
  MONTHS_KEYS().forEach(k=>state.data[k].grid.push(new Array(makeMonth(k).days).fill(false)));
  syncHabits(); save(); render(); return true;
}
function removeHabit(i){
  if(state.habits.length<=2) return;
  state.habits.splice(i,1);
  MONTHS_KEYS().forEach(k=>state.data[k].grid.splice(i,1));
  syncHabits(); save(); render();
}
function renameHabit(i,fr,ar,en){
  fr=(fr||"").trim(); ar=(ar||"").trim(); en=(en||"").trim();
  const base=fr||ar||en;
  if(!base) return;
  state.habits[i].fr=fr||base; state.habits[i].ar=ar||base; state.habits[i].en=en||base;
  syncHabits(); save(); render();
}
function moveHabit(from,to){
  if(from===to||from<0||to<0||from>=NH||to>=NH) return;
  const [h]=state.habits.splice(from,1); state.habits.splice(to,0,h);
  MONTHS_KEYS().forEach(k=>{const g=state.data[k].grid;const [r]=g.splice(from,1);g.splice(to,0,r);});
  syncHabits(); save(); render();
}
let dragFrom=-1;
function renderHabitMgr(){
  const ul=document.getElementById("habitMgr"); if(!ul) return;
  ul.innerHTML=HABITS[LANG].map((n,i)=>{
    const h=state.habits[i];
    const sub=["fr","ar","en"].filter(k=>k!==LANG && h[k] && h[k]!==n).map(k=>h[k]).join(" · ");
    const goal=h.goal?`<span class="mgr-goal" title="${esc(cur().goalTip)}"><i class='bi bi-bullseye'></i> ${h.goal}</span>`:"";
    const cat=h.cat?`<span class="mgr-cat">${esc(cur().cats[h.cat]||"")}</span>`:"";
    return `<li draggable="true" data-i="${i}">
      <span class="grip" title="drag"><i class='bi bi-grip-vertical'></i></span>
      <span class="hm-name"><b>${esc(n)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span>
      ${goal}${cat}
      <span class="hm-act">
        <button class="mini-btn" data-act="cat" data-i="${i}" title="${esc(cur().catTip)}"><i class='bi bi-tag'></i></button>
        <button class="mini-btn" data-act="goal" data-i="${i}" title="${esc(cur().goalTip)}"><i class='bi bi-bullseye'></i></button>
        <button class="mini-btn" data-act="edit" data-i="${i}" title="${cur().edit}"><i class='bi bi-pencil'></i></button>
        <button class="mini-btn" data-act="del" data-i="${i}" title="${cur().del}"><i class='bi bi-trash'></i></button>
      </span></li>`;
  }).join("");
}
function dateOf(key,dayIdx){
  const [y,m]=key.split("-").map(Number);
  return new Date(y,m-1,dayIdx+1);
}

/* ================= GRAPHIQUES ================= */
function smooth(vals,win=7){
  return vals.map((_,i)=>{
    const a=Math.max(0,i-win+1), s=vals.slice(a,i+1);
    return s.reduce((x,y)=>x+y,0)/s.length;
  });
}
/* graduations d'axe adaptées au nombre d'habitudes */
function ticks(max){
  const step=Math.max(1,Math.ceil(max/4)), t=[];
  for(let v=0;v<=max;v+=step) t.push(v);
  return t;
}
function areaChart(){
  const days=DAYS();
  const W=640,H=220,PT=14,PB=26,PL=34,PR=8;
  const iw=W-PL-PR, ih=H-PT-PB;
  const prog=perDay().map(pctOf);
  const trend=smooth(prog);
  const x=i=>PL+i*(iw/(days-1));
  const y=v=>PT+ih-(v/100)*ih;
  const defs=`<defs>
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" class="stop-a1"/><stop offset="1" class="stop-a2"/>
    </linearGradient>
  </defs>`;
  let s=defs;
  [0,20,40,60,80,100].forEach(v=>{
    s+=`<line class="c-grid" x1="${PL}" y1="${y(v)}" x2="${W-PR}" y2="${y(v)}"/>`;
    s+=`<text class="c-axis" x="${PL-8}" y="${y(v)+4}" font-size="10" text-anchor="end">${v}</text>`;
  });
  const line=prog.map((v,i)=>`${x(i)},${y(v)}`).join(" L ");
  s+=`<path class="c-area" d="M ${x(0)},${y(prog[0])} L ${line} L ${x(days-1)},${PT+ih} L ${x(0)},${PT+ih} Z"/>`;
  s+=`<path class="c-line" d="M ${line}"/>`;
  s+=`<path class="c-trend" d="M ${trend.map((v,i)=>`${x(i)},${y(v)}`).join(" L ")}"/>`;
  prog.forEach((v,i)=>{
    s+=`<circle class="c-dot" cx="${x(i)}" cy="${y(v)}" r="3"><title>${cur().ttDay} ${i+1} — ${v}%</title></circle>`;
  });
  for(let i=0;i<days;i+=(days>30?5:4))
    s+=`<text class="c-axis" x="${x(i)}" y="${H-8}" font-size="10" text-anchor="middle">${i+1}</text>`;
  s+=`<line class="c-base" x1="${PL}" y1="${PT+ih}" x2="${W-PR}" y2="${PT+ih}"/>`;
  document.getElementById("areaChart").innerHTML=s;
}
function barChart(){
  const days=DAYS();
  const W=640,H=180,PT=12,PB=26,PL=28,PR=8;
  const iw=W-PL-PR, ih=H-PT-PB, max=Math.max(NH,1), bw=iw/days;
  const pd=perDay();
  const defs=`<defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" class="stop-b1"/><stop offset="1" class="stop-b2"/>
    </linearGradient></defs>`;
  let s=defs;
  ticks(max).forEach(v=>{
    const yy=PT+ih-(v/max)*ih;
    s+=`<line class="c-grid" x1="${PL}" y1="${yy}" x2="${W-PR}" y2="${yy}"/>`;
    s+=`<text class="c-axis" x="${PL-7}" y="${yy+4}" font-size="10" text-anchor="end">${v}</text>`;
  });
  pd.forEach((v,i)=>{
    const h=(v/max)*ih, xx=PL+i*bw+bw*0.18, w=bw*0.64;
    s+=`<rect class="c-bar" x="${xx}" y="${PT+ih-h}" width="${w}" height="${h}" rx="2"><title>${cur().ttDay} ${i+1} — ${v} ${cur().unit}</title></rect>`;
  });
  for(let i=0;i<days;i+=(days>30?5:4))
    s+=`<text class="c-axis" x="${PL+i*bw+bw/2}" y="${H-8}" font-size="10" text-anchor="middle">${i+1}</text>`;
  document.getElementById("barChart").innerHTML=s;
}
function donut(){
  const days=DAYS(), total=NH*days;
  const raw=G().flat().reduce((s,v)=>s+val(v),0);
  const done=Math.round(raw);
  const pct=Math.round(raw/total*100);
  const R=76,C=100,sw=26,circ=2*Math.PI*R,filled=circ*raw/total;
  document.getElementById("donut").innerHTML=`
    <defs><linearGradient id="donutGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" class="stop-d1"/><stop offset="1" class="stop-d2"/>
    </linearGradient></defs>
    <circle class="d-track" cx="${C}" cy="${C}" r="${R}" fill="none" stroke-width="${sw}"/>
    <circle class="d-fill" cx="${C}" cy="${C}" r="${R}" fill="none" stroke-width="${sw}"
      stroke-dasharray="${filled} ${circ-filled}" stroke-linecap="round" transform="rotate(-90 ${C} ${C})"/>
    <text class="c-donut" x="${C}" y="${C+11}" text-anchor="middle" font-size="34" font-weight="700">${pct}%</text>`;
  document.getElementById("vDone").textContent=done;
  document.getElementById("vMiss").textContent=total-done;
  document.getElementById("vPct").textContent=pct+"%";
}

/* ================= OBJECTIF DU MOIS (réel + régularité) ================= */
function monthPct(){
  const total=NH*DAYS();
  return total? G().flat().reduce((s,v)=>s+val(v),0)/total*100 : 0;
}
function goalCard(){
  const days=DAYS();
  const real=monthPct();
  const pd=perDay();
  const reg=days? pd.filter(n=>n>=THRESHOLD).length/days*100 : 0;
  const target=state.goalPct;
  const gap=Math.round(real)-target;
  const set=(id,v)=>{const e=document.getElementById(id); if(e)e.innerHTML=v};
  set("goalRealV", Math.round(real)+"%");
  set("goalRegV", Math.round(reg)+"%");
  const st=document.getElementById("goalState");
  if(st){
    st.innerHTML=(gap>=0?"<i class='bi bi-check-lg'></i> +":"<i class='bi bi-x-lg'></i> ")+gap+" pts";
    st.classList.toggle("ok",gap>=0);
    st.classList.toggle("ko",gap<0);
  }
  const fill=document.getElementById("goalFill");
  if(fill) fill.style.width=Math.max(0,Math.min(100,real)).toFixed(1)+"%";
  const mark=document.getElementById("goalMark");
  if(mark) mark.style.left=target+"%";
  const inp=document.getElementById("goalPctIn");
  if(inp&&document.activeElement!==inp) inp.value=target;
  const hint=document.getElementById("goalHintTxt");
  if(hint) hint.textContent=cur().goalHint;
  const lbl=document.getElementById("hGoalCard");
  if(lbl) lbl.textContent=cur().hGoalCard;
}
document.getElementById("goalPctIn").addEventListener("change",e=>{
  let v=Math.round(Number(e.target.value));
  if(!Number.isFinite(v)) v=75;
  state.goalPct=Math.max(0,Math.min(100,v));
  save(); goalCard();
});

/* ================= RADAR ================= */
function radarChart(){
  const n=NH, days=DAYS();
  const vals=HABITS[LANG].map((_,i)=>days?Math.round(G()[i].reduce((s,v)=>s+val(v),0)/days*100):0);
  const W=330,H=280,cx=165,cy=132,R=92;
  const pt=(idx,r)=>{const a=-Math.PI/2+idx*2*Math.PI/n;return [cx+Math.cos(a)*r,cy+Math.sin(a)*r];};
  let s=`<defs><radialGradient id="radGrad">
      <stop offset="0" class="stop-d1" stop-opacity=".55"/>
      <stop offset="1" class="stop-d2" stop-opacity=".22"/></radialGradient></defs>`;
  [.25,.5,.75,1].forEach(f=>{
    s+=`<polygon class="rad-ring" points="${Array.from({length:n},(_,i)=>pt(i,R*f).map(v=>v.toFixed(1)).join(",")).join(" ")}"/>`;
  });
  for(let i=0;i<n;i++){
    const [x2,y2]=pt(i,R);
    s+=`<line class="rad-spoke" x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }
  const poly=vals.map((v,i)=>pt(i,Math.max(6,R*v/100)).map(x=>x.toFixed(1)).join(",")).join(" ");
  s+=`<polygon class="rad-fill" points="${poly}"/>`;
  s+=`<polygon class="rad-line" points="${poly}"/>`;
  vals.forEach((v,i)=>{
    const [x,y]=pt(i,Math.max(6,R*v/100));
    s+=`<circle class="c-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"><title>${esc(HABITS[LANG][i])} — ${v}%</title></circle>`;
    const a=-Math.PI/2+i*2*Math.PI/n;
    const [lx,ly]=pt(i,R+20);
    const anchor=Math.cos(a)>0.25?"start":(Math.cos(a)<-0.25?"end":"middle");
    let lab=HABITS[LANG][i];
    if(lab.length>13) lab=lab.slice(0,12)+"…";
    s+=`<text class="c-axis rad-lbl" x="${lx.toFixed(1)}" y="${(ly+3).toFixed(1)}" text-anchor="${anchor}" font-size="10">${esc(lab)}</text>`;
    s+=`<text class="rad-val" x="${lx.toFixed(1)}" y="${(ly+15).toFixed(1)}" text-anchor="${anchor}" font-size="10">${v}%</text>`;
  });
  document.getElementById("radar").innerHTML=s;
}

/* ================= JOURS DE LA SEMAINE ================= */
function weekChart(){
  const days=DAYS(), pd=perDay();
  const sum=Array(7).fill(0), cnt=Array(7).fill(0);
  for(let d=0;d<days;d++){
    const wd=(dateOf(state.month,d).getDay()+6)%7;
    sum[wd]+=pd[d]/NH*100; cnt[wd]++;
  }
  const avg=sum.map((s,i)=>cnt[i]?Math.round(s/cnt[i]):0);
  const best=Math.max(...avg,1);
  document.getElementById("weekChart").innerHTML=avg.map((v,i)=>{
    const w=Math.round(v/best*100);
    return `<div class="wk-row ${v>=70?'good':(v<50?'bad':'')}">
      <span class="wk-l">${T[LANG].week[i]}</span>
      <span class="wk-track"><span class="wk-fill" style="width:${w}%"></span></span>
      <span class="wk-v">${v}%</span></div>`;
  }).join("");
}

/* ================= COMPARAISON DES MOIS ================= */
function compareChart(){
  const W=640,H=190,PT=12,PB=24,PL=30,PR=10;
  const iw=W-PL-PR, ih=H-PT-PB;
  const X=(i,days)=>PL+(days>1?i/(days-1):0)*iw;
  const Y=v=>PT+ih-(v/100)*ih;
  let s="";
  [0,25,50,75,100].forEach(v=>{
    s+=`<line class="c-grid" x1="${PL}" y1="${Y(v)}" x2="${W-PR}" y2="${Y(v)}"/>`;
    s+=`<text class="c-axis" x="${PL-6}" y="${Y(v)+4}" font-size="9" text-anchor="end">${v}</text>`;
  });
  /* mois comparés : précédent · courant · suivant (traverse les années) */
  const cmpKeys=[shiftKey(state.month,-1), state.month, shiftKey(state.month,1)];
  cmpKeys.forEach((k,mi)=>{
    const m=makeMonth(k);
    const g=monthGrid(k);
    const vals=Array.from({length:m.days},(_,d)=>Math.round(g.reduce((s,r)=>s+val(r[d]),0)/NH*100));
    const pts=vals.map((v,i)=>`${X(i,m.days).toFixed(1)},${Y(v).toFixed(1)}`).join(" L ");
    s+=`<path class="cmp cmp-${mi+1}" d="M ${pts}"><title>${m.label[LANG]}</title></path>`;
    const last=vals[vals.length-1];
    s+=`<circle class="cmp-dot cmp-dot-${mi+1}" cx="${X(m.days-1,m.days).toFixed(1)}" cy="${Y(last).toFixed(1)}" r="3.5"><title>${m.label[LANG]} — ${last}%</title></circle>`;
  });
  const maxDays=Math.max(...cmpKeys.map(k=>makeMonth(k).days));
  for(let d=0;d<maxDays;d+=5)
    s+=`<text class="c-axis" x="${X(d,maxDays).toFixed(1)}" y="${H-7}" font-size="9" text-anchor="middle">${d+1}</text>`;
  s+=`<line class="c-base" x1="${PL}" y1="${PT+ih}" x2="${W-PR}" y2="${PT+ih}"/>`;
  document.getElementById("compare").innerHTML=s;
  document.getElementById("cmpLegend").innerHTML=cmpKeys.map((k,mi)=>
    `<span class="cmp-lg lg-${mi+1}"><i></i>${makeMonth(k).label[LANG]}</span>`).join("");
}

/* ================= SÉRIES ================= */
function streaks(){
  const ok=perDay().map(n=>n>=THRESHOLD);
  let best=0,run=0,perf=0;
  ok.forEach(v=>{ if(v){run++;perf++;best=Math.max(best,run)} else run=0 });
  let cs=0; for(let i=ok.length-1;i>=0;i--){ if(ok[i])cs++; else break; }
  const u=cur().dayUnit;
  document.getElementById("sCur").innerHTML=cs+`<small>${u}</small>`;
  document.getElementById("sBest").innerHTML=best+`<small>${u}</small>`;
  document.getElementById("sPerf").textContent=perf;
}

/* ================= PRÉDICTION ================= */
function prediction(){
  const ys=perDay().map(pctOf), n=ys.length;
  const mx=(n-1)/2, my=ys.reduce((a,b)=>a+b,0)/n;
  let num=0,den=0;
  ys.forEach((v,i)=>{num+=(i-mx)*(v-my);den+=(i-mx)**2});
  const slope=den?num/den:0;
  const proj=Math.max(0,Math.min(100,my+slope*((n-1)-mx)));
  const delta=Math.round(proj-my);
  const el=document.getElementById("predVal");
  el.textContent=Math.round(proj)+"%";
  const d=document.getElementById("predDelta");
  d.textContent=cur().predDelta(delta);
  d.classList.toggle("neg",delta<0);
  document.getElementById("predLbl").textContent=cur().predLbl;
  document.getElementById("predSub").textContent=cur().predSub(Math.round(my),n);
}

/* ================= STATS PAR HABITUDE ================= */
const fmtHalf=v=>Number.isInteger(v)?String(v):String(Math.round(v*10)/10);
function habStats(){
  const days=DAYS(), g=G(), wk=weekDays();
  const rows=HABITS[LANG].map((n,i)=>{
    const c=g[i].reduce((s,v)=>s+val(v),0);
    const goal=state.habits[i]?normGoal(state.habits[i].goal):0;
    const w=goal?wk.reduce((s,d)=>s+(d<days?val(g[i][d]):0),0):0;
    return {n, p:Math.round(c/days*100), goal, w};
  }).sort((a,b)=>a.p-b.p);
  document.getElementById("habStats").innerHTML=rows.map(r=>`
    <div class="hab ${r.p<50?'low':''}">
      <span class="n">${esc(r.n)}</span>
      <span class="track"><span class="fill" style="width:${r.p}%"></span></span>
      <span class="p">${r.p}%</span>
      ${r.goal?`<span class="g ${r.w>=r.goal?'ok':''}" title="${esc(cur().goalTip)} — ${esc(cur().goalWeek)}"><i class='bi bi-bullseye'></i> ${fmtHalf(r.w)}/${r.goal}</span>`:""}
    </div>`).join("");
}

/* ================= HEATMAP ================= */
function heatmap(){
  const pd=perDay();
  document.getElementById("heat").innerHTML=pd.map((c,i)=>{
    const a=(0.10+0.90*c/NH).toFixed(2);
    return `<i style="background:rgba(79,70,229,${a})" title="${cur().heatTip(i+1,Math.round(c),pctOf(c))}"></i>`;
  }).join("");
  document.getElementById("heatAvg").textContent=Math.round(pd.reduce((a,b)=>a+b,0)/pd.length/NH*100)+"%";
  const c=(k,a)=>`<span class="sw" style="background:rgba(79,70,229,${a})"></span>`;
  document.getElementById("heatLegend").innerHTML=
    `<span class="lbl">${cur().heatLess}</span>${[0,2,4,6,8].map(k=>c(k,(0.10+0.90*k/NH).toFixed(2))).join("")}<span class="lbl">${cur().heatMore}</span>`;
}

/* ================= VUE ANNUELLE (12 mois × 31 jours) ================= */
function yearHeat(){
  const y=M().y;
  let html=`<div class="yrow head"><span class="yl"></span>`;
  for(let d=1;d<=31;d++) html+=`<span class="yc">${(d===1||d%5===0)?d:""}</span>`;
  html+=`</div>`;
  let done=0,total=0,months=0;
  MONTH_NAMES[LANG].forEach((nm,i)=>{
    const key=mKey(y,i+1), md=makeMonth(key), src=state.data[key];
    html+=`<div class="yrow"><span class="yl" title="${nm} ${y}">${nm}</span>`;
    for(let day=1;day<=31;day++){
      if(day>md.days){ html+=`<span class="yc gap"></span>`; continue; }
      if(!src){ html+=`<i class="yc none" data-m="${key}" title="${nm} ${y}"></i>`; continue; }
      const c=src.grid.reduce((s,r)=>s+val(r[day-1]),0);
      const a=(0.10+0.90*c/NH).toFixed(2);
      done+=c; total+=NH;
      html+=`<i class="yc" data-m="${key}" data-d="${day-1}" style="background:rgba(79,70,229,${a})" title="${nm} ${y} — ${cur().heatTip(day,Math.round(c),pctOf(c))}"></i>`;
    }
    if(src) months++;
    html+=`</div>`;
  });
  document.getElementById("yearHeat").innerHTML=html;
  document.getElementById("yearAvg").textContent= total? Math.round(done/total*100)+"%" : "—";
  const sw=a=>`<span class="sw" style="background:rgba(79,70,229,${a})"></span>`;
  document.getElementById("yearLegend").innerHTML=
    `<span class="lbl">${cur().heatLess}</span>${[0,2,4,6,8].map(k=>sw((0.10+0.90*k/NH).toFixed(2))).join("")}<span class="lbl">${cur().heatMore}</span>`;
  document.getElementById("yearAvg").title=months?`${months} ${cur().moisData}`:"";
}

/* ================= TRACKER ================= */
/* filtre par catégorie (au-dessus de la grille) */
function renderFilter(){
  const box=document.getElementById("catFilter"); if(!box) return;
  const counts={}; CATS.forEach(c=>counts[c]=0);
  let none=0;
  state.habits.forEach(h=>{ const c=normCat(h.cat); if(c) counts[c]++; else none++; });
  const chips=[{v:"all",label:cur().cats.all,n:state.habits.length}];
  CATS.forEach(c=>{ if(counts[c]) chips.push({v:c,label:cur().cats[c],n:counts[c]}); });
  if(none) chips.push({v:"",label:cur().cats.none,n:none});
  box.innerHTML=chips.map(c=>
    `<button class="catchip ${state.filter===c.v?'on':''}" data-c="${esc(c.v)}">${esc(c.label)}<i>${c.n}</i></button>`
  ).join("");
}
function visibleRows(){
  return HABITS[LANG].map((n,i)=>({n,i}))
    .filter(r=>state.filter==="all"||normCat(state.habits[r.i].cat)===state.filter);
}
function tracker(){
  const days=state.view==="week"?weekDays():Array.from({length:DAYS()},(_,i)=>i);
  const t=document.getElementById("tracker");
  const rows=visibleRows();
  let h="<thead><tr><th></th>";
  days.forEach(d=>h+=`<th>${d+1}</th>`);
  h+="</tr></thead><tbody>";
  if(!rows.length){
    h+=`<tr><td colspan="${days.length+1}" class="empty-cell">${cur().filterEmpty}</td></tr>`;
  }
  rows.forEach(({n,i})=>{
    h+=`<tr><th>${esc(n)}</th>`;
    days.forEach(d=>{
      const v=G()[i][d];
      h+=`<td><span class="cell ${isOn(v)?'on':(isHalf(v)?'half':'')}" data-h="${i}" data-d="${d}" title="${esc(n)} — ${cur().ttDay} ${d+1}"></span></td>`;
    });
    h+="</tr>";
  });
  t.innerHTML=h+"</tbody>";
  document.getElementById("vMonth").textContent=cur().viewM;
  document.getElementById("vWeek").textContent=cur().viewS;
  document.getElementById("vMonth").classList.toggle("on",state.view==="month");
  document.getElementById("vWeek").classList.toggle("on",state.view==="week");
}

/* ================= AUJOURD'HUI (cocher au doigt) ================= */
/* Une ligne par habitude : gros bouton à 3 états + barre d'avancement. */
function renderToday(){
  const ul=document.getElementById("todayList"); if(!ul) return;
  const d=D().day, g=G(), wk=weekDays(), days=DAYS();
  const rows=visibleRows();
  let done=0;
  ul.innerHTML=rows.map(({n,i})=>{
    const v=g[i][d];
    if(isOn(v)) done++;
    const h=state.habits[i]||{};
    const goal=normGoal(h.goal);
    const w=goal?wk.reduce((s,x)=>s+(x<days?val(g[i][x]):0),0):0;
    /* barre : progression hebdomadaire si objectif, sinon avancement du mois */
    const pct=goal?Math.min(100,w/goal*100)
                  :Math.min(100,g[i].reduce((s,x)=>s+val(x),0)/days*100);
    const cat=normCat(h.cat);
    const state_=isOn(v)?"on":(isHalf(v)?"half":"");
    const glyph=isOn(v)?"<i class='bi bi-check-lg'></i>":(isHalf(v)?"<i class='bi bi-dash'></i>":"<i class='bi bi-x-lg'></i>");
    return `<li class="today-row">
      <button type="button" class="today-btn ${state_}" data-h="${i}"
              aria-pressed="${isOn(v)||isHalf(v)}" aria-label="${esc(n)}">${glyph}</button>
      <span class="today-main">
        <span class="today-top">
          <span class="today-name">${esc(n)}</span>
          ${cat?`<span class="today-cat">${esc(cur().cats[cat]||cat)}</span>`:""}
          ${goal?`<span class="today-goal ${w>=goal?"ok":""}"><i class='bi bi-bullseye'></i> ${fmtHalf(w)}/${goal}</span>`:""}
        </span>
        <span class="today-bar"><i style="width:${pct.toFixed(0)}%"></i></span>
      </span>
    </li>`;
  }).join("");
  if(!rows.length) ul.innerHTML=`<li class="empty-cell">${esc(cur().filterEmpty)}</li>`;
  const c=document.getElementById("todayCount");
  if(c){
    const total=rows.length;
    c.textContent=`${fmtHalf(done)}/${total}`;
    c.title=total&&done>=total?cur().todayAll:"";
    c.classList.toggle("all",total>0&&done>=total);
  }
}

/* ================= NOTES ================= */
let saveTimer;
function renderNotes(){
  const d=D().day, pd=perDay();
  document.getElementById("dayName").textContent=`${cur().day} ${d+1}${LANG==="ar"?"":" / "+DAYS()}`;
  document.getElementById("dayState").textContent=`${fmtHalf(pd[d])}/${NH} ${cur().dayDone}`;
  const ta=document.getElementById("noteArea");
  ta.value=D().notes[d]||""; ta.placeholder=cur().ph;
  document.getElementById("savedMsg").innerHTML=cur().saved;
  document.getElementById("clearNote").innerHTML=cur().clear;
  document.getElementById("quick").innerHTML=cur().quick.map(q=>`<button class="chip" data-q="${q}">${q}</button>`).join("");
  const n=Object.values(D().notes).filter(v=>v&&v.trim()).length;
  document.getElementById("notesCount").textContent=cur().notesCount(n);
}
document.getElementById("noteArea").addEventListener("input",e=>{
  D().notes[D().day]=e.target.value; save();
  const n=Object.values(D().notes).filter(v=>v&&v.trim()).length;
  document.getElementById("notesCount").textContent=cur().notesCount(n);
  const m=document.getElementById("savedMsg"); m.classList.add("show"); clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>m.classList.remove("show"),1400);
});
document.getElementById("prevDay").onclick=()=>{const n=DAYS();D().day=(D().day+n-1)%n;save();renderNotes();dayList()};
document.getElementById("nextDay").onclick=()=>{D().day=(D().day+1)%DAYS();save();renderNotes();dayList()};
document.getElementById("clearNote").onclick=()=>{delete D().notes[D().day];save();renderNotes()};
document.getElementById("quick").addEventListener("click",e=>{
  const b=e.target.closest(".chip"); if(!b)return;
  const ta=document.getElementById("noteArea");
  const line=`• ${b.dataset.q} : `;
  ta.value=ta.value?ta.value.replace(/\s*$/,"")+"\n"+line:line;
  ta.focus(); ta.dispatchEvent(new Event("input"));
  ta.setSelectionRange(ta.value.length,ta.value.length);
});

/* ================= RECHERCHE DE NOTES ================= */
const normTxt=s=>String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
function excerpt(txt,qRaw){
  const i=txt.toLowerCase().indexOf(qRaw);
  const st=i<0?0:Math.max(0,i-30);
  const end=Math.min(txt.length,st+100);
  return esc((st>0?"…":"")+txt.slice(st,end).replace(/\s+/g," ").trim()+(end<txt.length?"…":""));
}
function searchNotes(q0){
  const qRaw=String(q0||"").trim().toLowerCase();
  const q=normTxt(qRaw);
  const box=document.getElementById("searchResults"),
        cnt=document.getElementById("searchCount"),
        hint=document.getElementById("searchHint");
  if(!q){ box.innerHTML=""; cnt.textContent="0"; hint.textContent=cur().searchHint; return []; }
  const out=[];
  loadedMonths().forEach(m=>{
    const md=state.data[m.key];
    if(!md||!md.notes) return;
    Object.keys(md.notes).forEach(dk=>{
      const txt=md.notes[dk]||"";
      if(!txt.trim()||!normTxt(txt).includes(q)) return;
      out.push({key:m.key, day:+dk, label:m.label[LANG], txt});
    });
  });
  out.sort((a,b)=> a.key===b.key ? a.day-b.day : (a.key<b.key?-1:1));
  cnt.textContent=cur().searchCount(out.length);
  box.innerHTML = out.length
    ? out.slice(0,40).map(r=>
        `<li class="sres" data-m="${r.key}" data-d="${r.day}">`+
        `<span class="sres-t">${esc(r.label)} · ${cur().day} ${r.day+1}</span>`+
        `<span class="sres-x">${excerpt(r.txt,qRaw)}</span></li>`).join("")
    : `<li class="sres-none">${cur().searchNone}</li>`;
  hint.textContent = out.length>40 ? cur().searchMore(40,out.length) : "";
  return out;
}
function renderSearch(){
  const inp=document.getElementById("noteSearch");
  searchNotes(inp?inp.value:"");
}

/* ================= LISTE ================= */
function dayList(){
  const d=D().day;
  document.getElementById("dayList").innerHTML=HABITS[LANG].map((n,i)=>{
    const v=G()[i][d];
    const cls=isOn(v)?'':(isHalf(v)?'half':'miss');
    const txt=isOn(v)?cur().done:(isHalf(v)?cur().half:cur().miss);
    return `<li><span>${esc(n)}</span><span class="tag ${cls}">${txt}</span></li>`;
  }).join("");
}

/* ================= ONGLETS MOIS ================= */
function monthTabs(){
  const y=M().y;
  const yearNav=`
    <span class="year-nav">
      <button class="tab year" data-y="-1" title="${cur().prevYear}">‹</button>
      <b class="year-lbl">${y}</b>
      <button class="tab year" data-y="1" title="${cur().nextYear}">›</button>
    </span>`;
  const tabs=MONTH_NAMES[LANG].map((nm,i)=>{
    const k=mKey(y,i+1);
    return `<button class="tab ${k===state.month?'active':''}" data-m="${k}">${nm}</button>`;
  }).join("");
  document.getElementById("monthTabs").innerHTML = yearNav + tabs
    + `<span class="spacer"></span><span class="mini" id="miniInfo"></span>`;
  const pd=perDay(), tot=Math.round(pd.reduce((a,b)=>a+b,0));
  document.getElementById("miniInfo").textContent=
    `${tot}/${NH*DAYS()} · ${cur().avg} ${Math.round(tot/DAYS())}/${NH}`;
}

/* ================= EXPORT ================= */
function download(name,content,type){
  const b=new Blob([content],{type});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(b); a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function exportData(){
  /* le profil actif est déjà dans les champs de haut niveau : on l'exclut de pdata */
  const pd={};
  Object.keys(state.pdata||{}).forEach(k=>{ if(k!==state.active) pd[k]=state.pdata[k]; });
  return {application:"Mon espace", version:2, mois:M().label[LANG], langue:LANG, habitudes:HABITS[LANG],
    jours:Array.from({length:DAYS()},(_,d)=>({
      jour:d+1,
      faites:Math.round(G().reduce((s,r)=>s+val(r[d]),0)),
      habitudes:HABITS[LANG].map((n,i)=>({nom:n, ok:isOn(G()[i][d]),
        etat:isOn(G()[i][d])?"fait":(isHalf(G()[i][d])?"partiel":"non")})),
      note:D().notes[d]||""
    })),
    /* copie complète : c'est elle que « Import » restaure */
    backup:{lang:state.lang, theme:state.theme, palette:state.palette, month:state.month,
            view:state.view, habits:state.habits, data:state.data,
            xpBonus:state.xpBonus, reminder:state.reminder||"",
            filter:state.filter, goalPct:state.goalPct, demoGone:state.demoGone,
            themeExplicit:state.themeExplicit,
            lastBackup:state.lastBackup, backupNag:state.backupNag,
            profiles:state.profiles, active:state.active, pdata:pd}};
}
/* ---- restauration d'une sauvegarde ---- */
function importBackup(obj){
  if(!obj||typeof obj!=="object") return false;
  const raw=obj.backup||obj;
  if(!validHabits(raw.habits)) return false;
  if(!raw.data||typeof raw.data!=="object") return false;
  if(!Object.keys(raw.data).some(isKey)) return false;
  const next=normalize(raw);
  if(!next.habits.length||!Object.keys(next.data).length) return false;
  state=next;
  LANG=state.lang;
  syncHabits();
  ensureMonth(state.month);
  save();
  applyTheme(); applyPalette(); applyLang();
  return true;
}
/* petit toast d'information */
let toastTimer;
function flash(msg){
  const t=document.getElementById("toast");
  if(!t) return;
  t.innerHTML=msg; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.remove("show"),2800);
}
/* ================= MODALES (remplace prompt / confirm / alert) ================= */
/* Une seule boîte partagée : saisie (prompt), confirmation (confirm) ou simple
   message (alert). Si son balisage est absent (DOM minimal, tests), on retombe
   sur les boîtes natives : l'appelant reçoit exactement la même réponse. */
let modalKind="prompt", modalCb=null, modalBack=null;
const modalCard=()=>document.querySelector("#modalOverlay .modal-card");
const modalVal=()=>modalKind==="alert"?true:modalKind==="prompt"?null:false;
function closeModal(v){
  const ov=document.getElementById("modalOverlay");
  if(ov) ov.hidden=true;
  const cb=modalCb, back=modalBack;
  modalCb=null; modalBack=null;
  if(back&&back.focus) try{back.focus();}catch(_){}
  if(cb) cb(v);
}
function dialog(o,cb){
  if(!modalCard()){ /* repli : boîtes natives du navigateur */
    if(o.type==="confirm") cb(window.confirm(o.msg));
    else if(o.type==="alert"){ window.alert(o.msg); cb(true); }
    else cb(window.prompt(o.msg,o.value||""));
    return;
  }
  modalKind=o.type||"prompt"; modalCb=cb; modalBack=document.activeElement||null;
  const isP=modalKind==="prompt";
  document.getElementById("modalMsg").textContent=o.msg||"";
  const inp=document.getElementById("modalInput");
  inp.hidden=!isP;
  if(isP) inp.value=o.value||"";
  document.getElementById("modalCancel").hidden=modalKind==="alert";
  document.getElementById("modalCancel").textContent=cur().dlgCancel;
  document.getElementById("modalOk").textContent=cur().dlgOk;
  document.getElementById("modalOverlay").hidden=false;
  if(isP){ inp.focus(); if(inp.select) inp.select(); }
  else document.getElementById("modalOk").focus();
}
/* câblage unique : les boutons vivent dans index.html */
document.getElementById("modalOk").onclick=()=>{
  closeModal(modalKind==="prompt"?document.getElementById("modalInput").value:true);
};
document.getElementById("modalCancel").onclick=()=>closeModal(modalVal());
document.getElementById("modalOverlay").addEventListener("click",e=>{
  if(e.target&&e.target.id==="modalOverlay") closeModal(modalVal());   /* clic sur le fond */
});
document.getElementById("modalInput").addEventListener("keydown",e=>{
  if(e.key==="Enter"){ e.preventDefault(); document.getElementById("modalOk").click(); }
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&modalCb) closeModal(modalVal());
});
/* ================= COMPTE (Firebase : connexion / synchronisation) ================= */
/* Tant que firebase-config.js est vide, tout est neutralisé : l'app reste
   exactement celle d'avant (données locales, aucun réseau). */
const fbEnabled=()=>typeof firebase!=="undefined"&&!!(window.FB_CONFIG&&FB_CONFIG.apiKey&&FB_CONFIG.projectId);
/* nom affiché : displayName (posé à la création du compte), sinon e-mail, sinon uid
   (function : héritage — appelable avant la déclaration) */
function fbWho(){ return fbUser?(fbUser.displayName||fbUser.email||fbUser.uid):""; }
function fbInit(){
  if(!fbEnabled()) return false;
  if(fbAuth) return true;
  try{
    firebase.initializeApp(FB_CONFIG);
    fbAuth=firebase.auth();
    fbDb=firebase.firestore();
    try{ fbDb.enablePersistence({synchronizeTabs:true}).catch(()=>{}); }catch(_){}   /* mode hors ligne */
    fbAuth.onAuthStateChanged(u=>{
      fbUser=u||null;
      if(!u) acctMode="in";                       /* toujours revenir au mode connexion */
      renderAccount();
      if(u) syncFirst(u); else syncStop();
    });
    return true;
  }catch(e){ return false; }
}
const syncPayload=()=>{ const p=exportData().backup; p.syncedAt=Date.now(); return p; };
const syncStrip=o=>{ const c=Object.assign({},o); delete c.syncedAt; return JSON.stringify(c); };
const syncDoc=()=>fbDb.collection("users").doc(fbUser.uid).collection("app").doc("state");
/* Firestore refuse les tableaux imbriqués (la grille en est un) : JSON textuel. */
const syncWrite=()=>({ json:JSON.stringify(syncPayload()), at:Date.now() });
const syncRead=d=>{ try{ return d&&d.exists&&d.data().json?JSON.parse(d.data().json):null; }catch(_){ return null; } };
function syncPush(instant){
  if(!fbUser||!fbDb) return;
  clearTimeout(syncTimer); syncTimer=null;
  const write=()=>{
    setAcctSync(cur().acctWait);
    syncDoc().set(syncWrite()).then(()=>{
      setAcctSync(cur().acctSynced+new Date().toTimeString().slice(0,5));
    }).catch(()=>setAcctSync(cur().acctSyncErr));
  };
  if(instant) write();
  else syncTimer=setTimeout(()=>{ syncTimer=null; write(); },1500);   /* regroupe les écritures rapprochées */
}
function scheduleSync(){ if(fbUser) syncPush(false); }
function syncStop(){ clearTimeout(syncTimer); syncTimer=null; }
function syncFirst(u){
  syncDoc().get().then(d=>{
    const cloud=syncRead(d);
    if(!cloud){ syncPush(true); return; }                       /* compte neuf : on envoie le local */
    if(syncStrip(cloud)===syncStrip(syncPayload())){ setAcctSync(cur().acctSynced+new Date().toTimeString().slice(0,5)); return; }
    dialog({type:"confirm",msg:cur().acctAskPull},ok=>{         /* les deux côtés ont des données */
      if(ok&&importBackup(cloud)) flash(cur().acctPullOk);
      else syncPush(true);
    });
  }).catch(()=>setAcctSync(cur().acctSyncErr));
}
function setAcctSync(html){ const e=document.getElementById("acctSync"); if(e) e.innerHTML=html; }
function showAcctErr(msg){
  const e=document.getElementById("acctErr");
  if(!e) return;
  e.innerHTML=msg||""; e.hidden=!msg;
}
/* champ mot de passe : bouton « oeil » pour afficher / masquer */
const EYE_ON='<i class="bi bi-eye"></i>', EYE_OFF='<i class="bi bi-eye-slash"></i>';
function pwSetVisible(inputId,btnId,show,c){
  const i=document.getElementById(inputId), b=document.getElementById(btnId);
  if(!i||!b) return;
  i.type=show?"text":"password";
  b.innerHTML=show?EYE_OFF:EYE_ON;
  const t=(c||cur())[show?"acctPwHide":"acctPwShow"];
  b.title=t; if(b.setAttribute) b.setAttribute("aria-label",t);
}
function pwBind(inputId,btnId){
  const b=document.getElementById(btnId);
  if(!b) return;
  b.onclick=()=>{ const i=document.getElementById(inputId); pwSetVisible(inputId,btnId,!(i&&i.type==="text")); };
}
pwBind("acctPw","acctEye");
pwBind("acctPw2","acctEye2");
function renderAccount(){
  const c=cur();
  /* bouton de l'en-tête : libellé + pastille d'état */
  const bt=document.getElementById("btnAcct"), bl=document.getElementById("btnAcctLbl");
  if(bt){ bt.classList.toggle("on",!!fbUser); bt.title=fbUser?c.acctHi(fbWho()):c.hAcct; }
  if(bl) bl.textContent=fbUser?c.acctCloud:c.hAcct;
  const out=document.getElementById("acctSignedOut"), inn=document.getElementById("acctSignedIn");
  const badge=document.getElementById("acctBadge");
  if(!out||!inn||!badge) return;
  const up=acctMode==="up";
  const mi=document.getElementById("acctModeIn"), mu=document.getElementById("acctModeUp");
  mi.textContent=c.acctModeIn; mu.textContent=c.acctModeUp;
  mi.classList.toggle("on",!up); mu.classList.toggle("on",up);
  document.getElementById("acctGo").textContent=up?c.acctModeUp:c.acctModeIn;
  /* nom + confirmation du mot de passe : à la création seulement */
  const nm=document.getElementById("acctName");
  if(nm){ nm.hidden=!up; nm.placeholder=c.acctNamePh; }
  document.getElementById("acctEmail").placeholder=c.acctEmailPh;
  const pw=document.getElementById("acctPw");
  pw.placeholder=c.acctPwPh; pw.autocomplete=up?"new-password":"current-password";
  const box2=document.getElementById("acctPw2Box");
  if(box2) box2.hidden=!up;
  const pw2=document.getElementById("acctPw2");
  if(pw2){ pw2.placeholder=c.acctPw2Ph; pw2.autocomplete="new-password"; }
  pwSetVisible("acctPw","acctEye",false,c);                 /* toujours masqué à l'ouverture */
  pwSetVisible("acctPw2","acctEye2",false,c);
  document.getElementById("acctOut").title=c.acctOutT;
  document.getElementById("acctHint").textContent=c.acctHint;
  document.getElementById("hAcct").textContent=c.hAcct;
  if(fbUser){
    out.hidden=true; inn.hidden=false;
    document.getElementById("acctWho").textContent=c.acctHi(fbWho());
    badge.textContent=c.acctCloud;
    if(!document.getElementById("acctSync").innerHTML) setAcctSync(c.acctLocalS);
  }else{
    out.hidden=false; inn.hidden=true;
    badge.textContent=c.acctLocal;
    showAcctErr("");
  }
}
function acctSubmit(){
  const c=cur();
  const nm=document.getElementById("acctName").value.trim();
  const em=document.getElementById("acctEmail").value.trim();
  const pw=document.getElementById("acctPw").value;
  showAcctErr("");
  const up=acctMode==="up";
  if(up&&!nm){ showAcctErr(c.acctNameReq); return; }        /* nom obligatoire à la création */
  if(!em||!pw){ showAcctErr(c.acctEmailReq); return; }
  const pw2=document.getElementById("acctPw2").value;
  if(up&&pw2!==pw){ showAcctErr(c.acctPwDiff); return; }    /* confirmation obligatoire */
  if(!fbInit()){ showAcctErr(c.acctOff); return; }
  const go=up
    ? Promise.resolve(fbAuth.createUserWithEmailAndPassword(em,pw)).then(r=>{
        /* mémorise le nom sur le compte (best effort : ne bloque pas la création) */
        try{ if(r&&r.user&&r.user.updateProfile) return r.user.updateProfile({displayName:nm}).catch(()=>{}); }
        catch(_){}
      })
    : fbAuth.signInWithEmailAndPassword(em,pw);
  Promise.resolve(go)
    .then(()=>{
      document.getElementById("acctPw").value="";
      document.getElementById("acctPw2").value="";
      if(up) document.getElementById("acctName").value="";
      renderAccount(); flash(up?c.acctUpOk:c.acctInOk); closeAcctPage();
    })
    .catch(e=>showAcctErr(c.acctErrs[(e&&e.code)||""]||c.acctErr));
}
/* câblage de la carte « Compte » */
document.getElementById("acctModeIn").onclick=()=>{ acctMode="in"; renderAccount(); showAcctErr(""); };
document.getElementById("acctModeUp").onclick=()=>{ acctMode="up"; renderAccount(); showAcctErr(""); };
document.getElementById("acctGo").onclick=acctSubmit;
document.getElementById("acctEmail").addEventListener("keydown",e=>{ if(e.key==="Enter") acctSubmit(); });
document.getElementById("acctPw").addEventListener("keydown",e=>{ if(e.key==="Enter") acctSubmit(); });
document.getElementById("acctOut").onclick=()=>{
  if(!fbAuth) return;
  acctMode="in";                                  /* retour au mode connexion */
  Promise.resolve(fbAuth.signOut()).then(()=>{ renderAccount(); flash(cur().acctOutOk); }).catch(()=>{});
};
/* ---- page « Compte » : ouverte par le bouton de l'en-tête ---- */
function acctPageEl(){ return document.getElementById("acctPage"); }
function openAcctPage(){
  const p=acctPageEl(); if(!p) return;
  p.hidden=false; document.body.classList.add("acct-open");
  if(!fbUser){ const f=document.getElementById("acctEmail"); if(f&&f.focus) try{ f.focus(); }catch(_){} }
}
function closeAcctPage(){
  const p=acctPageEl(); if(!p||p.hidden) return;
  p.hidden=true; document.body.classList.remove("acct-open");
}
document.getElementById("btnAcct").onclick=openAcctPage;
document.getElementById("acctClose").onclick=closeAcctPage;
document.getElementById("acctPage").addEventListener("click",e=>{
  if(e.target&&e.target.id==="acctPage") closeAcctPage();        /* clic sur le fond */
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!modalCb){ const p=acctPageEl(); if(p&&!p.hidden) closeAcctPage(); }
});
/* écriture immédiate quand on quitte la page (le reste est regroupé à 1,5 s) */
document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&fbUser) syncPush(true);
});
fbInit();
/* ================= PROFILS ================= */
const profName=p=>p&&p.name===DEF_PROFILE?cur().profDefault:p.name;
/* instantané du profil actif (pour le ranger dans pdata) */
function profileSnap(){
  return {habits:state.habits, data:state.data, month:state.month, xpBonus:state.xpBonus,
          visited:state.visited, reminder:state.reminder, lastNotif:state.lastNotif,
          filter:state.filter, goalPct:state.goalPct};
}
function loadProfilePayload(src){
  const n=normalizePayload(src);
  Object.keys(n).forEach(k=>{ state[k]=n[k]; });
  syncHabits();
  ensureMonth(state.month);
}
function switchProfile(id){
  if(id===state.active||!state.profiles.some(p=>p.id===id)) return false;
  const src=state.pdata[id];
  if(!src) return false;
  state.pdata[state.active]=profileSnap();   /* range le profil actif */
  loadProfilePayload(src);
  state.active=id;
  save(); render();
  return true;
}
function createProfile(name){
  name=(name||"").trim().slice(0,24);
  if(!name) return false;
  if(state.profiles.some(p=>p.name===name)) return false;   /* nom déjà pris */
  state.pdata[state.active]=profileSnap();
  const id="p"+Date.now().toString(36)+Math.floor(Math.random()*99);
  const fresh=normalizePayload({month:state.month});
  state.profiles.push({id,name});
  state.pdata[id]=fresh;
  state.active=id;
  loadProfilePayload(fresh);
  save(); render();
  return true;
}
function deleteProfile(id){
  if(state.profiles.length<2) return false;
  const idx=state.profiles.findIndex(p=>p.id===id);
  if(idx<0) return false;
  const wasActive=(state.active===id);
  const [gone]=state.profiles.splice(idx,1);
  delete state.pdata[id];
  if(wasActive){
    const next=state.profiles[0];
    state.active=next.id;
    const src=state.pdata[next.id];
    if(src) loadProfilePayload(src);
  }
  save(); render();
  return !!gone;
}
function renderProfiles(){
  const sel=document.getElementById("profSel"); if(!sel) return;
  sel.innerHTML=state.profiles.map(p=>
    `<option value="${esc(p.id)}"${p.id===state.active?" selected":""}>${esc(profName(p))}</option>`
  ).join("");
  const cnt=document.getElementById("profCount");
  if(cnt) cnt.textContent=String(state.profiles.length);
  const hint=document.getElementById("profHint");
  if(hint) hint.textContent=cur().profHint;
  const del=document.getElementById("profDel");
  if(del) del.disabled=state.profiles.length<2;
  const t=(id,v)=>{const e=document.getElementById(id); if(e)e.title=v};
  t("profNew",cur().profNewT); t("profRen",cur().profRenT); t("profDel",cur().profDelT);
}
document.getElementById("profSel").addEventListener("change",e=>{
  const id=e.target.value;
  if(switchProfile(id)){
    const p=state.profiles.find(x=>x.id===id);
    flash(cur().profSwitched(esc(profName(p))));
  }else renderProfiles();
});
document.getElementById("profNew").addEventListener("click",()=>{
  dialog({type:"prompt",msg:cur().profAskNew,value:""},v=>{
    if(v===null) return;
    if(createProfile(v)) flash(cur().profFlashNew(esc(v.trim().slice(0,24))));
    else flash(cur().profErr);
  });
});
document.getElementById("profRen").addEventListener("click",()=>{
  const p=state.profiles.find(x=>x.id===state.active);
  if(!p) return;
  dialog({type:"prompt",msg:cur().profAskRen,value:profName(p)},v=>{
    if(v===null) return;
    const t=v.trim().slice(0,24);
    if(!t) return;
    if(state.profiles.some(x=>x!==p&&x.name===t)){ flash(cur().profErr); return; }
    p.name=t; save(); renderProfiles();
    flash(cur().profFlashRen(esc(t)));
  });
});
document.getElementById("profDel").addEventListener("click",()=>{
  if(state.profiles.length<2){ flash(cur().profErr); return; }
  const p=state.profiles.find(x=>x.id===state.active);
  dialog({type:"confirm",msg:cur().profAskDel(profName(p))},ok=>{
    if(!ok) return;
    const name=profName(p);
    if(deleteProfile(state.active)) flash(cur().profFlashDel(esc(name)));
  });
});

document.getElementById("btnJson").onclick=()=>{
  state.lastBackup=Date.now(); state.backupNag=""; save();   /* l'export repousse le rappel */
  download(`khalendar-${state.month}.json`,JSON.stringify(exportData(),null,2),"application/json");
};

/* ---- import d'une sauvegarde JSON (ou du CSV du mois) ---- */
/* une ligne CSV, guillemets doubles inclus : "a","b,c" → [a, b,c] */
function parseCsvLine(line){
  const out=[]; let cur="", q=false;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(q){
      if(c==='"'){ if(line[i+1]==='"'){ cur+='"'; i++; } else q=false; }
      else cur+=c;
    }else if(c==='"') q=true;
    else if(c===","){ out.push(cur); cur=""; }
    else cur+=c;
  }
  out.push(cur);
  return out;
}
/* CSV exporté par l'app (Jour,H1..Hn,Faites,Note) → grille + notes du mois affiché.
   Les colonnes sont reconnues par NOM ; à défaut, on retombe sur l'ordre. */
function importCsv(text){
  const lines=String(text||"").replace(/^\uFEFF/,"").split(/\r?\n/).filter(l=>l.trim());
  if(lines.length<2) return false;
  const head=parseCsvLine(lines[0]);
  if(head.length<NH+2) return false;
  const map=head.slice(1,1+NH).map(n=>HABITS[LANG].indexOf(String(n).trim()));
  const byName=map.every(i=>i>=0);
  const md=D();
  let rows=0;
  for(const line of lines.slice(1)){
    const c=parseCsvLine(line);
    const d=parseInt(c[0],10)-1;
    if(!(d>=0&&d<DAYS())) continue;                 /* ignore les lignes parasites */
    for(let k=0;k<NH;k++){
      const idx=byName?map[k]:k;
      if(idx<0||idx>=NH) continue;
      const v=parseFloat(c[1+k]);
      md.grid[idx][d]=!Number.isFinite(v)||v<=0?0:(v>=1?2:1);
    }
    if(c.length>1+NH) md.notes[d]=c[1+NH]||"";       /* colonne « Note » */
    rows++;
  }
  if(rows){ save(); render(); }
  return rows>0;
}
document.getElementById("btnImport").onclick=()=>document.getElementById("fileImport").click();
document.getElementById("fileImport").addEventListener("change",e=>{
  const f=e.target.files&&e.target.files[0];
  if(!f) return;
  const isCsv=/\.csv$/i.test(f.name)||/csv/i.test(f.type||"");
  const rd=new FileReader();
  rd.onload=()=>{
    if(isCsv){
      /* CSV : on restaure la grille du mois affiché (pas besoin de tout le backup) */
      dialog({type:"confirm",msg:cur().impAsk},yes=>{
        if(yes) flash(importCsv(rd.result)?cur().impOk:cur().impErr);
        e.target.value="";
      });
      return;
    }
    let obj=null;
    try{ obj=JSON.parse(rd.result); }catch(_){}
    const valid=obj&&(obj.backup||(Array.isArray(obj.habits)&&obj.data));
    if(!valid){ flash(cur().impErr); }
    else dialog({type:"confirm",msg:cur().impAsk},yes=>{
      if(yes) flash(importBackup(obj)?cur().impOk:cur().impErr);
    });
    e.target.value="";
  };
  rd.onerror=()=>{ flash(cur().impErr); e.target.value=""; };
  rd.readAsText(f);
});
document.getElementById("btnCsv").onclick=()=>{
  const esc=v=>`"${String(v).replace(/"/g,'""')}"`;
  let rows=[[cur().day,...HABITS[LANG],cur().done,"Note"].map(esc).join(",")];
  for(let d=0;d<DAYS();d++){
    const c=G().map(r=>val(r[d]));
    rows.push([d+1,...c,c.reduce((a,b)=>a+b,0),(D().notes[d]||"").replace(/\n/g," / ")].map(esc).join(","));
  }
  download(`khalendar-${state.month}.csv`,"\uFEFF"+rows.join("\r\n"),"text/csv;charset=utf-8");
};
document.getElementById("btnPrint").onclick=()=>window.print();

/* ---------- EXPORT IMAGE PNG ---------- */
function rr(g,x,y,w,h,r){
  g.beginPath();
  g.moveTo(x+r,y); g.lineTo(x+w-r,y); g.quadraticCurveTo(x+w,y,x+w,y+r);
  g.lineTo(x+w,y+h-r); g.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  g.lineTo(x+r,y+h); g.quadraticCurveTo(x,y+h,x,y+h-r);
  g.lineTo(x,y+r); g.quadraticCurveTo(x,y,x+r,y); g.closePath();
}
const PNGPAL={
  bleu   :{line:"#2563eb",bar:"#4f46e5",trend:"#a5b4fc",area:"rgba(147,197,253,.85)",grid:"#e2e5fb",track:"#e6e8f4",soft:"#eef0fd",brand:"#1e1b4b"},
  violet :{line:"#7c3aed",bar:"#9333ea",trend:"#c4b5fd",area:"rgba(196,181,253,.85)",grid:"#ece5fb",track:"#eee9f7",soft:"#f3effe",brand:"#3b0764"},
  vert   :{line:"#059669",bar:"#10b981",trend:"#a7f3d0",area:"rgba(167,243,208,.85)",grid:"#dcf5ec",track:"#e2f5ee",soft:"#ecfaf5",brand:"#052e16"},
  rose   :{line:"#db2777",bar:"#e11d48",trend:"#fbcfe8",area:"rgba(251,207,232,.85)",grid:"#fbe3ef",track:"#fce7f1",soft:"#fef1f7",brand:"#4c0519"},
  ambre  :{line:"#d97706",bar:"#f59e0b",trend:"#fde68a",area:"rgba(253,230,138,.85)",grid:"#fbeed4",track:"#fdf3dd",soft:"#fef8ec",brand:"#451a03"},
  ardoise:{line:"#334155",bar:"#475569",trend:"#cbd5e1",area:"rgba(203,213,225,.85)",grid:"#e2e8f0",track:"#e8edf3",soft:"#f1f5f9",brand:"#0f172a"}
};
/* construit l'image PNG du mois et renvoie le canvas (téléchargement OU partage) */
function buildPNG(){
  const days=DAYS(), g=G(), pd=perDay(), prog=pd.map(pctOf);
  const total=NH*days, raw=g.flat().reduce((s,v)=>s+val(v),0), done=Math.round(raw);
  const pct=Math.round(raw/total*100);

  const W=1240,PAD=40,LW=776,GAP=30,RW=330;
  const TRACK_Y=598, GRID_Y=612, GRID_END=GRID_Y+16+NH*30;
  const STATS_Y=GRID_END+44;
  const H=Math.max(1060,STATS_Y+4*22+56,900);
  const c=document.createElement("canvas");
  c.width=W*2; c.height=H*2;
  const x=c.getContext("2d");
  x.scale(2,2);
  x.fillStyle="#ffffff"; x.fillRect(0,0,W,H);
  x.textBaseline="alphabetic";
  const F=(s,w)=>`${w} ${s}px "Segoe UI",Roboto,Arial,sans-serif`;
  const T=(t,px,py,size,weight,color,align)=>{
    t=String(t).replace(/<[^>]*>/g,"");   /* le canvas affiche du texte, pas des balises */
    x.fillStyle=color; x.font=F(size,weight); x.textAlign=align||"left";
    x.fillText(t,px,py); x.textAlign="left";
  };
  const LX=PAD, RX=PAD+LW+GAP;
  const P=PNGPAL[state.palette]||PNGPAL.bleu;
  const INK="#171a22", MUT="#6b7280", OL=P.line, OLL=P.bar;

  /* --- en-tête --- */
  T(cur().title,LX,52,25,700,INK);
  T(M().label[LANG],LX,76,14,600,OLL);
  x.fillStyle=P.brand; rr(x,W-PAD-200,28,200,52,10); x.fill();
  T("Mon espace",W-PAD-184,50,15,800,"#ffffff");
  T(cur().sub,W-PAD-184,68,10,500,"rgba(255,255,255,.72)");

  /* --- aire --- */
  T(cur().hArea,LX,124,14,700,INK);
  (function(){
    const x0=LX,y0=136,w=LW,h=200,PL=32,PR=8,PT=12,PB=24;
    const iw=w-PL-PR, ih=h-PT-PB;
    const X=i=>x0+PL+i*(iw/(days-1)), Y=v=>y0+PT+ih-(v/100)*ih;
    x.lineWidth=1; x.strokeStyle="#eeeeee"; x.fillStyle=MUT; x.font=F(10,500); x.textAlign="right";
    [0,20,40,60,80,100].forEach(v=>{x.beginPath();x.moveTo(x0+PL,Y(v));x.lineTo(x0+w-PR,Y(v));x.stroke();x.fillText(v,x0+PL-7,Y(v)+4)});
    x.beginPath(); x.moveTo(X(0),Y(prog[0]));
    prog.forEach((v,i)=>x.lineTo(X(i),Y(v)));
    x.lineTo(X(days-1),y0+PT+ih); x.lineTo(X(0),y0+PT+ih); x.closePath();
    x.fillStyle=P.area; x.fill();
    x.beginPath(); prog.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));
    x.strokeStyle=P.line; x.lineWidth=2; x.lineJoin="round"; x.stroke();
    const tr=smooth(prog);
    x.beginPath(); tr.forEach((v,i)=>i?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));
    x.strokeStyle=P.trend; x.setLineDash([6,5]); x.stroke(); x.setLineDash([]);
    x.fillStyle=MUT; x.textAlign="center"; x.font=F(10,500);
    for(let i=0;i<days;i+=(days>30?5:4)) x.fillText(i+1,X(i),y0+h-8);
    x.textAlign="left";
  })();

  /* --- barres --- */
  T(cur().hBar,LX,376,14,700,INK);
  (function(){
    const x0=LX,y0=388,w=LW,h=170,PL=26,PR=8,PT=12,PB=24;
    const iw=w-PL-PR, ih=h-PT-PB, max=Math.max(NH,1), bw=iw/days;
    x.lineWidth=1; x.strokeStyle="#eeeeee"; x.fillStyle=MUT; x.font=F(10,500); x.textAlign="right";
    ticks(max).forEach(v=>{const yy=y0+PT+ih-(v/max)*ih;
      x.beginPath();x.moveTo(x0+PL,yy);x.lineTo(x0+w-PR,yy);x.stroke();x.fillText(v,x0+PL-6,yy+4)});
    x.fillStyle=P.bar;
    pd.forEach((v,i)=>{
      const hh=(v/max)*ih;
      rr(x,x0+PL+i*bw+bw*0.18,y0+PT+ih-hh,Math.max(bw*0.64,3),hh,2); x.fill();
    });
    x.fillStyle=MUT; x.textAlign="center";
    for(let i=0;i<days;i+=(days>30?5:4)) x.fillText(i+1,x0+PL+i*bw+bw/2,y0+h-8);
    x.textAlign="left";
  })();

  /* --- grille --- */
  T(cur().hTrack,LX,TRACK_Y,14,700,INK);
  (function(){
    const x0=LX,y0=GRID_Y,labW=150;
    const cw=(LW-labW)/days, rowH=30;
    x.font=F(9,600); x.fillStyle=MUT; x.textAlign="center";
    for(let d=0;d<days;d++) x.fillText(d+1,x0+labW+cw*d+cw/2,y0+9);
    let yy=y0+16;
    HABITS[LANG].forEach((n,i)=>{
      x.fillStyle=INK; x.font=F(11,600); x.textAlign=LANG==="ar"?"right":"left";
      x.fillText(n, LANG==="ar"?x0+LW:x0, yy+15); x.textAlign="left";
      for(let d=0;d<days;d++){
        const cx=x0+labW+cw*d+cw/2, on=g[i][d];
        if(on){ x.fillStyle=OL; rr(x,cx-cw/2+2,yy+3,Math.max(cw-4,6),18,4); x.fill(); }
        else{
          x.fillStyle="#ffffff"; rr(x,cx-cw/2+2,yy+3,Math.max(cw-4,6),18,4); x.fill();
          x.strokeStyle=P.grid; x.lineWidth=1.5; x.stroke();
        }
      }
      yy+=rowH;
    });
  })();

  /* --- colonne droite : donut --- */
  const RCX=RX+RW/2;
  T(cur().hDonut,RCX,124,14,700,INK,"center");
  (function(){
    const cx=RCX,cy=236,R=76;
    x.lineWidth=26; x.strokeStyle=P.track;
    x.beginPath(); x.arc(cx,cy,R,0,Math.PI*2); x.stroke();
    x.strokeStyle=P.line; x.lineCap="round";
    x.beginPath(); x.arc(cx,cy,R,-Math.PI/2,-Math.PI/2+Math.PI*2*raw/total); x.stroke();
    x.lineCap="butt";
    x.fillStyle=INK; x.font=F(32,700); x.textAlign="center";
    x.fillText(pct+"%",cx,cy+11); x.textAlign="left";
  })();
  T(`${cur().lgDone}: ${done}`,RCX-70,344,13,700,P.bar,"center");
  T(`${cur().lgMiss}: ${total-done}`,RCX+70,344,13,600,MUT,"center");

  /* --- prédiction --- */
  (function(){
    const ys=prog,n=ys.length,mx=(n-1)/2,my=ys.reduce((a,b)=>a+b,0)/n;
    let num=0,den=0; ys.forEach((v,i)=>{num+=(i-mx)*(v-my);den+=(i-mx)**2});
    const slope=den?num/den:0;
    const proj=Math.max(0,Math.min(100,my+slope*((n-1)-mx)));
    const dl=Math.round(proj-my);
    const y0=376;
    x.fillStyle=P.soft; rr(x,RX,y0,RW,132,12); x.fill();
    T(cur().predLbl,RCX,y0+26,11,700,MUT,"center");
    x.fillStyle=OL; x.font=F(34,800); x.textAlign="center";
    x.fillText(Math.round(proj)+"%",RCX,y0+66); x.textAlign="left";
    const txt=cur().predDelta(dl);
    x.font=F(13,800); const tw=x.measureText(txt).width+24;
    x.fillStyle="#ffffff"; rr(x,RCX-tw/2,y0+78,tw,26,13); x.fill();
    x.fillStyle=dl<0?"#e0761f":OL; x.textAlign="center";
    x.fillText(txt,RCX,y0+96); x.textAlign="left";
    T(cur().predSub(Math.round(my),n),RCX,y0+122,11,500,MUT,"center");
  })();

  /* --- stats par habitude --- */
  T(cur().hHabStats,LX,STATS_Y,14,700,INK);
  (function(){
    const rows=HABITS[LANG].map((n,i)=>({n,p:Math.round(g[i].reduce((s,v)=>s+val(v),0)/days*100)}))
      .sort((a,b)=>a.p-b.p).slice(0,4);
    let yy=STATS_Y;
    rows.forEach(r=>{
      yy+=22;
      x.fillStyle=INK; x.font=F(11,600);
      x.textAlign=LANG==="ar"?"right":"left";
      x.fillText(r.n, LANG==="ar"?LX+LW:LX, yy); x.textAlign="left";
      const bx=LX+LW-210;
      x.fillStyle=P.soft; rr(x,bx,yy-9,150,10,5); x.fill();
      x.fillStyle=r.p<50?"#e0761f":P.bar; rr(x,bx,yy-9,Math.max(150*r.p/100,6),10,5); x.fill();
      x.fillStyle=r.p<50?"#e0761f":OL; x.font=F(12,800); x.textAlign="right";
      x.fillText(r.p+"%",LX+LW,yy); x.textAlign="left";
    });
  })();

  /* --- séries --- */
  (function(){
    const ok=pd.map(v=>v>=THRESHOLD);
    let best=0,run=0,perf=0;
    ok.forEach(v=>{if(v){run++;perf++;best=Math.max(best,run)}else run=0});
    let cs=0; for(let i=ok.length-1;i>=0;i--){if(ok[i])cs++;else break;}
    const y0=556, u=cur().dayUnit, bw=(RW-20)/3;
    T(cur().hStreak,RCX,y0,14,700,INK,"center");
    [[cs+u,cur().sCur],[best+u,cur().sBest],[String(perf),cur().sPerf]].forEach((it,i)=>{
      const bx=RX+i*(bw+10), by=y0+14;
      x.fillStyle=P.soft; rr(x,bx,by,bw,72,10); x.fill();
      T(it[0],bx+bw/2,by+34,20,800,OL,"center");
      T(it[1],bx+bw/2,by+56,9,700,MUT,"center");
    });
  })();

  /* --- note du jour --- */
  (function(){
    const txt=(D().notes[D().day]||"").trim();
    const y0=700;
    T(`${cur().hNotes} — ${cur().day} ${D().day+1}`,RX,y0,12,700,INK);
    x.fillStyle="#fbfbf8"; rr(x,RX,y0+10,RW,120,10); x.fill();
    x.strokeStyle="#e8e9e0"; x.lineWidth=1; x.stroke();
    x.fillStyle=INK; x.font=F(12,400); x.textAlign="left";
    const words=(txt||"—").split(/\s+/);
    let line="", ly=y0+34, lines=0;
    for(const w of words){
      const test=line?line+" "+w:w;
      if(x.measureText(test).width>RW-26 && line){
        x.fillText(line,RX+13,ly); line=w; ly+=19; lines++;
        if(lines>=4){line="…";break}
      } else line=test;
    }
    if(lines<5 && line) x.fillText(line,RX+13,ly);
  })();

  T(cur().footer+" — "+M().label[LANG]+" · Mon espace",W/2,H-26,11,600,MUT,"center");

  return c;
}
function exportPNG(){
  const c=buildPNG();
  const a=document.createElement("a");
  a.download=`khalendar-${state.month}.png`;
  a.href=c.toDataURL("image/png");
  a.click();
}

/* ================= I18N / THÈME ================= */
function applyLang(){
  const c=cur();
  document.documentElement.lang=LANG;
  document.documentElement.dir=LANG==="ar"?"rtl":"ltr";
  document.title=c.title+" — KHALENDAR";
  const set=(id,v)=>{const e=document.getElementById(id); if(e)e.innerHTML=v};
  set("title",c.title); set("brandSub",c.sub);
  set("hArea",c.hArea); set("hBar",c.hBar); set("hTrack",c.hTrack);
  set("hToday",c.hToday);
  set("updateTxt",c.updBar); set("updateBtn",c.updBtn);
  const sh=document.getElementById("btnShare"); if(sh) sh.title=c.share;
  set("hDonut",c.hDonut); set("hList",c.hList); set("hStreak",c.hStreak);
  set("hNotes",c.hNotes); set("hHeat",c.hHeat); set("hYear",c.hYear); set("hHabStats",c.hHabStats);
  set("yearHint",c.yearHint);
  set("hSearch",c.hSearch);
  set("hGoalCard",c.hGoalCard); set("goalRealL",c.goalRealL);
  set("goalRegL",c.goalRegL); set("goalTgtL",c.goalTgtL);
  set("hProfiles",c.hProfiles);
  set("tbSuivi",c.tbSuivi); set("tbStats",c.tbStats);
  set("tbNotes",c.tbNotes); set("tbReglages",c.tbReglages);
  document.getElementById("noteSearch").placeholder=c.searchPh;
  set("hXp",c.hXp); set("hRadar",c.hRadar); set("hWeek",c.hWeek);
  set("hCompare",c.hCompare); set("hMgr",c.hMgr);
  set("mgrHint",c.mgrHint); set("addHint",c.addHint);
  document.getElementById("newFr").placeholder=c.phFr;
  document.getElementById("newAr").placeholder=c.phAr;
  document.getElementById("newEn").placeholder=c.phEn;
  document.getElementById("paletteBtn").title=c.palette;
  set("lgDone",c.lgDone); set("lgMiss",c.lgMiss); set("lPct",c.lPct); set("lHab",c.lHab);
  set("lgLine",c.lgLine); set("lgTrend",c.lgTrend);
  set("sCurL",c.sCur); set("sBestL",c.sBest); set("sPerfL",c.sPerf);
  set("hintTrack",c.hint); set("hintStreak",c.hintStreak);
  document.getElementById("vHab").textContent=NH;
  document.getElementById("btnFr").classList.toggle("active",LANG==="fr");
  document.getElementById("btnAr").classList.toggle("active",LANG==="ar");
  document.getElementById("btnEn").classList.toggle("active",LANG==="en");
  state.lang=LANG; save(); render();
  renderAccount();
}
function applyTheme(){
  document.documentElement.dataset.theme=state.theme;
  document.getElementById("btnTheme").innerHTML=state.theme==="dark"?"<i class='bi bi-sun-fill'></i>":"<i class='bi bi-moon-stars-fill'></i>";
  save();
}
const PALETTES=["bleu","violet","vert","rose","ambre","ardoise"];
const THEME_COLORS={bleu:"#2563eb",violet:"#7c3aed",vert:"#059669",
                    rose:"#db2777",ambre:"#d97706",ardoise:"#475569"};
function applyPalette(){
  const p=PALETTES.includes(state.palette)?state.palette:"bleu";
  document.documentElement.dataset.palette=p;
  document.querySelectorAll("#palettePop [data-p]").forEach(b=>b.classList.toggle("on",b.dataset.p===p));
  /* la barre du navigateur suit la palette (mobile / PWA) */
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta&&THEME_COLORS[p]) meta.setAttribute("content",THEME_COLORS[p]);
}
function refreshCharts(){
  areaChart(); barChart(); donut(); prediction(); streaks();
  habStats(); heatmap(); yearHeat(); tracker(); renderFilter(); goalCard(); renderToday();
  renderNotes(); dayList(); monthTabs();
  renderXp(); renderHabitMgr(); radarChart(); weekChart(); compareChart();
}
/* pastille de l'onglet Suivi : combien d'habitudes ne sont pas encore cochées du jour affiché */
function updateTabBadge(){
  const el=document.getElementById("tabBadge"); if(!el) return;
  const d=D().day, g=G(); let left=0;
  for(let i=0;i<NH;i++) if(!isOn(g[i][d])) left++;
  el.textContent=left>99?"99+":String(left);
  el.classList.toggle("on",left>0);
}
function render(){
  syncHabits();
  ensureMonth(state.month);
  updateTabBadge();
  document.getElementById("period").textContent=M().label[LANG];
  document.getElementById("footer").textContent=cur().footer+" — "+M().label[LANG];
  document.getElementById("vHab").textContent=NH;
  document.getElementById("habitCount").textContent=NH;
  refreshCharts();
  updateRemind();
  renderSearch();
  renderProfiles();
}

/* ================= RAPPEL QUOTIDIEN ================= */
let remTimer=null;
function apiNotif(){ return ("Notification" in window) && typeof window.Notification==="function"; }
function updateRemind(){
  const chip=document.getElementById("remState"), btn=document.getElementById("remBtn"),
        time=document.getElementById("remTime"), hint=document.getElementById("remHint"),
        title=document.getElementById("hRemind");
  if(!chip||!btn) return;
  if(title) title.textContent=cur().hRemind;
  const on=!!state.reminder;
  if(!apiNotif()){
    chip.textContent=cur().remNoApi; btn.disabled=true;
    if(hint) hint.textContent=cur().remNoApi;
    if(time) time.disabled=true;
    return;
  }
  if(time){ time.disabled=false; if(on) time.value=state.reminder; }
  btn.disabled=false;
  chip.textContent=on?state.reminder:cur().remOff;
  btn.textContent=on?cur().remBtnOff:cur().remBtnOn;
  btn.classList.toggle("active",on);
  if(hint) hint.textContent=on?cur().remHintOn(state.reminder||""):cur().remHintOff;
}
/* vérifie s'il faut envoyer la notification du jour */
function checkReminder(){
  const t=state.reminder;
  if(!t||!apiNotif()||window.Notification.permission!=="granted") return;
  const now=new Date();
  const [hh,mm]=t.split(":").map(Number);
  if(now.getHours()<hh||(now.getHours()===hh&&now.getMinutes()<mm)) return;
  const key=`${now.getFullYear()}-${pad2(now.getMonth()+1)}`;
  const stamp=key+"-"+now.getDate();
  if(state.lastNotif===stamp) return;          /* déjà envoyée aujourd'hui */
  const d=now.getDate()-1, md=state.data[key];
  const done=(md&&md.grid)?Math.round(md.grid.reduce((s,r)=>s+val(r[d]),0)):0;
  state.lastNotif=stamp; save();
  if(NH-done<=0) return;                       /* tout est fait → silencieux */
  try{ new window.Notification(cur().notifTitle,{body:cur().notifBody(NH-done,done),tag:"mon-espace"}); }catch(_){}
}
function startReminder(){ if(remTimer) clearInterval(remTimer); remTimer=setInterval(checkReminder,30000); }
function askNotif(cb){
  if(!apiNotif()){ flash(cur().remNoApi); updateRemind(); return; }
  const p=window.Notification.permission;
  if(p==="granted"){ cb(); return; }
  if(p==="denied"){ flash(cur().remDenied); updateRemind(); return; }
  let r;
  try{ r=window.Notification.requestPermission(); }catch(_){ r="denied"; }
  Promise.resolve(r).then(v=>{ if(v==="granted") cb(); else { flash(cur().remDenied); updateRemind(); } })
    .catch(()=>{ flash(cur().remDenied); updateRemind(); });
}

/* ================= ÉVÈNEMENTS ================= */
document.getElementById("btnFr").onclick=()=>{LANG="fr";applyLang()};
document.getElementById("btnAr").onclick=()=>{LANG="ar";applyLang()};
document.getElementById("btnEn").onclick=()=>{LANG="en";applyLang()};
document.getElementById("btnTheme").onclick=()=>{state.theme=state.theme==="dark"?"light":"dark";state.themeExplicit=true;applyTheme()};
document.getElementById("btnPng").onclick=exportPNG;
document.getElementById("btnReset").onclick=()=>{
  dialog({type:"confirm",msg:cur().reset},ok=>{
    if(!ok) return;
    MONTHS_KEYS().forEach(k=>{
      const days=makeMonth(k).days;
      state.data[k].grid=fitGrid([],NH,days);
      state.data[k].notes={};
      state.data[k].day=Math.min(14,days-1);
    });
    state.xpBonus=0; save(); render();
  });
};
document.getElementById("monthTabs").addEventListener("click",e=>{
  const yb=e.target.closest("[data-y]");
  if(yb){
    const {y,m}=keyParts(state.month);
    state.month=mKey(y+(+yb.dataset.y), m);
    ensureMonth(state.month); save(); render(); return;
  }
  const b=e.target.closest("[data-m]"); if(!b)return;
  state.month=b.dataset.m;
  ensureMonth(state.month); save(); render();
});
/* filtre par catégorie : clic sur une pastille */
document.getElementById("catFilter").addEventListener("click",e=>{
  const b=e.target.closest("[data-c]"); if(!b)return;
  state.filter=b.dataset.c;
  save(); renderFilter(); tracker();
});

/* vue annuelle : cliquer un jour ouvre ce mois-là */
document.getElementById("yearHeat").addEventListener("click",e=>{
  const c=e.target.closest("[data-m]"); if(!c)return;
  state.month=c.dataset.m;
  ensureMonth(state.month);
  if(c.dataset.d!==undefined) D().day=Math.min(+c.dataset.d, DAYS()-1);
  save(); render();
  const t=document.getElementById("tracker");
  if(t&&t.scrollIntoView) t.scrollIntoView({block:"center"});
});
document.getElementById("vMonth").onclick=()=>{state.view="month";save();tracker()};
document.getElementById("vWeek").onclick=()=>{state.view="week";save();tracker()};
/* coche une case (i = habitude, d = jour) et rafraîchit tout ce qui en dépend ;
   partagé entre la grille et la liste « Aujourd'hui » */
function toggleCell(i,d){
  G()[i][d]=nextCell(G()[i][d]);      /* non fait → fait → partiel → non fait */
  const v=G()[i][d];
  const c=document.querySelector('#tracker .cell[data-h="'+i+'"][data-d="'+d+'"]');
  if(c){ c.classList.toggle("on",isOn(v)); c.classList.toggle("half",isHalf(v)); }
  updateTabBadge();
  save();
  areaChart(); barChart(); donut(); prediction(); streaks();
  habStats(); heatmap(); yearHeat(); renderNotes(); dayList(); monthTabs(); renderXp();
  radarChart(); weekChart(); compareChart(); goalCard(); renderToday();
  if(typeof navigator!=="undefined"&&navigator.vibrate){ try{ navigator.vibrate(8); }catch(e){} }  /* retour haptique */
}
document.getElementById("tracker").addEventListener("click",e=>{
  const c=e.target.closest(".cell"); if(!c)return;
  toggleCell(+c.dataset.h,+c.dataset.d);
});
/* liste « Aujourd'hui » : un tap sur le bouton cycle l'état */
document.getElementById("todayList").addEventListener("click",e=>{
  const b=e.target.closest("[data-h]"); if(!b)return;
  toggleCell(+b.dataset.h,D().day);
});

/* recherche dans les notes : saisie (anti-rebond) + clic sur un résultat */
let searchTimer;
document.getElementById("noteSearch").addEventListener("input",e=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(()=>searchNotes(e.target.value),180);
});
document.getElementById("searchResults").addEventListener("click",e=>{
  const li=e.target.closest("[data-m]"); if(!li)return;
  state.month=li.dataset.m;
  ensureMonth(state.month);
  D().day=Math.min(+li.dataset.d, DAYS()-1);
  save(); render();
  const ta=document.getElementById("noteArea");
  if(ta&&ta.focus) ta.focus();
});

/* rappel quotidien : activation / heure */
document.getElementById("remBtn").onclick=()=>{
  if(state.reminder){
    state.reminder=""; save(); updateRemind(); flash(cur().remFlashOff); return;
  }
  const t=document.getElementById("remTime").value||"21:00";
  askNotif(()=>{
    state.reminder=t; state.lastNotif=""; save(); startReminder(); updateRemind();
    flash(cur().remFlashOn(t));
  });
};
document.getElementById("remTime").addEventListener("change",e=>{
  if(!state.reminder||!e.target.value) return;
  state.reminder=e.target.value; save(); updateRemind();
});

/* ---- palette ---- */
document.getElementById("paletteBtn").onclick=e=>{
  e.stopPropagation();
  document.getElementById("palettePop").classList.toggle("open");
};
document.addEventListener("click",e=>{
  const p=document.getElementById("palettePop");
  if(p&&!p.contains(e.target)) p.classList.remove("open");
});
document.getElementById("palettePop").addEventListener("click",e=>{
  const b=e.target.closest("[data-p]"); if(!b)return;
  state.palette=b.dataset.p; save(); applyPalette();
  document.getElementById("palettePop").classList.remove("open");
});

/* ---- gestion des habitudes ---- */
document.getElementById("habitMgr").addEventListener("click",e=>{
  const b=e.target.closest("[data-act]"); if(!b)return;
  const i=+b.dataset.i;
  if(b.dataset.act==="del"){
    dialog({type:"confirm",msg:`${cur().del} : ${HABITS[LANG][i]} ?`},ok=>{
      if(ok) removeHabit(i);
    });
  }else if(b.dataset.act==="goal"){
    dialog({type:"prompt",msg:cur().goalAsk,value:String(normGoal(state.habits[i].goal))},v=>{
      if(v===null) return;
      const n=Math.max(0,Math.min(7,Math.round(Number(v)||0)));
      state.habits[i].goal=n;
      syncHabits(); save(); renderHabitMgr(); habStats();
      flash(cur().goalFlash(n));
    });
  }else if(b.dataset.act==="cat"){
    /* étiquette : fait défiler les catégories (vide → Santé → … → vide) */
    const idx=CATS.indexOf(normCat(state.habits[i].cat));
    state.habits[i].cat = idx<0 ? CATS[0] : (idx>=CATS.length-1 ? "" : CATS[idx+1]);
    syncHabits(); save(); render(); 
    flash(state.habits[i].cat?cur().cats[state.habits[i].cat]:cur().cats.none);
  }else{
    /* renommage trilingue : trois modales à la suite */
    dialog({type:"prompt",msg:"Français / الفرنسية :",value:state.habits[i].fr},fr=>{
      if(fr===null) return;
      dialog({type:"prompt",msg:"العربية / Arabe :",value:state.habits[i].ar},ar=>{
        if(ar===null) return;
        dialog({type:"prompt",msg:"English / الإنجليزية :",value:state.habits[i].en||state.habits[i].fr},en=>{
          if(en===null) return;
          renameHabit(i,fr,ar,en);
        });
      });
    });
  }
});
document.getElementById("addHabitBtn").onclick=()=>{
  const fr=document.getElementById("newFr").value, ar=document.getElementById("newAr").value,
        en=document.getElementById("newEn").value;
  if(addHabit(fr,ar,en)){
    document.getElementById("newFr").value="";
    document.getElementById("newAr").value="";
    document.getElementById("newEn").value="";
  }
};
["newFr","newAr","newEn"].forEach(id=>
  document.getElementById(id).addEventListener("keydown",e=>{
    if(e.key==="Enter") document.getElementById("addHabitBtn").click();
  }));
(function dnd(){
  const ul=document.getElementById("habitMgr");
  ul.addEventListener("dragstart",e=>{
    const li=e.target.closest("li"); if(!li)return;
    dragFrom=+li.dataset.i; li.classList.add("dragging");
    try{e.dataTransfer.setData("text/plain",dragFrom);e.dataTransfer.effectAllowed="move"}catch(_){}
  });
  ul.addEventListener("dragend",e=>{
    const li=e.target.closest("li"); if(li) li.classList.remove("dragging");
    dragFrom=-1;
  });
  ul.addEventListener("dragover",e=>{
    const li=e.target.closest("li"); if(!li||dragFrom<0)return;
    e.preventDefault(); li.classList.add("over");
  });
  ul.addEventListener("dragleave",e=>{
    const li=e.target.closest("li"); if(li) li.classList.remove("over");
  });
  ul.addEventListener("drop",e=>{
    const li=e.target.closest("li"); if(!li||dragFrom<0)return;
    e.preventDefault(); li.classList.remove("over");
    moveHabit(dragFrom,+li.dataset.i); dragFrom=-1;
  });
})();

document.addEventListener("keydown",e=>{
  if(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT") return;
  if(e.key==="ArrowLeft"){document.getElementById("prevDay").click()}
  else if(e.key==="ArrowRight"){document.getElementById("nextDay").click()}
  else if(e.key.toLowerCase()==="n"){e.preventDefault();document.getElementById("noteArea").focus()}
});

/* ================= ONGLETS (version téléphone) ================= */
const TABS=["suivi","stats","notes","reglages"];
const TAB_BTN={suivi:"tabSuivi",stats:"tabStats",notes:"tabNotes",reglages:"tabReglages"};
/* place la colonne du jour juste après les noms (mobile) */
function scrollDayIntoView(){
  try{
    if(!window.matchMedia||!window.matchMedia("(max-width:640px)").matches) return;
    const box=document.querySelector(".tracker-scroll");
    const cell=document.querySelector("#tracker td:nth-child("+(D().day+2)+")");
    if(!box||!cell||box.scrollWidth<=box.clientWidth+10) return;
    const th=document.querySelector("#tracker tbody th");
    const sticky=th?th.offsetWidth:0;                    // largeur de la colonne collante
    const rel=cell.offsetLeft-box.offsetLeft;            // position dans le contenu défilé
    const max=box.scrollWidth-box.clientWidth;
    box.scrollLeft=Math.max(0,Math.min(max,rel-sticky-18));
  }catch(e){}
}
function setTab(id){
  if(TABS.indexOf(id)<0) id="suivi";
  document.body.dataset.tab=id;
  TABS.forEach(t=>{
    const b=document.getElementById(TAB_BTN[t]);
    if(b) b.classList.toggle("on",t===id);
  });
  try{
    if(window.history&&window.history.replaceState) window.history.replaceState(null,"","#"+id);
    else location.hash="#"+id;
  }catch(e){}
  try{ if(window.scrollTo) window.scrollTo(0,0); }catch(e){}
  scrollDayIntoView();
}
document.getElementById("tabbar").addEventListener("click",e=>{
  const b=e.target&&e.target.closest&&e.target.closest("[data-go]");
  if(b) setTab(b.dataset.go);
});

/* ================= GESTES TACTILES (version téléphone) ================= */
/* un vrai swipe : nettement horizontal (au moins 60 px, 2× le mouvement vertical) */
const isSwipe=(dx,dy)=>Math.abs(dx)>=60&&Math.abs(dx)>=Math.abs(dy)*2;
/* zones où le geste reste au navigateur : grille défilante, champs, liens */
function swipeBlocked(t){
  if(!t||!t.closest) return true;
  return !!t.closest(".tracker-scroll,input,textarea,select,button,a,.acct-page");
}
/* doigt vers la gauche (dir>0) → mois suivant ; vers la droite → mois précédent */
function swipeMonth(dir){ shiftMonth(dir>0?1:-1); }
function swipeTab(dir){
  const i=TABS.indexOf(document.body.dataset.tab);
  if(i<0) return;
  setTab(TABS[(i+dir+TABS.length)%TABS.length]);
}
function shiftMonth(delta){
  state.month=shiftKey(state.month,delta);
  ensureMonth(state.month); save(); render();
}
function bindSwipes(){
  if(!window.matchMedia||!window.matchMedia("(max-width:640px)").matches) return;
  let x0=0,y0=0,src=null;
  document.addEventListener("touchstart",e=>{
    if(!e.touches||e.touches.length!==1) return;      /* un seul doigt */
    x0=e.touches[0].clientX; y0=e.touches[0].clientY; src=e.target;
  },{passive:true});
  document.addEventListener("touchend",e=>{
    const t=e.changedTouches&&e.changedTouches[0]; if(!t||!src) return;
    const dx=t.clientX-x0, dy=t.clientY-y0, target=src; src=null;
    if(!isSwipe(dx,dy)||swipeBlocked(target)) return;
    const dir=dx<0?1:-1;
    /* sur la barre des mois → changer de mois ; ailleurs → changer d'onglet */
    if(target.closest&&target.closest(".months")) swipeMonth(dir);
    else swipeTab(dir);
  },{passive:true});
}

applyTheme(); applyPalette(); applyLang();
setTab(String(location.hash||"").replace("#",""));
setTimeout(scrollDayIntoView,80);   // le tableau peut être peint après le premier appel
/* thème système suivi en direct tant que l'utilisateur n'a pas choisi */
try{
  const mq=window.matchMedia("(prefers-color-scheme:dark)");
  const onSys=e=>{ if(!state.themeExplicit){ state.theme=e.matches?"dark":"light"; applyTheme(); } };
  if(mq.addEventListener) mq.addEventListener("change",onSys);
}catch(e){}
bindSwipes();
startReminder();
setTimeout(()=>document.body.classList.add("booted"),1600);

/* ---- PARTAGE (Web Share API : masquée si non supportée) ---- */
function shareAvailable(){
  if(typeof navigator==="undefined"||!navigator.share||typeof navigator.share!=="function") return false;
  /* ne propose le bouton que si le partage de FICHIERS est réellement possible */
  try{
    if(typeof File==="undefined"||!navigator.canShare) return true;
    return !!navigator.canShare({files:[new File([""],"khalendar.png",{type:"image/png"})]});
  }catch(e){ return false; }
}
function initShare(){
  const b=document.getElementById("btnShare"); if(!b) return;
  if(!shareAvailable()) return;                 /* reste masqué partout ailleurs */
  b.hidden=false;
  b.title=cur().share;
  b.onclick=async()=>{
    try{
      const canvas=buildPNG();
      const blob=await new Promise(r=>canvas.toBlob(r,"image/png"));
      const file=new File([blob],`khalendar-${state.month}.png`,{type:"image/png"});
      const payload={files:[file],title:"Mon espace",text:M().label[LANG]};
      if(navigator.canShare&&!navigator.canShare(payload)) delete payload.files;
      await navigator.share(payload);
    }catch(e){ if(!e||e.name!=="AbortError") flash(cur().share); }
  };
}
initShare();

/* ---- BANDEAU « NOUVELLE VERSION » ---- */
function showUpdateBar(){
  const bar=document.getElementById("updateBar");
  if(bar) bar.hidden=false;
}

/* ---- RAPPEL DE SAUVEGARDE (une fois par semaine au maximum) ---- */
function nagBackup(){
  try{
    const WEEK=7*24*3600*1000, now=Date.now();
    if(now-(state.lastBackup||0)<WEEK) return;         /* export récent → tranquille */
    const wk=String(Math.floor(now/WEEK));
    if(state.backupNag===wk) return;                   /* déjà rappelé cette semaine */
    state.backupNag=wk; save();
    flash(cur().backupNag);
  }catch(e){}
}

/* ---- PWA ---- */
if("serviceWorker" in navigator && /^https?:$/.test(location.protocol)){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
  /* nouvelle version prise en charge → bandeau « Recharger » (une seule fois).
     On n'écoute que si la page est DÉJÀ contrôlée : sinon l'installation initiale
     (skipWaiting + clients.claim) déclencherait le bandeau à la 1ʳᵉ visite. */
  try{
    if(navigator.serviceWorker.controller){
      let shown=false;
      navigator.serviceWorker.addEventListener("controllerchange",()=>{
        if(shown) return; shown=true; showUpdateBar();
      });
    }
    const ub=document.getElementById("updateBtn");
    if(ub) ub.onclick=()=>location.reload();
  }catch(e){}
}
nagBackup();
