import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signOut} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFirestore,doc,getDoc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {firebaseConfig,allowedEmail} from './firebase-config.js';

const app=initializeApp(firebaseConfig), auth=getAuth(app), db=getFirestore(app);

(function(){
  const ITER=600000;
  const $=id=>document.getElementById(id);
  const enc=new TextEncoder(), dec=new TextDecoder();
  let cryptoKey=null, salt=null, iter=ITER, entries=[], version=0, remote=null, idleTimer=null, fails=0;

  const b64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const vaultRef=()=>doc(db,'users',auth.currentUser.uid,'vault','main');
  function show(which){['boot','signin','lock','vault'].forEach(id=>$(id).classList.toggle('hidden',id!==which));}
  function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2600);}

  /* ---------- crypto + sync (unchanged behaviour) ---------- */
  async function derive(pw,saltBytes,it){
    const base=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:saltBytes,iterations:it,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function decryptDoc(d){
    const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(d.iv)},cryptoKey,unb64(d.data));
    return JSON.parse(dec.decode(pt));
  }
  /* Save the encrypted vault. Only ciphertext is sent. A version check stops an out-of-date device from overwriting newer data. */
  async function persist(){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},cryptoKey,enc.encode(JSON.stringify(entries)));
    const ref=vaultRef();
    try{
      await runTransaction(db,async tx=>{
        const snap=await tx.get(ref);
        if((snap.exists()?snap.data().version:0)!==version) throw new Error('conflict');
        tx.set(ref,{salt:b64(salt),iv:b64(iv),data:b64(ct),iter,version:version+1,updatedAt:serverTimestamp()});
      });
      version++; return true;
    }catch(e){
      if(e.message==='conflict'||e.code==='permission-denied'){
        try{const snap=await getDoc(ref);remote=snap.data();entries=await decryptDoc(remote);version=remote.version;render();}catch(x){}
        toast('Another device saved changes first. Latest version loaded. Repeat your edit.');
      }else toast('Not saved. Check your connection and try again.');
      return false;
    }
  }

  /* ---------- Google sign-in ---------- */
  $('googleBtn').onclick=async()=>{
    const err=$('siErr'); err.textContent='';
    const provider=new GoogleAuthProvider(); provider.setCustomParameters({login_hint:allowedEmail});
    try{ await signInWithPopup(auth,provider); }
    catch(x){
      if(['auth/popup-blocked','auth/operation-not-supported-in-this-environment','auth/web-storage-unsupported'].includes(x.code)){
        try{ await signInWithRedirect(auth,provider); }catch(y){ err.textContent='Google sign-in is unavailable in this browser.'; }
      }else if(x.code==='auth/unauthorized-domain'){
        err.textContent='Add this local address to Firebase Authentication > Authorized domains, then try again.';
      }else if(x.code!=='auth/popup-closed-by-user'&&x.code!=='auth/cancelled-popup-request'){
        err.textContent=x.code==='auth/network-request-failed'?'Network error. Check your connection.':'Google sign-in failed. Try again.';
      }
    }
  };
  getRedirectResult(auth).catch(()=>{ $('siErr').textContent='Google sign-in failed. Try again.'; });
  const doSignOut=async()=>{await signOut(auth);location.reload();};
  $('signOutBtn').onclick=doSignOut; $('signOut2').onclick=doSignOut;

  onAuthStateChanged(auth,async user=>{
    if(!user){show('signin');return;}
    try{ const snap=await getDoc(vaultRef()); remote=snap.exists()?snap.data():null; }
    catch(x){
      if(x.code==='permission-denied'){ await signOut(auth); show('signin'); $('siErr').textContent='This Google account does not have access to this vault.'; }
      else{ show('signin'); $('siErr').textContent='Could not reach the vault. Check your connection and try again.'; }
      return;
    }
    const fresh=!remote;
    $('lockTitle').textContent=fresh?'Create your vault':'Unlock your vault';
    $('lockSub').textContent=fresh?'Choose a master password. It encrypts your vault before anything leaves this device, and it can’t be recovered if you forget it.':'Signed in as '+(user.email||'')+'.';
    $('lockBtn').textContent=fresh?'Create vault':'Unlock';
    $('mpLabel').textContent=fresh?'New master password':'Master password';
    $('confirmWrap').classList.toggle('hidden',!fresh); $('mp2').required=fresh;
    $('mp').autocomplete=fresh?'new-password':'current-password';
    const em=user.email||''; $('who').textContent=em; $('avatar').textContent=(em[0]||'?').toUpperCase();
    show('lock'); $('mp').focus();
  });

  /* ---------- unlock (master password never leaves the device) ---------- */
  $('lockForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const pw=$('mp').value, err=$('lockErr'), fresh=!remote; err.textContent='';
    const btn=$('lockBtn'); btn.disabled=true;
    try{
      if(fresh){
        if(pw.length<8){err.textContent='Use at least 8 characters.';return;}
        if(pw!==$('mp2').value){err.textContent='The passwords do not match.';return;}
        salt=crypto.getRandomValues(new Uint8Array(16)); iter=ITER; version=0;
        cryptoKey=await derive(pw,salt,iter); entries=[];
        if(!(await persist())){cryptoKey=null;err.textContent='Could not create the vault. Check your connection.';return;}
      }else{
        salt=unb64(remote.salt); iter=remote.iter||ITER;
        const k=await derive(pw,salt,iter); cryptoKey=k;
        try{ entries=await decryptDoc(remote); version=remote.version; fails=0; }
        catch(x){
          cryptoKey=null; fails++; err.textContent='Wrong master password.';
          if(fails>=3){err.textContent='Wrong master password. Wait a few seconds before trying again.';await new Promise(r=>setTimeout(r,Math.min(fails*2000,15000)));}
          return;
        }
      }
      $('mp').value=$('mp2').value='';
      showVault();
    }finally{btn.disabled=false;}
  });

  function showVault(){ show('vault'); $('q').value=''; openId=null; render(); if(matchMedia('(min-width:861px)').matches) $('q').focus(); resetIdle(); }
  function lock(){ cryptoKey=null; entries=[]; openId=null; clearTimeout(idleTimer); location.reload(); }
  function resetIdle(){clearTimeout(idleTimer); if(cryptoKey) idleTimer=setTimeout(lock,5*60*1000);}
  ['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,resetIdle,{passive:true}));
  $('lockNow').onclick=lock; $('lockNowM').onclick=lock;

  /* ---------- helpers ---------- */
  function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
  const SV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const IC={
    copy:SV+'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>',
    eye:SV+'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff:SV+'<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.4 7.6A16.6 16.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.7 0 3.2-.5 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    close:SV+'<path d="M6 6l12 12M18 6 6 18"/></svg>',
    chev:SV+'<path d="m9 5 7 7-7 7"/></svg>',
    bookmark:SV+'<path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21l-6-4-6 4z"/></svg>',
    user:SV+'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>',
    note:SV+'<path d="M5 4h10l4 4v12H5zM14 4v5h5M8.5 13h7M8.5 16.5h5"/></svg>',
    key:SV+'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2 2M15 8l2 2"/></svg>',
    card:SV+'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/></svg>',
    bank:SV+'<path d="M3 9.5 12 4l9 5.5M4.5 10v8M9.5 10v8M14.5 10v8M19.5 10v8M3 20.5h18"/></svg>',
    idcard:SV+'<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><circle cx="8.5" cy="11" r="2.3"/><path d="M5 16.5c.6-1.7 2-2.6 3.5-2.6s2.9.9 3.5 2.6M14.5 10h4M14.5 13.5h3"/></svg>',
    plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };
  function iconBtn(icon,label,onclick){const b=el('button','icon');b.type='button';b.innerHTML=IC[icon];b.setAttribute('aria-label',label);b.title=label;b.onclick=onclick;return b;}
  function textBtn(cls,label,onclick){const b=el('button','btn '+cls,label);b.type='button';b.onclick=onclick;return b;}

  /* Monogram fallback: colour derived from the name so it stays stable. */
  const PALETTE=['#e5484d','#3e63dd','#12a594','#8e4ec6','#e5631a','#0b84e0','#d6409f','#2f9e64','#5b5bd6','#a1449f','#6e56cf','#0e7c86','#d1344f','#4b6bfb'];
  function hash(s){let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  function monogram(name){
    const words=name.replace(/^https?:\/\//i,'').replace(/^www\./i,'').split(/[\s._\-\/]+/).filter(w=>/[\p{L}\p{N}]/u.test(w)&&!/^(of|the|and|for|de|la|&)$/i.test(w));
    if(!words.length) return '#';
    const first=[...words[0]].find(ch=>/[\p{L}\p{N}]/u.test(ch))||'#';
    if(words.length>1&&!/^(com|net|org|io|app|co)$/i.test(words[1])){const second=[...words[1]].find(ch=>/[\p{L}\p{N}]/u.test(ch));if(second)return (first+second).toUpperCase();}
    return first.toUpperCase();
  }

  /* ---------- icons + colors (set per account in the form) ---------- */
  function normalizeHex(v){
    v=(v||'').trim(); if(!v) return '';
    if(!v.startsWith('#')) v='#'+v;
    if(!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return null;
    if(v.length===4) v='#'+[...v.slice(1)].map(c=>c+c).join('');
    return v.toLowerCase();
  }
  function normalizeIcon(v){
    v=(v||'').trim(); if(!v) return '';
    if(/^data:image\/(png|jpe?g|gif|webp|svg\+xml|avif);base64,[a-z0-9+\/=\s]+$/i.test(v)) return v.replace(/\s+/g,'');
    try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}
  }
  const groupAccounts=g=>entries.filter(a=>gk(a)===g.k);
  const groupIcon=g=>groupAccounts(g).map(a=>a.icon).find(Boolean)||'';
  const groupColor=g=>groupAccounts(g).map(a=>a.color).find(Boolean)||'';
  function colorsFor(hex){
    const n=parseInt(hex.slice(1),16), f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
    const l=.2126*f(n>>16)+.7152*f((n>>8)&255)+.0722*f(n&255);
    return {bg:hex,ink:l>.45?'#16171a':'#ffffff',tone:l>.45?'light':'dark'};
  }
  const NEUTRAL={bg:'#2a2b30',ink:'#ffffff',tone:'dark'};
  function monoColors(name){return colorsFor(PALETTE[hash(name.trim().toLowerCase())%PALETTE.length]);}

  /* Icon cache, in memory only (nothing about your accounts is written to disk).
     Each URL is loaded once: later renders reuse the result, so tiles don't flicker or refetch while you search or edit.
     A URL that fails is remembered and shows initials until the page reloads. */
  const iconState=new Map(); // url -> true | false | Promise<boolean>
  function loadIcon(url){
    const s=iconState.get(url);
    if(s!==undefined) return s instanceof Promise?s:Promise.resolve(s);
    const p=new Promise(res=>{
      const img=new Image(); img.referrerPolicy='no-referrer'; img.decoding='async';
      img.onload=()=>{iconState.set(url,true);res(true);};
      img.onerror=()=>{iconState.set(url,false);res(false);};
      img.src=url;
    });
    iconState.set(url,p); return p;
  }
  /* Builds the icon square and reports the colors to use through apply(colors). */
  function iconMark(name,icon,color,apply,glyph){
    const ico=el('span','ico'); ico.setAttribute('aria-hidden','true');
    const bg=color?colorsFor(color):null;
    const showMono=()=>{if(glyph){ico.innerHTML=glyph;ico.dataset.mode='glyph';}else{ico.textContent=monogram(name);ico.dataset.mode='mono';}apply(bg||monoColors(name));};
    const showImg=()=>{const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.src=icon;ico.textContent='';ico.appendChild(img);ico.dataset.mode='img';apply(bg||NEUTRAL);};
    const state=icon?iconState.get(icon):false;
    if(!icon||state===false){showMono();return ico;}
    if(state===true){showImg();return ico;}
    showMono(); loadIcon(icon).then(ok=>{if(ok)showImg();});
    return ico;
  }
  function paint(node,colors){node.style.setProperty('--tile-bg',colors.bg);node.style.setProperty('--tile-ink',colors.ink);node.dataset.tone=colors.tone;}

  /* ---------- password generator ---------- */
  const SETS=['abcdefghijkmnopqrstuvwxyz','ABCDEFGHJKLMNPQRSTUVWXYZ','23456789','!@#$%^&*-_=+?'];
  function randInt(n){const lim=Math.floor(0x100000000/n)*n,b=new Uint32Array(1);do{crypto.getRandomValues(b);}while(b[0]>=lim);return b[0]%n;}
  function generate(len=20,sym=true){
    const sets=sym?SETS:SETS.slice(0,3), pool=sets.join('');
    for(;;){let s='';for(let i=0;i<len;i++)s+=pool[randInt(pool.length)];if(sets.every(set=>[...set].some(c=>s.includes(c))))return s;}
  }
  function genPaint(){const n=+$('genLen').value;$('genLenOut').textContent=n;$('genOut').textContent=generate(n,$('genSym').checked);}
  function openGen(){genPaint();$('gen').showModal();}
  $('genBtn').onclick=openGen; $('genBtnM').onclick=openGen;
  $('genLen').oninput=genPaint; $('genSym').onchange=genPaint; $('genNew').onclick=genPaint;
  $('closeGen').onclick=()=>$('gen').close();
  $('genCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('genOut').textContent);toast('Password copied');}catch(e){toast('Copy is blocked. Select the password and copy it instead.');}};

  /* ---------- item types ----------
     Every item has a type. Items saved before types existed have none and count as logins.
     Logins keep user/pass on the item itself; every other type keeps its values in item.fields. */
  const TYPES={
    login:{label:'Login',plural:'Logins',noun:'login',icon:'key',nameLabel:'Name',namePh:'e.g. GitHub',notesPh:'Recovery codes, security questions',fields:[]},
    card:{label:'Payment card',plural:'Payment cards',short:'Cards',noun:'card',icon:'card',nameLabel:'Card name',namePh:'e.g. Chase Sapphire',notesPh:'Rewards, issuer phone number',fields:[
      {k:'holder',label:'Name on card'},
      {k:'number',label:'Card number',mono:1,mask:'last4',fmt:'card',num:1,copy:'digits'},
      {k:'exp',pair:1,label:'Expires',mono:1,fmt:'exp',num:1,ph:'MM/YY',half:1},
      {k:'cvv',pair:1,label:'Security code',mono:1,secret:1,fmt:'d4',num:1,half:1},
      {k:'pin',pair:1,label:'PIN',mono:1,secret:1,fmt:'d8',num:1,half:1},
      {k:'zip',pair:1,label:'Billing ZIP',half:1}
    ]},
    bank:{label:'Bank account',plural:'Bank accounts',short:'Banks',noun:'bank account',icon:'bank',nameLabel:'Name',namePh:'e.g. Chase checking',notesPh:'Branch, online banking PIN',fields:[
      {k:'holder',label:'Account holder'},
      {k:'acctType',pair:1,label:'Account type',choices:['Checking','Savings','Brokerage','Other'],half:1},
      {k:'routing',label:'Routing number',mono:1,fmt:'d9',num:1,half:1},
      {k:'account',label:'Account number',mono:1,mask:'last4',fmt:'d17',num:1},
      {k:'swift',label:'SWIFT or IBAN',mono:1,upper:1}
    ]},
    identity:{label:'Identity',plural:'Identities',short:'IDs',noun:'identity',icon:'idcard',nameLabel:'Title',namePh:'e.g. Sam Rivera',notesPh:'Expiry dates, issuing state',fields:[
      {k:'fullName',label:'Full name'},
      {k:'dob',pair:1,label:'Date of birth',input:'date',half:1},
      {k:'ssn',label:'Social Security number',mono:1,mask:'ssn',fmt:'ssn',num:1,half:1},
      {k:'passport',label:'Passport number',mono:1,secret:1,upper:1,half:1},
      {k:'license',label:'Driver’s license',mono:1,secret:1,upper:1,half:1},
      {k:'phone',label:'Phone',input:'tel',half:1},
      {k:'email',label:'Email',input:'email',half:1},
      {k:'address',label:'Address',multi:1}
    ]},
    note:{label:'Secure note',plural:'Secure notes',short:'Notes',noun:'secure note',icon:'note',nameLabel:'Title',namePh:'e.g. Wi-Fi and alarm codes',notesPh:'Write anything you want kept private',fields:[]}
  };
  const TYPE_ORDER=['login','card','bank','identity','note'];
  const typeOf=e=>TYPES[e.type]?e.type:'login';
  const fv=(e,k)=>(e.fields&&e.fields[k])||'';
  const digits=v=>(v||'').replace(/\D/g,'');
  const last4=v=>digits(v).slice(-4);
  function cardBrand(n){n=digits(n);if(/^4/.test(n))return 'Visa';if(/^(5[1-5]|2[2-7])/.test(n))return 'Mastercard';if(/^3[47]/.test(n))return 'American Express';if(/^6(011|5)/.test(n))return 'Discover';return '';}
  const FMT={
    card:v=>{const d=digits(v).slice(0,19);return /^3[47]/.test(d)?[d.slice(0,4),d.slice(4,10),d.slice(10,15)].filter(Boolean).join(' '):d.replace(/(.{4})(?=.)/g,'$1 ');},
    exp:v=>{const d=digits(v).slice(0,4);return d.length>2?d.slice(0,2)+'/'+d.slice(2):d;},
    ssn:v=>{const d=digits(v).slice(0,9);return [d.slice(0,3),d.slice(3,5),d.slice(5)].filter(Boolean).join('-');},
    d4:v=>digits(v).slice(0,4), d8:v=>digits(v).slice(0,8), d9:v=>digits(v).slice(0,9), d17:v=>digits(v).slice(0,17)
  };
  const MASK={last4:v=>'\u2022\u2022\u2022\u2022 '+last4(v), ssn:v=>'\u2022\u2022\u2022-\u2022\u2022-'+last4(v)};
  function fmtDate(v){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');if(!m)return v;return new Date(+m[1],+m[2]-1,+m[3]).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});}
  /* One line that tells items apart: shown under a name and in accordion headers. */
  function summary(e){
    switch(typeOf(e)){
      case 'card':{const b=cardBrand(fv(e,'number')),l=last4(fv(e,'number'));return [b,l?'\u2022\u2022\u2022\u2022 '+l:''].filter(Boolean).join(' ')||fv(e,'holder')||'Payment card';}
      case 'bank':{const l=last4(fv(e,'account'));return [fv(e,'acctType'),l?'\u2022\u2022\u2022\u2022 '+l:''].filter(Boolean).join(' ')||fv(e,'holder')||'Bank account';}
      case 'identity':return fv(e,'fullName')||'Identity';
      case 'note':return 'Secure note';
      default:return e.user||'No username';
    }
  }
  const glyphFor=e=>typeOf(e)==='login'?null:IC[TYPES[typeOf(e)].icon];

  /* ---------- view state ---------- */
  let view='all', openId=null, layout='grid';
  try{ if(localStorage.getItem('1key.layout')==='list') layout='list'; }catch(e){}
  const gk=e=>typeOf(e)+':'+e.subject.trim().toLowerCase();
  const byName=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});

  function setView(v){
    view=v; closeSheet(true);
    document.querySelectorAll('[data-view]').forEach(b=>{const on=b.classList.contains('tab')?(b.dataset.view==='archived')===(v==='archived'):b.dataset.view===v;on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');});
    render(); window.scrollTo({top:0});
  }
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  function setLayout(l){layout=l;try{localStorage.setItem('1key.layout',l);}catch(e){}render();}
  document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>setLayout(b.dataset.layout));

  function visibleGroups(){
    const q=$('q').value.trim().toLowerCase();
    const inView=e=>view==='archived'?e.archived:(!e.archived&&(view==='all'||typeOf(e)===view));
    const text=e=>[e.subject,e.user,e.notes,fv(e,'holder'),fv(e,'fullName'),fv(e,'acctType'),fv(e,'email'),typeOf(e)==='card'?cardBrand(fv(e,'number')):''].join(' ').toLowerCase();
    const hits=entries.filter(e=>inView(e)&&(!q||text(e).includes(q)));
    const groups=new Map();
    hits.forEach(e=>{const k=gk(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);});
    return [...groups.entries()].map(([k,accts])=>({k,accts:accts.sort((a,b)=>Number(!!b.primary)-Number(!!a.primary)||byName(summary(a),summary(b))),name:accts[0].subject.trim(),type:typeOf(accts[0])})).sort((a,b)=>byName(a.name,b.name));
  }

  function render(){
    const q=$('q').value.trim().toLowerCase(), grid=$('grid'); grid.textContent='';
    grid.className='grid'+(layout==='list'?' list':'');
    document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.layout===layout));
    const active=entries.filter(e=>!e.archived), nAll=active.length, nArch=entries.length-nAll;
    $('nAll').textContent=nAll||''; $('nArch').textContent=nArch||'';
    TYPE_ORDER.forEach(t=>{const c=active.filter(e=>typeOf(e)===t).length;$('n-'+t).textContent=c||'';});
    $('viewTitle').textContent=view==='archived'?'Archived':view==='all'?'All items':TYPES[view].plural;
    $('chips').classList.toggle('hidden',view==='archived');
    const groups=visibleGroups();
    const n=groups.reduce((s,g)=>s+g.accts.length,0);
    $('count').textContent=n+(n===1?' item':' items');

    if(!groups.length){
      const box=el('div','empty');
      let msg;
      const T=TYPES[view];
      if(q) msg='Nothing matches “'+$('q').value.trim()+'”. Search looks in names, usernames, cardholder names and notes.';
      else if(view==='archived') msg='Nothing is archived. Archive an item to keep it out of your main list without deleting it.';
      else if(!entries.length) msg='Your vault is empty. Add a login, card, bank account, identity or note to get started.';
      else if(T&&!entries.some(e=>typeOf(e)===view)) msg='No '+T.plural.toLowerCase()+' yet.';
      else if(T) msg='Every '+T.noun+' is archived. Open Archived to see them.';
      else msg='Everything is archived. Open Archived to see it.';
      box.appendChild(el('p',null,msg));
      if(!q&&view!=='archived'&&(!entries.length||(TYPES[view]&&!entries.some(e=>typeOf(e)===view)))){const b=textBtn('',TYPES[view]?'Add '+TYPES[view].noun:'Add item',()=>openDlg());b.insertAdjacentHTML('afterbegin',IC.plus);box.appendChild(b);}
      grid.appendChild(box);
    }
    groups.forEach(g=>{
      const t=el('button','tile'); t.type='button'; t.dataset.k=g.k;
      if(view==='archived') t.classList.add('arch');
      t.setAttribute('aria-label',g.name+', '+TYPES[g.type].label+(g.accts.length>1?', '+g.accts.length+' items':''));
      t.appendChild(iconMark(g.name,groupIcon(g),groupColor(g),c=>paint(t,c),glyphFor(g.accts[0])));
      const tx=el('span','tx');
      tx.appendChild(el('span','nm',g.name));
      tx.appendChild(el('span','sub',g.accts.length>1?g.accts.length+' '+(g.type==='login'?'accounts':'items'):summary(g.accts[0])));
      t.appendChild(tx);
      const meta=el('span','meta');
      if(g.type!=='login'&&!TYPES[view]){const c=el('span','chip kind');c.innerHTML=IC[TYPES[g.type].icon];c.title=TYPES[g.type].label;meta.appendChild(c);}
      if(g.accts.length>1){const c=el('span','chip count');c.innerHTML=IC.user;c.append(String(g.accts.length));meta.appendChild(c);}
      t.appendChild(meta);
      if(q&&!g.name.toLowerCase().includes(q)){const m=g.accts.some(a=>(a.user||'').toLowerCase().includes(q))?'Username match':'Details match';t.appendChild(el('span','chip found',m));}
      const chev=el('span','chev');chev.innerHTML=IC.chev;t.appendChild(chev);
      t.onclick=()=>openSheet(g.k);
      grid.appendChild(t);
    });
    if(openId) renderSheet(groups);
  }

  /* ---------- details sheet (overlays the grid, never resizes it) ---------- */
  function field(label,value,opts={}){
    const row=el('div','row'); row.appendChild(el('div','k',label));
    const v=el('div','v');
    const val=el(opts.secret?'input':'div','val'+(opts.notes?' notes':'')+(opts.plain?' plain':''));
    if(opts.secret){val.type='password';val.readOnly=true;val.autocomplete='off';val.setAttribute('aria-label',label);}
    let shown=!(opts.secret||opts.mask);
    const hidden=()=>MASK[opts.mask](value);
    const draw=()=>{
      val.classList.toggle('none',!value);
      if(opts.secret){val.type=shown?'text':'password';val.value=value||'';val.placeholder=value?'':'None';}
      else{val.classList.toggle('mask',!!value&&!shown&&!opts.mask);val.textContent=value?(shown?(opts.show?opts.show(value):value):hidden()):'None';}
    };
    draw(); v.appendChild(val);
    if(value&&(!opts.notes||opts.secret)){
      if(opts.secret||opts.mask){const s=iconBtn('eye','Show '+label.toLowerCase(),()=>{shown=!shown;s.innerHTML=IC[shown?'eyeOff':'eye'];const l=(shown?'Hide ':'Show ')+label.toLowerCase();s.setAttribute('aria-label',l);s.title=l;draw();});v.appendChild(s);}
      const out=opts.copy==='digits'?digits(value):value;
      v.appendChild(iconBtn('copy','Copy '+label.toLowerCase(),async()=>{try{await navigator.clipboard.writeText(out);toast(label+' copied');}catch(e){toast('Copy is blocked. Use Show instead.');}}));
    }
    row.appendChild(v); return row;
  }

  /* A card picture at the top of a payment card: brand, last four digits, holder and expiry. */
  function cardFace(e){
    const f=el('div','cardface'); f.setAttribute('aria-hidden','true');
    paint(f,e.color?colorsFor(e.color):monoColors(e.subject));
    const top=el('div','cf-top'); top.appendChild(el('span','cf-chip')); top.appendChild(el('span','cf-brand',cardBrand(fv(e,'number'))||e.subject));
    const l=last4(fv(e,'number'));
    const num=el('div','cf-num',l?'\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 '+l:'\u2022\u2022\u2022\u2022');
    const bot=el('div','cf-bot'); bot.appendChild(el('span',null,fv(e,'holder')||'\u00a0')); bot.appendChild(el('span','cf-exp',fv(e,'exp')));
    f.append(top,num,bot); return f;
  }

  function acctBody(e,peers){
    const frag=document.createDocumentFragment(), t=typeOf(e);
    if(t==='login'){
      frag.appendChild(field('Username',e.user));
      frag.appendChild(field('Password',e.pass,{secret:true}));
    }else{
      if(t==='card'&&fv(e,'number')) frag.appendChild(cardFace(e));
      const grid=el('div','fgrid'); let any=false;
      TYPES[t].fields.forEach(f=>{
        const value=fv(e,f.k); if(!value) return; any=true;
        const r=field(f.label,value,{secret:f.secret,mask:f.mask,copy:f.copy,notes:f.multi,plain:!f.mono,show:f.input==='date'?fmtDate:null});
        if(f.pair) r.classList.add('half');
        grid.appendChild(r);
      });
      if(any) frag.appendChild(grid);
    }
    if(t==='note') frag.appendChild(field('Note',e.notes,{notes:true,secret:true}));
    else if(e.notes) frag.appendChild(field('Notes',e.notes,{notes:true}));
    const a=el('div','actions');
    if(peers?.length>1){
      const primary=iconBtn('bookmark',e.primary?'Clear primary':'Set as primary',async()=>{
        const selected=!e.primary;
        peers.forEach(account=>account.primary=selected&&account.id===e.id);
        openAcct=selected?e.id:false;
        const saved=await persist();
        if(!saved) openAcct=null;
        render();
        if(saved) toast(selected?'Primary updated':'Primary cleared');
      });
      primary.classList.add('bookmark');
      primary.classList.toggle('is-primary',!!e.primary);
      primary.setAttribute('aria-pressed',String(!!e.primary));
      a.appendChild(primary);
    }
    a.appendChild(textBtn('ghost sm','Edit',()=>openDlg(e)));
    a.appendChild(textBtn('ghost sm',e.archived?'Restore':'Archive',async()=>{e.archived=!e.archived;await persist();render();toast(e.archived?'Archived':'Restored');}));
    const del=textBtn('danger sm','Delete',async()=>{
      if(del.dataset.sure){entries=entries.filter(x=>x.id!==e.id);await persist();render();toast('Deleted');}
      else{del.dataset.sure=1;del.classList.add('sure');del.textContent='Confirm delete';setTimeout(()=>{if(del.isConnected){delete del.dataset.sure;del.classList.remove('sure');del.textContent='Delete';}},4000);}
    });
    a.appendChild(del); frag.appendChild(a); return frag;
  }
  function acctBlock(e){const box=el('section','acct');box.appendChild(acctBody(e));return box;}

  /* Several accounts under one name: an accordion, one account open at a time. */
  let openAcct=null;
  function setAcc(item,on){
    item.classList.toggle('on',on);
    item.querySelector('.acc-h').setAttribute('aria-expanded',on);
    item.querySelector('.acc-b').inert=!on;
  }
  function accordion(accts){
    if(openAcct!==false&&!accts.some(a=>a.id===openAcct)) openAcct=accts.find(a=>a.primary)?.id??false;
    const wrap=el('div','accs');
    accts.forEach(e=>{
      const item=el('section','acc'), hid='acc-h-'+e.id, bid='acc-b-'+e.id;
      const h=el('button','acc-h'); h.type='button'; h.id=hid; h.setAttribute('aria-controls',bid);
      const label=summary(e);
      const ic=el('span','acc-av',label.replace(/[^\p{L}\p{N}]/gu,'')[0]?.toUpperCase()||'?'); ic.setAttribute('aria-hidden','true');
      const tx=el('span','acc-t'); tx.appendChild(el('span','acc-u',label));
      h.append(ic,tx);
      if(e.archived) h.appendChild(el('span','tag','Archived'));
      const ch=el('span','acc-chev'); ch.innerHTML=IC.chev; h.appendChild(ch);
      const b=el('div','acc-b'); b.id=bid; b.setAttribute('role','region'); b.setAttribute('aria-labelledby',hid);
      const inner=el('div','acc-in'), pad=el('div','acc-pad'); pad.appendChild(acctBody(e,accts)); inner.appendChild(pad); b.appendChild(inner);
      item.append(h,b); wrap.appendChild(item);
      setAcc(item,e.id===openAcct);
      h.onclick=()=>{
        const opening=!item.classList.contains('on');
        wrap.querySelectorAll('.acc').forEach(x=>setAcc(x,false));
        if(opening){setAcc(item,true);openAcct=e.id;}else openAcct=false;
      };
    });
    return wrap;
  }

  const sheet=$('sheet'); let closeT=null;
  function openSheet(k){clearTimeout(closeT);sheet.classList.remove('closing');if(k!==openId)openAcct=null;openId=k;renderSheet(visibleGroups());if(!sheet.open){sheet.classList.remove('closing');sheet.showModal();sheet.querySelector('.close')?.focus();}}
  function closeSheet(instant){
    if(!sheet.open){openId=null;return;}
    const k=openId; openId=null;
    const done=()=>{sheet.classList.remove('closing');sheet.style.transform='';if(sheet.open)sheet.close();document.querySelector('.tile[data-k="'+CSS.escape(k||'')+'"]')?.focus({preventScroll:true});};
    if(instant||matchMedia('(prefers-reduced-motion:reduce)').matches){done();return;}
    sheet.classList.add('closing'); closeT=setTimeout(done,200);
  }
  sheet.addEventListener('cancel',e=>{e.preventDefault();closeSheet();});
  sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();}});

  function renderSheet(groups){
    const g=groups.find(x=>x.k===openId);
    if(!g){closeSheet();return;}
    const scrollTop=sheet.querySelector('.pb')?.scrollTop||0;
    sheet.textContent='';
    sheet.appendChild(el('div','grab'));
    const h=el('div','ph');
    h.appendChild(iconMark(g.name,groupIcon(g),groupColor(g),c=>paint(h,c),glyphFor(g.accts[0])));
    const t=el('div','t'); const h3=el('h3',null,g.name); h3.id='sheetTitle'; t.appendChild(h3);
    t.appendChild(el('p',null,g.accts.length>1?g.accts.length+' '+TYPES[g.type].plural.toLowerCase():(g.accts[0].archived?'Archived':TYPES[g.type].label)));
    h.appendChild(t);
    h.appendChild(Object.assign(iconBtn('close','Close',()=>closeSheet()),{className:'icon close'}));
    sheet.appendChild(h);
    const b=el('div','pb');
    b.appendChild(g.accts.length>1?accordion(g.accts):acctBlock(g.accts[0]));
    if(view!=='archived'&&g.type!=='note'){const add=textBtn('ghost addmore','Add another '+TYPES[g.type].noun+' here',()=>openDlg(null,g.name,{icon:groupIcon(g),color:groupColor(g),type:g.type}));add.insertAdjacentHTML('afterbegin',IC.plus);b.appendChild(add);}
    sheet.appendChild(b); b.scrollTop=scrollTop;
  }

  /* Swipe the bottom sheet down to dismiss it (phones). */
  (function(){
    let y0=null, dy=0;
    sheet.addEventListener('pointerdown',e=>{
      if(!matchMedia('(max-width:860px)').matches||e.pointerType==='mouse') return;
      const inBody=e.target.closest('.pb');
      if(inBody&&inBody.scrollTop>0) return;
      if(e.target.closest('button,input,textarea,.val')) return;
      y0=e.clientY; dy=0;
    });
    sheet.addEventListener('pointermove',e=>{
      if(y0===null) return;
      dy=Math.max(0,e.clientY-y0);
      if(dy>6){sheet.classList.add('dragging');sheet.style.transform='translateY('+dy+'px)';}
    });
    const end=()=>{
      if(y0===null) return;
      sheet.classList.remove('dragging'); y0=null;
      if(dy>110) closeSheet();
      else{sheet.style.transition='transform .2s ease';sheet.style.transform='';setTimeout(()=>{sheet.style.transition='';},220);}
    };
    sheet.addEventListener('pointerup',end); sheet.addEventListener('pointercancel',end);
  })();

  $('q').addEventListener('input',()=>render());
  let escapeTimer=null;
  document.addEventListener('keydown',e=>{
    if($('vault').classList.contains('hidden')||document.querySelector('dialog[open]')) return;
    if(e.key==='Escape'){
      if(e.repeat) return;
      e.preventDefault();
      if(escapeTimer!==null){
        clearTimeout(escapeTimer);
        escapeTimer=null;
        doSignOut().catch(()=>toast('Sign out failed. Try again.'));
      }else{
        toast('Press Escape again to sign out');
        escapeTimer=setTimeout(()=>{
          escapeTimer=null;
          if(!$('vault').classList.contains('hidden')&&!document.querySelector('dialog[open]')) lock();
        },600);
      }
      return;
    }
    const typing=/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if(e.key==='/'&&!typing){e.preventDefault();$('q').focus();}
  });

  /* ---------- add / edit ---------- */
  let editing=null, passSuggestion='';
  function refreshPassSuggestion(){
    passSuggestion=!editing&&formType==='login'&&!$('f-pass').value?generate(20,true):'';
    $('passSuggestionText').textContent=passSuggestion;
    $('passSuggestion').classList.toggle('hidden',!passSuggestion);
  }
  /* Type picker + the fields for the chosen type. */
  let formType='login';
  const typePicker=$('f-types');
  TYPE_ORDER.forEach(t=>{
    const b=el('button','typebtn'); b.type='button'; b.dataset.type=t; b.setAttribute('role','radio');
    b.innerHTML=IC[TYPES[t].icon]; b.append(TYPES[t].short||TYPES[t].plural);
    b.onclick=()=>setFormType(t,true); typePicker.appendChild(b);
  });
  typePicker.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    const i=TYPE_ORDER.indexOf(formType)+(e.key==='ArrowRight'?1:-1), t=TYPE_ORDER[(i+TYPE_ORDER.length)%TYPE_ORDER.length];
    e.preventDefault(); setFormType(t,true); typePicker.querySelector('[data-type="'+t+'"]').focus();
  });
  function buildExtra(t,src){
    const box=$('f-extra'); box.textContent='';
    TYPES[t].fields.forEach(f=>{
      const w=el('div','fld'+(f.half?' half':'')), id='x-'+f.k;
      const lb=el('label',null,f.label); lb.htmlFor=id; w.appendChild(lb);
      let inp;
      if(f.choices){inp=el('select');inp.appendChild(Object.assign(el('option',null,'Choose…'),{value:''}));f.choices.forEach(c=>inp.appendChild(Object.assign(el('option',null,c),{value:c})));}
      else if(f.multi){inp=el('textarea');inp.rows=3;}
      else{inp=el('input');inp.type=f.input||'text';}
      inp.id=id; inp.autocomplete='off'; inp.spellcheck=false;
      if(f.ph) inp.placeholder=f.ph;
      if(f.num) inp.inputMode='numeric';
      if(f.mono) inp.classList.add('mono');
      if(f.upper) inp.autocapitalize='characters';
      inp.value=(src&&src[f.k])||'';
      if(f.fmt) inp.addEventListener('input',()=>{inp.value=FMT[f.fmt](inp.value);inp.setCustomValidity('');});
      if(f.upper) inp.addEventListener('input',()=>{const p=inp.selectionStart;inp.value=inp.value.toUpperCase();inp.setSelectionRange(p,p);});
      w.appendChild(inp); box.appendChild(w);
    });
  }
  function setFormType(t,keepValues){
    const T=TYPES[t], prev=formType; formType=t;
    typePicker.querySelectorAll('.typebtn').forEach(b=>{const on=b.dataset.type===t;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;});
    $('dlgTitle').textContent=(editing?'Edit ':'Add ')+T.noun;
    $('f-subjectLabel').textContent=T.nameLabel; $('f-subject').placeholder=T.namePh;
    $('f-login').classList.toggle('hidden',t!=='login');
    $('f-notesLabel').textContent=t==='note'?'Note':'Notes';
    $('f-notes').placeholder=T.notesPh; $('f-notes').rows=t==='note'?8:3; $('f-notes').classList.toggle('big',t==='note');
    if(!keepValues||prev!==t) buildExtra(t,editing&&typeOf(editing)===t?editing.fields:null);
    refreshPassSuggestion(); dupCheck(); refreshNameSuggestion(); drawPreview();
  }
  function openDlg(e,subject,look){
    editing=e||null;
    $('f-subject').value=e?e.subject:(subject||''); $('f-user').value=e?e.user:'';
    refreshNameSuggestion();
    const src=e||look||{};
    $('f-icon').value=src.icon||''; $('f-color').value=src.color||'';
    $('f-icon').setCustomValidity(''); $('f-color').setCustomValidity('');
    syncPicker(); drawPreview();
    $('f-pass').value=e?e.pass:''; $('f-notes').value=e?e.notes:'';
    typePicker.classList.toggle('hidden',!!e);
    setFormType(e?typeOf(e):(look?.type||(TYPES[view]?view:'login')));
    $('dlg').showModal();
    if(matchMedia('(min-width:861px)').matches)(subject&&!e?($('f-login').classList.contains('hidden')?$('f-extra').querySelector('input,select,textarea')||$('f-notes'):$('f-user')):$('f-subject')).focus();
  }
  function dupCheck(){
    const k=$('f-subject').value.trim()?formType+':'+$('f-subject').value.trim().toLowerCase():'', n=$('dupNote');
    const c=k?entries.filter(x=>x!==editing&&gk(x)===k).length:0;
    n.classList.toggle('hidden',!c);
    const T=TYPES[formType];
    if(c) n.textContent='You already have '+(c===1?'a '+T.noun:c+' '+T.plural.toLowerCase())+' with this name. This one will be grouped with '+(c===1?'it':'them')+'.';
  }
  function nameCompletion(){
    const value=$('f-subject').value;
    if(!value) return '';
    return [...new Set(entries.filter(x=>typeOf(x)===formType).map(x=>x.subject.trim()).filter(Boolean))]
      .sort(byName)
      .find(name=>name.length>value.length&&name.toLowerCase().startsWith(value.toLowerCase()))||'';
  }
  function refreshNameSuggestion(){
    const value=$('f-subject').value, match=nameCompletion();
    $('nameSuggestionPrefix').textContent=value;
    $('nameSuggestionSuffix').textContent=match?match.slice(value.length):'';
    $('nameSuggestion').classList.toggle('hidden',!match);
  }
  $('f-subject').addEventListener('input',()=>{dupCheck();refreshNameSuggestion();});
  $('f-subject').addEventListener('keydown',event=>{
    if(event.key==='Tab'&&!event.shiftKey){
      const completion=nameCompletion();
      if(completion){event.preventDefault();$('f-subject').value=completion;$('f-subject').dispatchEvent(new Event('input',{bubbles:true}));}
    }
  });
  $('f-pass').addEventListener('input',refreshPassSuggestion);
  $('f-pass').addEventListener('keydown',event=>{
    if(event.key==='Tab'&&!event.shiftKey&&passSuggestion&&!$('f-pass').value){
      event.preventDefault();
      $('f-pass').value=passSuggestion;
      $('f-pass').dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  /* live preview of icon + color in the form */
  function syncPicker(){const c=normalizeHex($('f-color').value);$('f-colorpick').value=c||'#2a2b30';$('f-colorclear').classList.toggle('hidden',!$('f-color').value);}
  function drawPreview(){
    const box=$('f-preview'), icon=normalizeIcon($('f-icon').value)||'', color=normalizeHex($('f-color').value)||'';
    const m=iconMark($('f-subject').value.trim()||'?',icon,color,c=>paint(box,c),formType==='login'?null:IC[TYPES[formType].icon]);
    box.textContent=''; box.appendChild(m);
    if(icon&&iconState.get(icon)!==true) loadIcon(icon).then(ok=>{if(normalizeIcon($('f-icon').value)===icon)$('f-iconNote').textContent=ok?'':'That image didn’t load. Check that the link points straight to an image.';});
    else $('f-iconNote').textContent='';
  }
  let previewT=null;
  $('f-icon').addEventListener('input',()=>{$('f-icon').setCustomValidity('');clearTimeout(previewT);previewT=setTimeout(drawPreview,350);});
  $('f-color').addEventListener('input',()=>{$('f-color').setCustomValidity('');syncPicker();drawPreview();});
  $('f-colorpick').addEventListener('input',()=>{$('f-color').value=$('f-colorpick').value;$('f-color').setCustomValidity('');syncPicker();drawPreview();});
  $('f-colorclear').onclick=()=>{$('f-color').value='';syncPicker();drawPreview();$('f-color').focus();};
  $('f-subject').addEventListener('input',()=>{clearTimeout(previewT);previewT=setTimeout(drawPreview,200);});
  $('addBtn').onclick=()=>openDlg(); $('addBtnM').onclick=()=>openDlg();
  $('cancelEntry').onclick=()=>$('dlg').close(); $('closeEntry').onclick=()=>$('dlg').close();
  $('entryForm').addEventListener('submit',async event=>{
    event.preventDefault();
    const icon=normalizeIcon($('f-icon').value), color=normalizeHex($('f-color').value);
    if(icon===null){$('f-icon').setCustomValidity('Use an https:// link to an image, or a data:image URL.');$('f-icon').reportValidity();return;}
    if(color===null){$('f-color').setCustomValidity('Use a hex color such as #24292f.');$('f-color').reportValidity();return;}
    const t=editing?typeOf(editing):formType;
    const exp=$('x-exp');
    if(exp&&exp.value){const m=+exp.value.slice(0,2);if(exp.value.length!==5||m<1||m>12){exp.setCustomValidity('Use MM/YY, such as 08/29.');exp.reportValidity();return;}}
    const data={type:t,subject:$('f-subject').value.trim(),icon,color,notes:$('f-notes').value.trim()};
    if(t==='login'){data.user=$('f-user').value.trim();data.pass=$('f-pass').value;}
    else{data.fields={};TYPES[t].fields.forEach(f=>{const v=$('x-'+f.k).value.trim();if(v)data.fields[f.k]=v;});}
    if(!data.subject) return;
    if(editing) Object.assign(editing,data);
    else{ editing={id:crypto.randomUUID(),...data}; entries.push(editing); }
    const nameKey=gk(editing);
    entries.filter(account=>gk(account)===nameKey).forEach(account=>{
      account.icon=data.icon;
      account.color=data.color;
    });
    $('dlg').close();
    const target=editing.archived?'archived':(view==='all'||view===t?view:'all');
    if(view!==target) setView(target);
    openId=gk(editing); openAcct=editing.id; $('q').value=''; await persist(); render(); openSheet(openId); toast(TYPES[t].label+' saved');
  });
})();
