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
  function show(which){['boot','signin','lock','vault'].forEach(id=>$(id).classList.toggle('hidden',id!==which));if(which!=='boot')clearTimeout(bootSlow);}
  /* Loading screen: say what's happening, and say so if it's taking unusually long. */
  let bootSlow=null;
  function booting(msg){
    show('boot'); $('boot').classList.remove('slow'); $('bootMsg').textContent=msg;
    clearTimeout(bootSlow);
    bootSlow=setTimeout(()=>{$('boot').classList.add('slow');$('bootMsg').textContent='This is taking longer than usual. Check your connection.';notify('warning','Slow to connect','Firebase took more than 10 seconds to respond.');},10000);
  }
  booting('Starting up');
  function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2600);}

  /* ---------- notifications ----------
     Problems from Firebase, the browser console and icon links are collected here, newest first.
     They live in memory only and clear when the page reloads, so nothing about your vault is written to disk. */
  const notices=[]; let unread=0;
  function notify(level,title,detail){
    detail=String(detail||'').slice(0,600);
    const same=notices.find(n=>n.title===title&&n.detail===detail);
    if(same){same.count++;same.at=Date.now();same.read=false;notices.splice(notices.indexOf(same),1);notices.unshift(same);}
    else{notices.unshift({level,title,detail,at:Date.now(),count:1,read:false});if(notices.length>100)notices.pop();}
    unread=notices.filter(n=>!n.read).length; paintNoticeBadge();
    if($('notif')?.open) renderNotices();
  }
  function paintNoticeBadge(){
    const b=$('notifCount'), d=$('notifDot'); if(!b) return;
    const errs=notices.some(n=>!n.read&&n.level!=='info');
    b.textContent=unread>99?'99+':String(unread); b.classList.toggle('hidden',!unread); b.classList.toggle('info',!errs);
    d.classList.toggle('hidden',!unread); d.style.background=errs?'':'#4b8bfb';
  }
  const describe=a=>a instanceof Error?(a.code?a.code+': ':'')+a.message:typeof a==='string'?a:(()=>{try{return JSON.stringify(a);}catch{return String(a);}})();
  /* Mirror console warnings and errors (Firebase reports most of its problems there). */
  ['error','warn'].forEach(kind=>{
    const orig=console[kind].bind(console);
    console[kind]=(...args)=>{
      orig(...args);
      try{
        const text=args.map(describe).join(' ');
        const fb=/firebase|firestore|auth\//i.test(text);
        notify(kind==='error'?'error':'warning',(fb?'Firebase ':'Console ')+(kind==='error'?'error':'warning'),text);
      }catch{}
    };
  });
  window.addEventListener('error',e=>{
    if(e.target&&e.target!==window) return; // resource load errors are reported where they happen (icons)
    notify('error','Script error',(e.message||'Unknown error')+(e.filename?'\n'+e.filename.split('/').pop()+':'+e.lineno:''));
  });
  window.addEventListener('unhandledrejection',e=>notify('error','Unhandled error',describe(e.reason)));
  window.addEventListener('offline',()=>notify('warning','You’re offline','Changes can’t be saved until the connection is back.'));
  window.addEventListener('online',()=>notify('info','Back online','Saving works again.'));

  /* ---------- crypto + sync (unchanged behaviour) ---------- */
  async function derive(pw,saltBytes,it){
    const base=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:saltBytes,iterations:it,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function decryptDoc(d){
    const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(d.iv)},cryptoKey,unb64(d.data));
    return migrate(JSON.parse(dec.decode(pt)));
  }
  /* The Identity type was removed. Old identities open as secure notes with their details written into the note,
     so nothing is lost; the conversion is saved the next time the vault is saved. */
  function migrate(list){
    const L={fullName:'Full name',dob:'Date of birth',ssn:'Social Security number',passport:'Passport number',license:'Driver’s license',phone:'Phone',email:'Email',address:'Address'};
    let n=0;
    list.forEach(e=>{
      if(e.type!=='identity') return;
      const lines=Object.entries(e.fields||{}).filter(([,v])=>v).map(([k,v])=>(L[k]||k)+': '+v);
      e.type='note'; e.notes=[lines.join('\n'),e.notes].filter(Boolean).join('\n\n'); delete e.fields; n++;
    });
    if(n) setTimeout(()=>notify('info','Identities moved to Secure notes',n+(n===1?' identity was':' identities were')+' converted. Their details are in the note text.'),0);
    return list;
  }
  /* ---------- session cache ----------
     The encrypted vault (exactly what Firestore stores) is kept in sessionStorage for this tab, so locking and
     unlocking again, or reloading, shows the unlock screen straight away instead of waiting on Firestore.
     Only ciphertext is cached: never the master password, the key or decrypted items. The cache ends when the tab
     closes and is wiped on sign-out. Firestore is still checked in the background, and newer data replaces the copy. */
  const CK='1key.vault.';
  const vaultFields=d=>d&&{salt:d.salt,iv:d.iv,data:d.data,iter:d.iter||ITER,version:d.version||0};
  function cacheVault(d){try{if(d&&auth.currentUser)sessionStorage.setItem(CK+auth.currentUser.uid,JSON.stringify(vaultFields(d)));}catch{}}
  function cachedVault(uid){try{const v=JSON.parse(sessionStorage.getItem(CK+uid)||'null');return v&&v.salt&&v.iv&&v.data&&Number.isInteger(v.version)?v:null;}catch{return null;}}
  function clearCache(){try{Object.keys(sessionStorage).filter(k=>k.startsWith(CK)).forEach(k=>sessionStorage.removeItem(k));}catch{}}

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
      version++;
      remote={salt:b64(salt),iv:b64(iv),data:b64(ct),iter,version}; cacheVault(remote);
      return true;
    }catch(e){
      if(e.message==='conflict'||e.code==='permission-denied'){
        try{const snap=await getDoc(ref);remote=snap.data();cacheVault(remote);entries=await decryptDoc(remote);version=remote.version;render();}catch(x){}
        toast('Another device saved changes first. Latest version loaded. Repeat your edit.');
        notify('warning','Save conflict','Another device saved first, so the latest vault was loaded. Repeat your last change.'+(e.code?'\n'+e.code:''));
      }else{toast('Not saved. Check your connection and try again.');notify('error','Couldn’t save to Firebase',describe(e));}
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
        notify('error','Google sign-in failed',describe(x));
        err.textContent=x.code==='auth/network-request-failed'?'Network error. Check your connection.':'Google sign-in failed. Try again.';
      }
    }
  };
  getRedirectResult(auth).catch(()=>{ $('siErr').textContent='Google sign-in failed. Try again.'; });
  const doSignOut=async()=>{clearCache();await signOut(auth);location.reload();};
  $('signOutBtn').onclick=doSignOut; $('signOut2').onclick=doSignOut;

  function denied(){
    clearCache(); signOut(auth); show('signin');
    $('siErr').textContent='Firestore denied access. Check the signed-in Google account and ensure the latest rules are deployed to the configured Firebase project.';
  }
  function prepareLock(user){
    const fresh=!remote;
    $('lockTitle').textContent=fresh?'Create your vault':'Unlock your vault';
    $('lockSub').textContent=fresh?'Choose a master password. It encrypts your vault on this device, and it can’t be recovered if you forget it, so pick one you’ll remember.':'Enter your master password to decrypt your vault on this device.';
    $('lockEmail').textContent=user.email||'Signed in'; $('lockAvatar').textContent=((user.email||'?')[0]).toUpperCase();
    $('mpMeter').classList.toggle('hidden',!fresh);
    $('lockHeroTitle').textContent=fresh?'Create your vault.':'Welcome back.';
    $('lockHeroText').textContent=fresh?'Your master password is the one password you’ll need to remember. Everything else lives in your vault.':'Your vault is locked on this device. Only your master password can open it.';
    $('featsUnlock').classList.toggle('hidden',fresh); $('featsCreate').classList.toggle('hidden',!fresh);
    setLabel($('lockBtn'),fresh?'Create vault':'Unlock',fresh?'check':'unlock');
    $('mpLabel').textContent=fresh?'New master password':'Master password';
    $('confirmWrap').classList.toggle('hidden',!fresh); $('mp2').required=fresh;
    $('mp').autocomplete='off';
    const em=user.email||''; $('who').textContent=em; $('avatar').textContent=(em[0]||'?').toUpperCase();
  }
  /* master password: show/hide and, when creating a vault, a strength meter */
  $('mpEye').onclick=()=>{const i=$('mp'),show=i.type==='password';i.type=show?'text':'password';$('mpEye').setAttribute('aria-label',show?'Hide password':'Show password');$('mpEye').title=$('mpEye').getAttribute('aria-label');i.focus();};
  function strength(p){
    if(!p) return 0;
    const kinds=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(r=>r.test(p)).length;
    let sc=(p.length>=8)+(p.length>=12)+(p.length>=16)+(kinds>=3);
    if(/^(.)\1+$/.test(p)||/^(password|123456|qwerty)/i.test(p)) sc=1;
    return Math.max(1,Math.min(4,sc));
  }
  $('mp').addEventListener('input',()=>{
    if($('mpMeter').classList.contains('hidden')) return;
    const sc=strength($('mp').value); $('mpMeter').dataset.s=sc;
    $('mpMeterT').textContent=['','Weak','Fair','Good','Strong'][sc];
  });
  $('year').textContent=new Date().getFullYear();
  /* Newer data from Firestore arrived after the cached copy was used. */
  async function applyRemote(fresh,user){
    const before=remote; remote=fresh; cacheVault(fresh);
    if(!cryptoKey){ if(!before!==!fresh&&!$('lock').classList.contains('hidden')) prepareLock(user); return; }
    if(!fresh||fresh.salt!==before?.salt){ notify('warning','Vault changed on another device','It was recreated or removed there, so this device locked.'); lock(); return; }
    try{ entries=await decryptDoc(fresh); version=fresh.version; render(); toast('Updated with changes from another device'); }
    catch(x){ notify('error','Couldn’t read the newer vault',describe(x)); lock(); }
  }
  onAuthStateChanged(auth,async user=>{
    if(!user){clearCache();show('signin');return;}
    const cached=cachedVault(user.uid);
    if(cached){
      remote=cached; prepareLock(user); show('lock'); $('mp').focus();
      getDoc(vaultRef()).then(snap=>{
        const fresh=snap.exists()?vaultFields(snap.data()):null;
        if(!fresh||!remote||fresh.version!==remote.version||fresh.iv!==remote.iv) applyRemote(fresh,user);
      }).catch(x=>{
        if(x.code==='permission-denied') denied();
        else notify('warning','Using the copy saved in this tab','Firestore couldn’t be reached, so newer changes from other devices may be missing. Saving needs a connection.\n'+describe(x));
      });
      return;
    }
    booting('Loading your vault');
    try{ const snap=await getDoc(vaultRef()); remote=snap.exists()?vaultFields(snap.data()):null; if(remote) cacheVault(remote); }
    catch(x){
      if(x.code==='permission-denied') denied();
      else{ show('signin'); $('siErr').textContent='Could not reach the vault. Check your connection and try again.'; notify('error','Couldn’t load the vault',describe(x)); }
      return;
    }
    prepareLock(user); show('lock'); $('mp').focus();
  });

  /* ---------- unlock (master password never leaves the device) ---------- */
  $('lockForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const pw=$('mp').value, err=$('lockErr'), fresh=!remote; err.textContent='';
    const btn=$('lockBtn'), label=btn.innerHTML; btn.disabled=true;
    btn.innerHTML='<span class="spin" aria-hidden="true"></span>'+(fresh?'Creating vault…':'Unlocking…');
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
    }finally{btn.disabled=false;btn.innerHTML=label;}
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
    check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    edit:SV+'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    archive:SV+'<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/></svg>',
    restore:SV+'<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/></svg>',
    trash:SV+'<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>',
    x:SV+'<path d="M6 6l12 12M18 6 6 18"/></svg>',
    xcircle:SV+'<circle cx="12" cy="12" r="8.5"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/></svg>',
    folder:SV+'<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/></svg>',
    folderPlus:SV+'<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/><path d="M12 10.5v5M9.5 13h5"/></svg>',
    folderOut:SV+'<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/><path d="M9.5 13h5"/></svg>',
    image:SV+'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
    unlock:SV+'<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/></svg>',
    wand:SV+'<path d="m4 20 10-10M15 4v3M13.5 5.5h3M19 9v3M17.5 10.5h3M9 3v2M8 4h2"/></svg>',
    sortAsc:SV+'<path d="M7 4v16M4 17l3 3 3-3M13 6h4M13 11h6M13 16h8"/></svg>',
    sortDesc:SV+'<path d="M7 4v16M4 17l3 3 3-3M13 6h8M13 11h6M13 16h4"/></svg>',
    stack:SV+'<path d="M12 4 3 8.5l9 4.5 9-4.5zM3 13l9 4.5 9-4.5"/></svg>',
    selectAll:SV+'<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="m8 12.2 2.8 2.8L16 9.5"/></svg>',
    gear:SV+'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    search:SV+'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    filter:SV+'<path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    grid:SV+'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
    download:SV+'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 15v4h14v-4"/></svg>',
    upload:SV+'<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v4h14v-4"/></svg>',
    plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
  };
  function iconBtn(icon,label,onclick){const b=el('button','icon');b.type='button';b.innerHTML=IC[icon];b.setAttribute('aria-label',label);b.title=label;b.onclick=onclick;return b;}
  /* Every button has an icon and a label; setLabel changes the label without losing the icon. */
  function textBtn(cls,label,onclick,icon){const b=el('button','btn '+cls);b.type='button';if(icon)b.innerHTML=IC[icon];b.appendChild(el('span',null,label));b.onclick=onclick;return b;}
  function setLabel(b,label,icon){if(icon)b.innerHTML=IC[icon]+'<span></span>';let sp=b.querySelector('span:not(.fcount)');if(!sp){sp=el('span');b.appendChild(sp);}sp.textContent=label;}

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
  const groupAccounts=g=>entries.filter(a=>gk(a)===(g.nk||g.k));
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
      img.onerror=()=>{
        iconState.set(url,false);res(false);
        const names=[...new Set(entries.filter(e=>e.icon===url).map(e=>e.subject.trim()))];
        notify('warning','Icon didn’t load'+(names.length?' for '+names.slice(0,3).join(', ')+(names.length>3?' and '+(names.length-3)+' more':''):''),url.startsWith('data:')?'Embedded data:image link':url);
      };
      img.src=url;
    });
    iconState.set(url,p); return p;
  }
  /* Builds the icon square and reports the colors to use through apply(colors). */
  function iconMark(name,icon,color,apply){
    const ico=el('span','ico'); ico.setAttribute('aria-hidden','true');
    const bg=color?colorsFor(color):null;
    const showMono=()=>{ico.textContent=monogram(name);ico.dataset.mode='mono';apply(bg||monoColors(name));};
    const showImg=()=>{const img=new Image();img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.src=icon;ico.textContent='';ico.appendChild(img);ico.dataset.mode='img';apply(bg||NEUTRAL);};
    const state=icon?iconState.get(icon):false;
    if(!icon||state===false){showMono();return ico;}
    if(state===true){showImg();return ico;}
    /* Not checked yet this session: show the image right away (the browser's HTTP cache usually has it, so there is
       no flash of initials after a reload), and fall back to initials if it turns out to be broken. */
    showImg(); const img=ico.querySelector('img');
    img.addEventListener('error',()=>{if(ico.contains(img))showMono();},{once:true});
    loadIcon(icon).then(ok=>{if(!ok&&ico.contains(img))showMono();});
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
    note:{label:'Secure note',plural:'Secure notes',short:'Notes',noun:'secure note',icon:'note',nameLabel:'Title',namePh:'e.g. Wi-Fi and alarm codes',notesPh:'Write anything you want kept private',fields:[]}
  };
  const TYPE_ORDER=['login','card','bank','note'];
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
      case 'note':return 'Secure note';
      default:return e.user||'No username';
    }
  }
  /* ---------- view state ---------- */
  let view='all', openId=null, layout='grid';
  let selecting=false; const picked=new Set(); // ids of selected items
  try{ if(localStorage.getItem('1key.layout')==='list') layout='list'; }catch(e){}
  const gk=e=>typeOf(e)+':'+e.subject.trim().toLowerCase();
  const byName=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});

  const folderOf=v=>v.startsWith('folder:')?v.slice(7):null;
  function paintNavCurrent(){
    document.querySelectorAll('[data-view]').forEach(b=>{b.dataset.view===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');});
    folderOf(view)?$('foldersBtnM').setAttribute('aria-current','page'):$('foldersBtnM').removeAttribute('aria-current');
  }
  function setView(v){
    if(!folderOf(v)) filt.flags.delete('archived');
    view=v; closeSheet(true); picked.clear(); if(filterOpen()) setFilterOpen(false);
    paintNavCurrent();
    render(); window.scrollTo({top:0}); document.querySelector('.scroll')?.scrollTo({top:0});
  }
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  $('chips').querySelectorAll('button').forEach(b=>b.onclick=()=>{filt.types.clear();if(b.dataset.type)filt.types.add(b.dataset.type);render();if(filterOpen())buildFilter();});
  function setLayout(l){layout=l;try{localStorage.setItem('1key.layout',l);}catch(e){}render();}
  document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>setLayout(b.dataset.layout));

  /* ---------- filters ----------
     Type, folder and "show only" checks narrow the grid; sort orders it. Counts next to each option are tiles in the
     current page, so they match what you'll see. Checks combine with "all" (every check must match) or "any". */
  const filt={types:new Set(),folders:new Set(),flags:new Set(),sort:'az',match:'all'};
  let reuse=new Map();
  const pwClasses=p=>[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(r=>r.test(p)).length;
  function expEnd(e){const m=/^(\d{2})\/(\d{2})$/.exec(fv(e,'exp'));return m?new Date(2000+ +m[2],+m[1],0,23,59,59):null;}
  const DAY=864e5;
  const FLAGS=[
    {k:'archived',group:'Status',label:'Archived',hint:'Archived items in this folder',folderOnly:true,status:true,test:e=>!!e.archived},
    {k:'reused',group:'Security',label:'Reused password',hint:'Same password as another login',test:e=>typeOf(e)==='login'&&!!e.pass&&(reuse.get(e.pass)||0)>1},
    {k:'weak',group:'Security',label:'Weak password',hint:'Short, or uses few kinds of characters',test:e=>typeOf(e)==='login'&&!!e.pass&&(e.pass.length<10||(pwClasses(e.pass)<3&&e.pass.length<16))},
    {k:'nopass',group:'Security',label:'No password',test:e=>typeOf(e)==='login'&&!e.pass},
    {k:'expired',group:'Security',label:'Card expired',test:e=>typeOf(e)==='card'&&!!expEnd(e)&&expEnd(e)<Date.now()},
    {k:'expiring',group:'Security',label:'Card expiring soon',hint:'Within the next 90 days',test:e=>{const d=typeOf(e)==='card'&&expEnd(e);return !!d&&d>=Date.now()&&d-Date.now()<90*DAY;}},
    {k:'nouser',group:'Details',label:'No username',test:e=>typeOf(e)==='login'&&!e.user},
    {k:'notes',group:'Details',label:'Has notes',test:e=>!!(e.notes||'').trim()},
    {k:'noicon',group:'Details',label:'No icon',test:e=>!entries.some(a=>gk(a)===gk(e)&&a.icon)},
    {k:'multi',group:'Details',label:'Several under one name',hint:'Names with more than one item',test:e=>entries.filter(a=>gk(a)===gk(e)&&!!a.archived===!!e.archived).length>1}
  ];
  const SORTS=[['az','Name A–Z','sortAsc'],['za','Name Z–A','sortDesc'],['most','Most items','stack']];
  const filterable=()=>view==='all'||view==='archived'||view.startsWith('folder:');
  const checks=()=>[...filt.flags].filter(k=>k!=='archived');
  /* "x of y" counts: filters other than the folder's Archived switch */
  const filtering=()=>filterable()&&(filt.types.size>0||(!folderOf(view)&&filt.folders.size>0)||checks().length>0);
  const anyFilter=()=>filtering()||(!!folderOf(view)&&filt.flags.has('archived'));
  const filterCount=()=>filterable()?filt.types.size+(folderOf(view)?0:filt.folders.size)+filt.flags.size+(filt.sort!=='az'?1:0):0;
  function countReuse(){reuse=new Map();entries.forEach(e=>{if(typeOf(e)==='login'&&e.pass)reuse.set(e.pass,(reuse.get(e.pass)||0)+1);});}
  /* Archived items show on the Archived page, or in a folder when Filter > Archived is on. A view never mixes the two,
     so a selection is always all active (Archive) or all archived (Restore). */
  const archivedMode=()=>view==='archived'||(!!folderOf(view)&&filt.flags.has('archived'));
  function inCurrentView(e){const fo=folderOf(view);return (archivedMode()?!!e.archived:!e.archived)&&(!fo||e.folder===fo);}
  function passFilter(e,skip){
    if(!filterable()) return true;
    if(skip!=='types'&&filt.types.size&&!filt.types.has(typeOf(e))) return false;
    if(skip!=='folders'&&!folderOf(view)&&filt.folders.size&&!filt.folders.has(e.folder||'')) return false;
    if(skip!=='flags'){
      const ks=checks(); if(ks.length){
        const hit=k=>FLAGS.find(x=>x.k===k).test(e);
        if(filt.match==='any'?!ks.some(hit):!ks.every(hit)) return false;
      }
    }
    return true;
  }
  function clearFilters(){filt.types.clear();filt.folders.clear();filt.flags.clear();filt.sort='az';filt.match='all';}
  function sortGroups(list){
    const s=filterable()?filt.sort:'az';
    return list.sort((a,b)=>s==='za'?byName(b.name,a.name):s==='most'?(b.accts.length-a.accts.length)||byName(a.name,b.name):byName(a.name,b.name));
  }

  function visibleGroups(){
    const q=$('q').value.trim().toLowerCase();
    const fo=folderOf(view);
    const inView=e=>inCurrentView(e)&&(view==='all'||view==='archived'||!!fo||typeOf(e)===view);
    const text=e=>[e.subject,e.user,e.notes,fv(e,'holder'),fv(e,'acctType'),typeOf(e)==='card'?cardBrand(fv(e,'number')):''].join(' ').toLowerCase();
    countReuse();
    const hits=entries.filter(e=>inView(e)&&passFilter(e)&&(!q||text(e).includes(q)));
    const groups=new Map();
    hits.forEach(e=>{const k=gk(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);});
    return sortGroups([...groups.entries()].map(([k,accts])=>({k,nk:gk(accts[0]),archived:accts.every(a=>a.archived),accts:accts.sort((a,b)=>Number(!!b.primary)-Number(!!a.primary)||byName(summary(a),summary(b))),name:accts[0].subject.trim(),type:typeOf(accts[0])})) );
  }

  function render(){
    const q=$('q').value.trim().toLowerCase(), grid=$('grid'); grid.textContent='';
    grid.className='grid'+(layout==='list'?' list':'')+(selecting?' selecting':'');
    document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.layout===layout));
    const active=entries.filter(e=>!e.archived), nAll=active.length, nArch=entries.length-nAll;
    $('nAll').textContent=nAll||''; $('nArch').textContent=nArch||'';
    const fo=folderOf(view);
    $('viewTitle').textContent=view==='archived'?'Archived':view==='all'?'All items':fo?fo:TYPES[view].plural;
    $('folderSettings').classList.toggle('hidden',!fo);
    renderFolders();
    $('chips').querySelectorAll('button').forEach(b=>{const t=b.dataset.type;b.setAttribute('aria-pressed',t?filt.types.size===1&&filt.types.has(t):!filt.types.size);});
    const groups=visibleGroups();
    const n=groups.reduce((s,g)=>s+g.accts.length,0);
    const total=filtering()?entries.filter(inCurrentView).length:null;
    const arcF=!!folderOf(view)&&archivedMode();
    $('count').textContent=total!==null?n+' of '+total+(arcF?' archived items':' items'):n+(arcF?(n===1?' archived item':' archived items'):(n===1?' item':' items'));
    paintFilterBar();

    if(!groups.length){
      const box=el('div','empty');
      const T=TYPES[view];
      const folderAllArchived=fo&&!archivedMode()&&entries.some(e=>e.archived&&e.folder===fo);
      const [icon,title,msg]=
        q?['search','No results','Nothing matches “'+$('q').value.trim()+'”. Search looks in names, usernames, cardholder names and notes.']:
        anyFilter()?['filter','No matches','Nothing matches these filters. Try removing one.']:
        view==='archived'?['archive','Nothing archived','Archive an item to keep it out of your main list without deleting it.']:
        folderAllArchived?['archive','Everything here is archived','Choose Filter, then Archived, to see this folder’s archived items.']:
        !entries.length?['key','Your vault is empty','Add a login, card, bank account or note to get started.']:
        T&&!entries.some(e=>typeOf(e)===view)?['grid','No '+T.plural.toLowerCase()+' yet','Add one to see it here.']:
        ['archive','Everything is archived','Open Archived to see your items.'];
      const ei=el('span','empty-i'); ei.innerHTML=IC[icon]; box.appendChild(ei);
      box.appendChild(el('h3',null,title));
      box.appendChild(el('p',null,msg));
      if(anyFilter()){const b=textBtn('ghost','Clear filters',()=>{clearFilters();render();},'xcircle');box.appendChild(b);}
      if(!q&&view!=='archived'&&(!entries.length||(TYPES[view]&&!entries.some(e=>typeOf(e)===view)))){const b=textBtn('',TYPES[view]?'Add '+TYPES[view].noun:'Add item',()=>openDlg(),'plus');box.appendChild(b);}
      grid.appendChild(box);
    }
    groups.forEach(g=>{
      const t=el('button','tile'); t.type='button'; t.dataset.k=g.k;
      if(g.archived) t.classList.add('arch');
      t.setAttribute('aria-label',g.name+', '+TYPES[g.type].label+(g.accts.length>1?', '+g.accts.length+' items':''));
      t.appendChild(iconMark(g.name,groupIcon(g),groupColor(g),c=>paint(t,c)));
      const tx=el('span','tx');
      tx.appendChild(el('span','nm',g.name));
      tx.appendChild(el('span','sub',g.accts.length>1?g.accts.length+' '+(g.type==='login'?'accounts':'items'):summary(g.accts[0])));
      t.appendChild(tx);
      const meta=el('span','meta');
      if(!TYPES[view]){const c=el('span','chip kind');c.innerHTML=IC[TYPES[g.type].icon];c.title=TYPES[g.type].label;meta.appendChild(c);}
      if(g.accts.length>1){const c=el('span','chip count');c.innerHTML=IC.user;c.append(String(g.accts.length));meta.appendChild(c);}
      t.appendChild(meta);
      if(q&&!g.name.toLowerCase().includes(q)){const m=g.accts.some(a=>(a.user||'').toLowerCase().includes(q))?'Username match':'Details match';t.appendChild(el('span','chip found',m));}
      const chev=el('span','chev');chev.innerHTML=IC.chev;t.appendChild(chev);
      const chk=el('span','check');chk.innerHTML=IC.check;chk.setAttribute('aria-hidden','true');t.prepend(chk);
      if(selecting){const on=g.accts.every(a=>picked.has(a.id));t.setAttribute('aria-pressed',on);}
      t.onclick=()=>{
        if(!selecting){openSheet(g.k);return;}
        const on=!g.accts.every(a=>picked.has(a.id));
        g.accts.forEach(a=>on?picked.add(a.id):picked.delete(a.id));
        t.setAttribute('aria-pressed',on); paintBulk();
      };
      grid.appendChild(t);
    });
    if(openId) renderSheet(groups);
    if(selecting) paintBulk();
  }

  function paintFilterBar(){
    const on=filterable(), n=filterCount();
    $('filterBtn').classList.toggle('hidden',!on);
    $('filterCount').textContent=n; $('filterCount').classList.toggle('hidden',!n);
    $('filterBtn').setAttribute('aria-label',n?'Filter, '+n+' active':'Filter');
    const bar=$('activeF'); bar.textContent='';
    const pills=[];
    if(on){
      filt.types.forEach(t=>pills.push([TYPES[t].plural,()=>filt.types.delete(t)]));
      if(!folderOf(view)) filt.folders.forEach(f=>pills.push([f?'Folder: '+f:'No folder',()=>filt.folders.delete(f)]));
      filt.flags.forEach(k=>{const f=FLAGS.find(x=>x.k===k);if(f&&(!f.folderOnly||folderOf(view)))pills.push([f.label,()=>filt.flags.delete(k)]);});
      if(checks().length>1&&filt.match==='any') pills.push(['Match any',()=>{filt.match='all';}]);
      if(filt.sort!=='az') pills.push([SORTS.find(x=>x[0]===filt.sort)[1],()=>{filt.sort='az';}]);
    }
    pills.forEach(([label,off])=>{const b=el('button','af');b.type='button';b.append(label);b.insertAdjacentHTML('beforeend',IC.close);b.setAttribute('aria-label','Remove filter: '+label);b.onclick=()=>{off();render();if(filterOpen())buildFilter();};bar.appendChild(b);});
    if(pills.length>1){const c=el('button','af-clear');c.innerHTML=IC.xcircle;c.appendChild(el('span',null,'Clear all'));c.type='button';c.onclick=()=>{clearFilters();render();if(filterOpen())buildFilter();};bar.appendChild(c);}
    bar.classList.toggle('hidden',!pills.length);
  }
  const filterOpen=()=>!$('filterPop').classList.contains('hidden');
  /* tiles in this page that an option would show on its own (other sections still apply) */
  function tilesFor(skip,test){
    return new Set(entries.filter(e=>(test.status?true:inCurrentView(e))&&passFilter(e,skip)&&test(e)).map(gk)).size;
  }
  function section(title,extra){const sec=el('section','sec'),h=el('h4',null,title);if(extra)h.appendChild(extra);sec.appendChild(h);return sec;}
  function chip(label,icon,count,pressed,onclick,radio){
    const b=el('button','chip2'+(count===0?' zero':'')); b.type='button';
    if(icon) b.innerHTML=IC[icon];
    b.appendChild(el('span','t',label)); if(count!=null) b.appendChild(el('span','c',String(count)));
    if(radio){b.setAttribute('role','radio');b.setAttribute('aria-checked',pressed);}else b.setAttribute('aria-pressed',pressed);
    b.onclick=onclick; return b;
  }
  function refreshFilter(){render();buildFilter();}
  function buildFilter(){
    countReuse();
    const body=$('fpBody'), keep=body.scrollTop; body.textContent='';
    const fo=folderOf(view);
    // type
    const st=section('Type'), ct=el('div','chips2'); st.appendChild(ct);
    TYPE_ORDER.forEach(t=>ct.appendChild(chip(TYPES[t].short||TYPES[t].plural,TYPES[t].icon,tilesFor('types',e=>typeOf(e)===t),filt.types.has(t),()=>{filt.types.has(t)?filt.types.delete(t):filt.types.add(t);refreshFilter();})));
    body.appendChild(st);
    // folder (not on a folder's own page)
    const names=folderNames();
    if(!fo&&names.length){
      const sf=section('Folder'), cf=el('div','chips2'); sf.appendChild(cf);
      [...names,''].forEach(f=>cf.appendChild(chip(f||'No folder',f?'folder':'folderOut',tilesFor('folders',e=>(e.folder||'')===f),filt.folders.has(f),()=>{filt.folders.has(f)?filt.folders.delete(f):filt.folders.add(f);refreshFilter();})));
      body.appendChild(sf);
    }
    // show only
    let mini=null;
    if(checks().length>1){
      mini=el('span','mini'); mini.setAttribute('role','group'); mini.setAttribute('aria-label','Match');
      [['all','Match all'],['any','Match any']].forEach(([k,l])=>{const b=el('button',null,l);b.type='button';b.setAttribute('aria-pressed',filt.match===k);b.onclick=()=>{filt.match=k;refreshFilter();};mini.appendChild(b);});
    }
    const so=section('Show only',mini), list=el('div','checks'); so.appendChild(list);
    let group='';
    FLAGS.filter(f=>!f.folderOnly||fo).forEach(f=>{
      if(f.group!==group){group=f.group;const g=el('div','fgroup',group);list.appendChild(g);}
      const n=f.status?new Set(entries.filter(e=>e.archived&&e.folder===fo&&passFilter(e,'flags')).map(gk)).size:tilesFor('flags',f.test);
      const l=el('label','check'+(n===0?' zero':'')), c=el('input'); c.type='checkbox'; c.checked=filt.flags.has(f.k);
      c.onchange=()=>{c.checked?filt.flags.add(f.k):filt.flags.delete(f.k);refreshFilter();};
      const t=el('span','t',f.label); if(f.hint) t.appendChild(el('small',null,f.hint));
      l.append(c,t,el('span','c',String(n))); list.appendChild(l);
    });
    body.appendChild(so);
    // sort
    const ss=section('Sort'), cs=el('div','chips2'); cs.setAttribute('role','radiogroup'); cs.setAttribute('aria-label','Sort'); ss.appendChild(cs);
    SORTS.forEach(([k,label,icon])=>cs.appendChild(chip(label,icon,null,filt.sort===k,()=>{filt.sort=k;refreshFilter();},true)));
    body.appendChild(ss);
    body.scrollTop=keep;
    // header + footer reflect the result
    const shown=visibleGroups().reduce((c,g)=>c+g.accts.length,0), total=entries.filter(inCurrentView).length;
    $('fpSub').textContent=anyFilter()?'Showing '+shown+' of '+total+(fo&&archivedMode()?' archived':'')+' items':'Showing all '+total+(fo&&archivedMode()?' archived':'')+' items';
    setLabel($('fpDone'),shown===1?'Show 1 item':'Show '+shown+' items');
    $('fpClear').disabled=!filterCount();
  }
  function setFilterOpen(open){
    if(open&&selecting) setSelecting(false);
    $('filterPop').classList.toggle('hidden',!open); $('fpScrim').classList.toggle('hidden',!open);
    $('filterBtn').setAttribute('aria-expanded',open);
    if(open){buildFilter();fitFilter();$('fpClose').focus();}
  }
  /* Desktop: the panel runs from under the Filter button to the bottom of the window, keeping the page's bottom margin. */
  function fitFilter(){
    const pop=$('filterPop');
    if(!filterOpen()||!matchMedia('(min-width:861px)').matches){pop.style.height='';pop.style.maxHeight='';return;}
    pop.style.maxHeight='none';
    const top=$('filterBtn').getBoundingClientRect().bottom+8; // panel sits 8px under the button (see .filterpop)
    pop.style.height=Math.max(320,innerHeight-top-24)+'px';
  }
  addEventListener('resize',fitFilter);
  $('filterBtn').onclick=()=>setFilterOpen(!filterOpen());
  $('fpDone').onclick=$('fpClose').onclick=()=>{setFilterOpen(false);$('filterBtn').focus();};
  $('fpClear').onclick=()=>{clearFilters();refreshFilter();};
  $('fpScrim').onclick=()=>setFilterOpen(false);
  document.addEventListener('pointerdown',e=>{if(filterOpen()&&!e.target.closest('#filterPop,#filterBtn,#fpScrim'))setFilterOpen(false);});

  /* ---------- select mode ---------- */
  const SELECT_ICON=$('selectBtn').querySelector('svg').outerHTML;
  const visibleIds=()=>visibleGroups().flatMap(g=>g.accts.map(a=>a.id));
  function setSelecting(on){
    selecting=on; picked.clear();
    document.body.classList.toggle('selecting',on);
    $('selectBtn').setAttribute('aria-pressed',on); $('selectBtn').setAttribute('aria-label',on?'Cancel selecting':'Select'); $('selectBtn').innerHTML=(on?IC.close:SELECT_ICON)+'<span>'+(on?'Cancel':'Select')+'</span>';
    $('bulkbar').classList.toggle('hidden',!on);
    if(on) closeSheet(true);
    resetBulkDelete(); render();
  }
  function paintBulk(){
    const vis=new Set(visibleIds()); [...picked].forEach(id=>{if(!vis.has(id))picked.delete(id);});
    const n=picked.size;
    $('bulkCount').textContent=n+' selected';
    setLabel($('bulkAll'),n&&n===vis.size?'Select none':'Select all',n&&n===vis.size?'xcircle':'selectAll');
    const restore=archivedMode();
    setLabel($('bulkArchive'),restore?'Restore':'Archive',restore?'restore':'archive');
    $('bulkArchive').setAttribute('aria-label',restore?'Restore':'Archive');
    ['bulkArchive','bulkDelete','bulkFolder'].forEach(id=>$(id).disabled=!n);
    if(!n) resetBulkDelete();
  }
  function resetBulkDelete(){const b=$('bulkDelete');delete b.dataset.sure;b.classList.remove('sure');setLabel(b,'Delete');}
  $('selectBtn').onclick=()=>setSelecting(!selecting);
  $('bulkDone').onclick=()=>setSelecting(false);
  $('bulkAll').onclick=()=>{const ids=visibleIds();if(picked.size===ids.length)picked.clear();else ids.forEach(id=>picked.add(id));render();};
  async function bulkSetArchived(on){
    const list=entries.filter(e=>picked.has(e.id)&&!!e.archived!==on), n=list.length; if(!n) return;
    list.forEach(e=>{if(on)e.archived=true;else delete e.archived;});
    const folders=[...new Set(list.map(e=>e.folder).filter(Boolean))];
    const ok=await persist(); setSelecting(false);
    if(ok) toast((on?'Archived ':'Restored ')+plural(n,'item','items')+(folders.length===1&&!folderOf(view)?(on?'. Still in ':' to ')+folders[0]:''));
  }
  $('bulkArchive').onclick=()=>bulkSetArchived(!archivedMode());
  $('bulkDelete').onclick=async()=>{
    const b=$('bulkDelete'), n=picked.size;
    if(!b.dataset.sure){b.dataset.sure=1;b.classList.add('sure');setLabel(b,'Delete '+n+'?');return;}
    entries=entries.filter(e=>!picked.has(e.id));
    const ok=await persist(); setSelecting(false);
    if(ok) toast('Deleted '+n+(n===1?' item':' items'));
  };

  /* ---------- details sheet (overlays the grid, never resizes it) ---------- */
  /* Hidden values are drawn with a read-only password field, so the dots are exactly the ones you see when typing a password.
     Masked numbers (cards, accounts) show dots for everything except the last four digits. */
  function dots(n,label){
    const i=el('input','val pw'); i.type='password'; i.readOnly=true; i.tabIndex=-1; i.autocomplete='off';
    i.value='x'.repeat(n); i.setAttribute('aria-label',label+' (hidden)');
    i.style.width='calc('+n+'ch + '+(n*0.12).toFixed(2)+'em)';
    return i;
  }
  function field(label,value,opts={}){
    const row=el('div','row'); row.appendChild(el('div','k',label));
    const v=el('div','v'), box=el('div','secretbox'); v.appendChild(box);
    let shown=!(opts.secret||opts.mask);
    const draw=()=>{
      box.textContent='';
      if(!value){box.appendChild(el('div','val none','None'));return;}
      if(shown){box.appendChild(el('div','val'+(opts.notes?' notes':'')+(opts.plain?' plain':''),opts.show?opts.show(value):value));return;}
      if(opts.mask){const d=digits(value);box.append(dots(Math.max(4,d.length-4),label),el('span','val tail',last4(value)));}
      else box.appendChild(dots(opts.notes?12:Math.min(Math.max(value.length,8),24),label));
    };
    draw();
    if(value){
      if(opts.secret||opts.mask){const s=iconBtn('eye','Show '+label.toLowerCase(),()=>{shown=!shown;s.innerHTML=IC[shown?'eyeOff':'eye'];const l=(shown?'Hide ':'Show ')+label.toLowerCase();s.setAttribute('aria-label',l);s.title=l;draw();});v.appendChild(s);}
      if(!opts.notes||opts.secret){
        const out=opts.copy==='digits'?digits(value):value;
        v.appendChild(iconBtn('copy','Copy '+label.toLowerCase(),async()=>{try{await navigator.clipboard.writeText(out);toast(label+' copied');}catch(e){toast('Copy is blocked. Use Show instead.');notify('warning','Clipboard blocked',describe(e));}}));
      }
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
    a.appendChild(textBtn('ghost sm','Edit',()=>openDlg(e),'edit'));
    a.appendChild(textBtn('ghost sm','Settings',()=>openItemSettings(e),'gear'));
    frag.appendChild(a); return frag;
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
    h.appendChild(iconMark(g.name,groupIcon(g),groupColor(g),c=>paint(h,c)));
    const t=el('div','t'); const h3=el('h3',null,g.name); h3.id='sheetTitle'; t.appendChild(h3);
    const fs=[...new Set(g.accts.map(a=>a.folder).filter(Boolean))];
    const bits=[g.accts.length>1?g.accts.length+' '+TYPES[g.type].plural.toLowerCase():TYPES[g.type].label, g.archived?'Archived':'', fs.length===1?'in '+fs[0]:fs.length>1?'in '+fs.length+' folders':''].filter(Boolean);
    t.appendChild(el('p',null,bits.join(', ')));
    h.appendChild(t);
    h.appendChild(iconBtn('image','Icon and color',()=>openLook(g.nk||g.k)));
    h.appendChild(Object.assign(iconBtn('close','Close',()=>closeSheet()),{className:'icon close'}));
    sheet.appendChild(h);
    const b=el('div','pb');
    b.appendChild(g.accts.length>1?accordion(g.accts):acctBlock(g.accts[0]));
    if(view!=='archived'&&g.type!=='note'){const add=textBtn('ghost addmore','Add another '+TYPES[g.type].noun+' here',()=>openDlg(null,g.name,{icon:groupIcon(g),color:groupColor(g),type:g.type}),'plus');b.appendChild(add);}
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
  /* Esc locks the vault; Esc twice (within 0.6s) signs out. Esc first closes the filter panel or leaves select mode. */
  let escapeTimer=null;
  document.addEventListener('keydown',e=>{
    if($('vault').classList.contains('hidden')||document.querySelector('dialog[open]')) return;
    if(e.key==='Escape'){
      if(e.repeat) return;
      e.preventDefault();
      if(filterOpen()){setFilterOpen(false);$('filterBtn').focus();return;}
      if(selecting){setSelecting(false);return;}
      if(escapeTimer!==null){
        clearTimeout(escapeTimer); escapeTimer=null;
        doSignOut().catch(()=>toast('Sign out failed. Try again.'));
      }else{
        toast('Locking. Press Esc again to sign out');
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
  function revealBtn(inp,label){
    const b=iconBtn('eye','Show '+label.toLowerCase(),()=>{
      const show=inp.type==='password'; inp.type=show?'text':'password';
      b.innerHTML=IC[show?'eyeOff':'eye']; const l=(show?'Hide ':'Show ')+label.toLowerCase(); b.setAttribute('aria-label',l); b.title=l; inp.focus();
    });
    b.classList.add('eye'); return b;
  }
  const passEye=revealBtn($('f-pass'),'password'); $('f-pass').parentNode.appendChild(passEye);
  function resetPassEye(){$('f-pass').type='password';passEye.innerHTML=IC.eye;passEye.setAttribute('aria-label','Show password');passEye.title='Show password';}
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
      if(f.secret||f.mask){inp.type='password';inp.autocomplete='off';}
      if(f.fmt) inp.addEventListener('input',()=>{inp.value=FMT[f.fmt](inp.value);inp.setCustomValidity('');});
      if(f.upper) inp.addEventListener('input',()=>{const p=inp.selectionStart;inp.value=inp.value.toUpperCase();inp.setSelectionRange(p,p);});
      if(f.secret||f.mask){const r=el('div','reveal');r.appendChild(inp);r.appendChild(revealBtn(inp,f.label));w.appendChild(r);}
      else w.appendChild(inp);
      box.appendChild(w);
    });
  }
  function setFormType(t,keepValues){
    const T=TYPES[t], prev=formType; formType=t;
    typePicker.querySelectorAll('.typebtn').forEach(b=>{const on=b.dataset.type===t;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1;});
    $('dlgTitle').textContent=(editing?'Edit ':'Add ')+T.noun;
    $('dlgSub').textContent=editing?'Changes are encrypted before they’re saved.':'Choose a type, then fill in what you have. Only the name is required.';
    $('f-subjectLabel').textContent=T.nameLabel; $('f-subject').placeholder=T.namePh;
    $('f-login').classList.toggle('hidden',t!=='login');
    $('f-notesLabel').textContent=t==='note'?'Note':'Notes';
    $('f-notes').placeholder=T.notesPh; $('f-notes').rows=t==='note'?8:3; $('f-notes').classList.toggle('big',t==='note');
    if(!keepValues||prev!==t) buildExtra(t,editing&&typeOf(editing)===t?editing.fields:null);
    refreshPassSuggestion(); dupCheck(); refreshNameSuggestion();
  }
  function openDlg(e,subject,look){
    editing=e||null;
    $('f-subject').value=e?e.subject:(subject||''); $('f-user').value=e?e.user:'';
    refreshNameSuggestion();

    $('f-pass').value=e?e.pass:''; $('f-notes').value=e?e.notes:'';
    typePicker.classList.toggle('hidden',!!e); resetPassEye();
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
    const m=iconMark(lookName||'?',icon,color,c=>paint(box,c));
    box.textContent=''; box.appendChild(m);
    if(icon&&iconState.get(icon)!==true) loadIcon(icon).then(ok=>{if(normalizeIcon($('f-icon').value)===icon)$('f-iconNote').textContent=ok?'':'That image didn’t load. Check that the link points straight to an image.';});
    else $('f-iconNote').textContent='';
  }
  let previewT=null;
  $('f-icon').addEventListener('input',()=>{$('f-icon').setCustomValidity('');clearTimeout(previewT);previewT=setTimeout(drawPreview,350);});
  $('f-color').addEventListener('input',()=>{$('f-color').setCustomValidity('');syncPicker();drawPreview();});
  $('f-colorpick').addEventListener('input',()=>{$('f-color').value=$('f-colorpick').value;$('f-color').setCustomValidity('');syncPicker();drawPreview();});
  $('f-colorclear').onclick=()=>{$('f-color').value='';syncPicker();drawPreview();$('f-color').focus();};

  $('addBtn').onclick=()=>openDlg(); $('addBtnM').onclick=()=>openDlg();
  $('cancelEntry').onclick=()=>$('dlg').close(); $('closeEntry').onclick=()=>$('dlg').close();
  $('entryForm').addEventListener('submit',async event=>{
    event.preventDefault();
    const t=editing?typeOf(editing):formType;
    const exp=$('x-exp');
    if(exp&&exp.value){const m=+exp.value.slice(0,2);if(exp.value.length!==5||m<1||m>12){exp.setCustomValidity('Use MM/YY, such as 08/29.');exp.reportValidity();return;}}
    const data={type:t,subject:$('f-subject').value.trim(),notes:$('f-notes').value.trim()};
    if(t==='login'){data.user=$('f-user').value.trim();data.pass=$('f-pass').value;}
    else{data.fields={};TYPES[t].fields.forEach(f=>{const v=$('x-'+f.k).value.trim();if(v)data.fields[f.k]=v;});}
    if(!data.subject) return;
    data.updated=Date.now();
    if(editing) Object.assign(editing,data);
    else{ editing={id:crypto.randomUUID(),...data}; entries.push(editing); }
    /* Icon and color belong to the name: an item joining a name takes that name's look. */
    const nameKey=gk(editing), sib=entries.find(a=>a!==editing&&gk(a)===nameKey&&(a.icon||a.color));
    if(sib){editing.icon=sib.icon||'';editing.color=sib.color||'';}
    if(!editing.folder&&folderOf(view)) editing.folder=folderOf(view);
    $('dlg').close();
    const target=editing.archived?'archived':(view==='all'||folderOf(view)?view:'all');
    if(view!==target) setView(target);
    openId=gk(editing); openAcct=editing.id; $('q').value=''; await persist(); render(); openSheet(openId); toast(TYPES[t].label+' saved');
  });



  /* ---------- item settings: folder, archive and delete for one item ---------- */
  let isetItem=null;
  function isetRow(icon,label,value,onclick,cls){
    const b=el('button','fitem'+(cls?' '+cls:'')); b.type='button'; b.innerHTML=IC[icon];
    b.appendChild(el('span','fi-t',label)); if(value!=null) b.appendChild(el('span','n',value));
    b.onclick=onclick; return b;
  }
  function openItemSettings(e){
    isetItem=e; $('isetTitle').textContent=e.subject.trim();
    $('isetSub').textContent=TYPES[typeOf(e)].label+(typeOf(e)==='login'&&e.user?', '+e.user:typeOf(e)!=='login'&&typeOf(e)!=='note'?', '+summary(e):'')+(e.archived?', archived':'');
    const box=$('isetList'); box.textContent='';
    box.appendChild(isetRow('folder',e.folder?'Move to another folder':'Move to folder',e.folder||'None',()=>{$('iset').close();openFolderFor([e.id]);}));
    box.appendChild(isetRow(e.archived?'restore':'archive',e.archived?'Restore':'Archive',null,async()=>{
      $('iset').close();
      const on=!e.archived; if(on)e.archived=true;else delete e.archived;
      const ok=await persist(); render(); if(!ok) return;
      const fo=folderOf(view);
      if(on) toast(e.folder?(fo?'Archived. Filter by Archived to see it here':'Archived. Still in '+e.folder):'Archived');
      else toast(e.folder&&!fo?'Restored to '+e.folder:'Restored');
    }));
    const del=isetRow('trash','Delete',null,async()=>{
      if(!del.dataset.sure){del.dataset.sure=1;del.classList.add('sure');del.querySelector('.fi-t').textContent='Tap again to delete';setTimeout(()=>{if(del.isConnected&&del.dataset.sure){delete del.dataset.sure;del.classList.remove('sure');del.querySelector('.fi-t').textContent='Delete';}},4000);return;}
      $('iset').close(); entries=entries.filter(x=>x.id!==e.id); const ok=await persist(); render(); if(ok) toast('Deleted');
    },'danger');
    const dz=$('isetDanger'); dz.textContent=''; dz.appendChild(del);
    $('iset').showModal();
  }
  $('closeIset').onclick=()=>$('iset').close();
  /* ---------- icon and color (shared by every item with the same name) ---------- */
  let lookKey=null, lookName='';
  function openLook(k){
    const g={k}; lookKey=k; lookName=entries.find(e=>gk(e)===k)?.subject.trim()||'';
    const n=entries.filter(e=>gk(e)===k).length;
    $('lookSub').textContent=n>1?'Shared by all '+n+' items named “'+lookName+'”.':'For “'+lookName+'”. Items you add with this name use it too.';
    $('f-icon').value=groupIcon(g); $('f-color').value=groupColor(g);
    $('f-icon').setCustomValidity(''); $('f-color').setCustomValidity('');
    syncPicker(); drawPreview(); $('lookDlg').showModal();
  }
  $('closeLook').onclick=$('cancelLook').onclick=()=>$('lookDlg').close();
  $('lookReset').onclick=()=>{$('f-icon').value='';$('f-color').value='';$('f-icon').setCustomValidity('');$('f-color').setCustomValidity('');syncPicker();drawPreview();};
  $('lookForm').addEventListener('submit',async ev=>{
    ev.preventDefault();
    const icon=normalizeIcon($('f-icon').value), color=normalizeHex($('f-color').value);
    if(icon===null){$('f-icon').setCustomValidity('Use an https:// link to an image, or a data:image URL.');$('f-icon').reportValidity();return;}
    if(color===null){$('f-color').setCustomValidity('Use a hex color such as #24292f.');$('f-color').reportValidity();return;}
    entries.filter(e=>gk(e)===lookKey).forEach(e=>{e.icon=icon;e.color=color;});
    $('lookDlg').close(); const ok=await persist(); render(); if(ok) toast('Icon and color saved');
  });

  /* ---------- folders ----------
     A folder is a name stored on each item (item.folder). It exists while something is in it. */
  const folderNames=()=>[...new Set(entries.map(e=>e.folder).filter(Boolean))].sort(byName);
  function renderFolders(){
    const names=folderNames(), list=$('folderList'); list.textContent='';
    names.forEach(f=>{
      const b=el('button','nav'); b.type='button'; b.dataset.view='folder:'+f; b.innerHTML=IC.folder;
      b.appendChild(el('span','nav-t',f));
      const c=entries.filter(e=>!e.archived&&e.folder===f).length, a=entries.filter(e=>e.archived&&e.folder===f).length;
      b.appendChild(el('span','n',c?String(c):a?'0':'')); b.title=f+': '+plural(c,'item','items')+(a?', '+a+' archived':'');
      if(view==='folder:'+f) b.setAttribute('aria-current','page');
      b.onclick=()=>setView('folder:'+f); list.appendChild(b);
    });
    $('folderNav').classList.toggle('hidden',!names.length);
    if(folderOf(view)&&!names.includes(folderOf(view))) setTimeout(()=>setView('all'),0);
  }
  function folderButtons(box,onPick,current){
    box.textContent='';
    folderNames().forEach(f=>{
      const b=el('button','fitem'); b.type='button'; b.innerHTML=IC.folder; b.appendChild(el('span','fi-t',f));
      const c=entries.filter(e=>!e.archived&&e.folder===f).length; b.appendChild(el('span','n',String(c)));
      if(f===current) b.setAttribute('aria-current','true');
      b.onclick=()=>onPick(f); box.appendChild(b);
    });
  }
  /* Move the selected items into a folder (from select mode). */
  let folderIds=[];
  async function fileSelected(name){
    const ids=new Set(folderIds), n=ids.size, fromSheet=!selecting;
    entries.forEach(e=>{if(ids.has(e.id)){if(name)e.folder=name;else delete e.folder;}});
    $('folderDlg').close();
    const ok=await persist(); if(selecting) setSelecting(false); else render();
    if(ok) toast(name?'Moved '+plural(n,'item','items')+' to '+name:'Removed '+plural(n,'item','items')+' from their folder');
  }
  function openFolderFor(ids){
    folderIds=ids; folderDialog('move');
    const list=entries.filter(e=>ids.includes(e.id)), cur=[...new Set(list.map(e=>e.folder).filter(Boolean))];
    const arch=list.filter(e=>e.archived).length;
    $('folderSub').textContent='Move '+plural(ids.length,'item','items')+' into a folder.'+(arch?' Archived items stay archived and show in the folder under Archived.':' They stay in All items too.');
    folderButtons($('folderPick'),fileSelected,cur.length===1?cur[0]:null);
    $('folderNameLabel').textContent=folderNames().length?'Or create a new folder':'Create a folder';
    $('folderPickSec').classList.toggle('hidden',!folderNames().length);
    $('folderName').value=''; $('folderName').setCustomValidity('');
    $('folderUnfile').classList.toggle('hidden',!cur.length);
    $('folderDlg').showModal();
  }
  function folderDialog(){$('folderName').setCustomValidity('');}
  $('bulkFolder').onclick=()=>{if(picked.size)openFolderFor([...picked]);};
  $('folderForm').addEventListener('submit',ev=>{
    ev.preventDefault();
    const name=$('folderName').value.trim().replace(/\s+/g,' ');
    if(!name){$('folderName').setCustomValidity('Name the folder.');$('folderName').reportValidity();return;}
    const existing=folderNames().find(f=>f.toLowerCase()===name.toLowerCase());
    fileSelected(existing||name);
  });
  $('folderName').addEventListener('input',()=>$('folderName').setCustomValidity(''));
  $('folderUnfile').onclick=()=>fileSelected(null);
  $('closeFolder').onclick=$('cancelFolder').onclick=()=>$('folderDlg').close();
  /* ---------- folder settings: same list layout as item Settings ---------- */
  /* A row that asks once more before doing something destructive. */
  function armRow(row,again,action){
    const t=row.querySelector('.fi-t'), label=t.textContent;
    row.onclick=async()=>{
      if(!row.dataset.sure){row.dataset.sure=1;row.classList.add('sure');t.textContent=again;setTimeout(()=>{if(row.isConnected&&row.dataset.sure){delete row.dataset.sure;row.classList.remove('sure');t.textContent=label;}},4000);return;}
      await action();
    };
    return row;
  }
  function folderStats(f){
    const act=entries.filter(e=>e.folder===f&&!e.archived), arc=entries.filter(e=>e.folder===f&&e.archived);
    return {act,arc,all:act.concat(arc)};
  }
  function openFolderSettings(){
    const f=folderOf(view); if(!f) return;
    const {act,arc,all}=folderStats(f), others=folderNames().filter(x=>x!==f);
    $('fsetTitle').textContent=f;
    $('fsetInfo').textContent='Folder, '+[plural(act.length,'item','items'),arc.length?arc.length+' archived':''].filter(Boolean).join(', ');
    const L=$('fsetList'); L.textContent='';
    L.appendChild(isetRow('edit','Rename',f,()=>{$('fset').close();openRename();}));
    const m=isetRow('folder','Merge into another folder',others.length?plural(others.length,'folder','folders'):'No other folders',()=>{$('fset').close();openMerge();});
    m.disabled=!others.length; L.appendChild(m);
    L.appendChild(isetRow('download','Export this folder','CSV',()=>{exportCSV(all,'-'+f.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));}));
    const I=$('fsetItems'); I.textContent='';
    $('fsetItemsLabel').classList.toggle('hidden',!arc.length);
    if(arc.length) I.appendChild(isetRow('restore','Restore archived items',String(arc.length),async()=>{
      $('fset').close(); arc.forEach(e=>delete e.archived); filt.flags.delete('archived');
      const ok=await persist(); render(); if(ok) toast('Restored '+plural(arc.length,'item','items')+' to '+f);
    }));
    const D=$('fsetDanger'); D.textContent='';
    D.appendChild(armRow(isetRow('folderOut','Delete folder',null,null,'danger'),'Tap again to delete the folder',async()=>{
      $('fset').close(); entries.forEach(e=>{if(e.folder===f)delete e.folder;});
      const ok=await persist(); setView('all'); if(ok) toast('Folder deleted. Its items are still in All items.');
    }));
    $('fset').showModal();
  }
  $('folderSettings').onclick=openFolderSettings;
  $('closeFset').onclick=()=>$('fset').close();
  /* rename */
  const cleanName=v=>v.trim().replace(/\s+/g,' ');
  function renameHint(){
    const f=folderOf(view), v=cleanName($('fsetName').value);
    const clash=folderNames().find(x=>x!==f&&x.toLowerCase()===v.toLowerCase());
    $('frenameHint').textContent=clash?'A folder named “'+clash+'” already exists, so the two will merge.':'';
    $('fsetSave').disabled=!v||v===f;
  }
  function openRename(){
    const f=folderOf(view); $('frenameSub').textContent='Currently “'+f+'”';
    $('fsetName').value=f; $('fsetName').setCustomValidity(''); renameHint();
    $('frename').showModal(); $('fsetName').select();
  }
  $('closeFrename').onclick=$('cancelFrename').onclick=()=>{$('frename').close();openFolderSettings();};
  $('fsetName').addEventListener('input',()=>{$('fsetName').setCustomValidity('');renameHint();});
  $('frenameForm').addEventListener('submit',ev=>{
    ev.preventDefault();
    const name=cleanName($('fsetName').value);
    if(!name){$('fsetName').setCustomValidity('Name the folder.');$('fsetName').reportValidity();return;}
    renameFolder(name);
  });
  async function renameFolder(name){
    const old=folderOf(view); $('frename').close();
    if(!old||name===old) return;
    const target=folderNames().find(f=>f.toLowerCase()===name.toLowerCase()&&f!==old)||name;
    entries.forEach(e=>{if(e.folder===old)e.folder=target;});
    const ok=await persist(); setView('folder:'+target); if(ok) toast(target===name?'Folder renamed':'Merged into '+target);
  }
  /* merge */
  let mergeTo=null, mergeFrom=new Set();
  function openMerge(){
    const f=folderOf(view); mergeTo=null; mergeFrom=new Set([f]);
    $('fmergeSub').textContent='Choose one destination, then select or deselect folders to merge. “'+f+'” starts selected.';
    paintMerge(); $('fmerge').showModal();
  }
  function paintMerge(){
    const destinations=$('fmergeList'); destinations.textContent='';
    folderNames().forEach(x=>{
      const r=isetRow('folder',x,String(folderStats(x).all.length),()=>{mergeTo=x;paintMerge();});
      r.setAttribute('aria-pressed',String(mergeTo===x)); destinations.appendChild(r);
    });
    const sources=$('fmergeSources'); sources.textContent='';
    folderNames().filter(x=>x!==mergeTo).forEach(x=>{
      const r=isetRow('folder',x,String(folderStats(x).all.length),()=>{
        if(mergeFrom.has(x)) mergeFrom.delete(x); else mergeFrom.add(x);
        paintMerge();
      });
      r.setAttribute('aria-pressed',String(mergeFrom.has(x))); sources.appendChild(r);
    });
    const selectedSources=[...mergeFrom].filter(x=>x!==mergeTo);
    const go=$('fmergeGo'); go.disabled=!mergeTo||!selectedSources.length;
    go.querySelector('.fi-t').textContent=mergeTo?(selectedSources.length?'Merge '+plural(selectedSources.length,'folder','folders')+' into “'+mergeTo+'”':'Select folders to merge'):'Choose a destination above';
  }
  $('fmergeGo').onclick=async()=>{
    const to=mergeTo, sources=new Set([...mergeFrom].filter(x=>x!==to)); if(!to||!sources.size) return;
    const n=entries.filter(e=>sources.has(e.folder)).length; $('fmerge').close();
    entries.forEach(e=>{if(sources.has(e.folder))e.folder=to;});
    const ok=await persist(); setView('folder:'+to); if(ok) toast('Merged '+plural(n,'item','items')+' from '+plural(sources.size,'folder','folders')+' into '+to);
  };
  $('closeFmerge').onclick=()=>{$('fmerge').close();openFolderSettings();};
  /* Phones: the Folders tab opens a list. */
  $('foldersBtnM').onclick=()=>{
    const nf=folderNames().length; $('foldersSub').textContent=nf?plural(nf,'folder','folders'):'';
    folderButtons($('foldersList'),f=>{$('foldersSheet').close();setView('folder:'+f);},folderOf(view));
    if(!folderNames().length) $('foldersList').appendChild(el('p','hint','No folders yet. Choose Select, pick some items, then Folder.'));
    $('foldersSheet').showModal();
  };
  $('closeFolders').onclick=()=>$('foldersSheet').close();
  /* ---------- notifications panel ---------- */
  function ago(t){const s=Math.round((Date.now()-t)/1000);if(s<45)return 'Just now';const m=Math.round(s/60);if(m<60)return m+' min ago';const h=Math.round(m/60);return h+(h===1?' hour ago':' hours ago');}
  function renderNotices(){
    $('notifSub').textContent=notices.length?plural(notices.length,'notification','notifications')+' this session':'Problems from Firebase, the console and icons appear here.';
    const list=$('nlist'); list.textContent='';
    if(!notices.length){list.appendChild(el('li','nempty','No problems so far. Errors from Firebase, the console and icon links show up here.'));$('notifClear').disabled=true;return;}
    $('notifClear').disabled=false;
    notices.forEach(n=>{
      const li=el('li','nitem '+n.level+(n.read?'':' unread'));
      li.appendChild(el('span','lv'));
      const b=el('div','nb'); b.appendChild(el('div','nt',n.title));
      if(n.detail) b.appendChild(el('div','nd',n.detail));
      b.appendChild(el('div','nm2',ago(n.at)+(n.count>1?', '+n.count+' times':'')));
      li.appendChild(b); list.appendChild(li);
    });
  }
  /* while a tool is open, its sidebar row carries the yellow marker instead of the current page */
  function toolActive(btn,dlg){btn.classList.add('active');document.body.classList.add('tool-open');dlg.addEventListener('close',()=>{btn.classList.remove('active');document.body.classList.remove('tool-open');},{once:true});}
  function openNotices(){toolActive($('notifBtn'),$('notif'));renderNotices();$('notif').showModal();notices.forEach(n=>n.read=true);unread=0;paintNoticeBadge();}
  $('notifBtn').onclick=openNotices; $('notifBtnM').onclick=openNotices;
  $('notifDone').onclick=$('closeNotif').onclick=()=>$('notif').close();
  $('notif').addEventListener('close',()=>{notices.forEach(n=>n.read=true);});
  $('notifClear').onclick=()=>{notices.length=0;unread=0;paintNoticeBadge();renderNotices();};
  paintNoticeBadge();

  /* ---------- database: CSV import / export, delete everything ---------- */
  function parseCSV(text){
    text=text.replace(/^\uFEFF/,'');
    const rows=[]; let row=[], f='', q=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(q){ if(c==='"'){ if(text[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; }
      else if(c==='"') q=true;
      else if(c===','){row.push(f);f='';}
      else if(c==='\n'||c==='\r'){ if(c==='\r'&&text[i+1]==='\n')i++; row.push(f);rows.push(row);row=[];f=''; }
      else f+=c;
    }
    if(f!==''||row.length){row.push(f);rows.push(row);}
    return rows.filter(r=>r.some(x=>x.trim()!==''));
  }
  /* Spreadsheet apps run cells that start with = + - @ as formulas, so those get a leading ' on export (removed again on import). */
  const cell=v=>{v=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\r\n]|^\s|\s$/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  const uncell=v=>/^'[=+\-@\t\r]/.test(v)?v.slice(1):v;
  const norm=h=>h.toLowerCase().replace(/[^a-z0-9]/g,'');
  const COLS=['type','name','username','password','notes','icon','color','folder','archived','primary','updated',
    ...TYPES.card.fields.map(f=>'card_'+f.k.toLowerCase()), ...TYPES.bank.fields.map(f=>'bank_'+f.k.toLowerCase())];
  const ALIAS={
    type:['type','kind','category','itemtype'],
    name:['name','title','item','itemname','sitename','site','account'],
    username:['username','user','login','loginusername','email','emailaddress','userid'],
    password:['password','loginpassword','pass','pwd'],
    notes:['notes','note','extra','comments','comment','description'],
    url:['url','loginuri','website','uri','siteurl','web','href','loginurl'],
    icon:['icon','iconurl'], color:['color','colour','background'], folder:['folder','group','collection','vault'],
    archived:['archived','archive'], primary:['primary','favorite','favourite'], updated:['updated','modified','lastmodified','revisiondate','lastused'],
    'card.holder':['cardholder','cardholdername','nameoncard','cardname'],
    'card.number':['cardnumber','number','ccnumber'],
    'card.exp':['cardexp','exp','expiry','expiration','expirydate','expirationdate'],
    'card.cvv':['cardcvv','cvv','cvc','securitycode'],
    'card.pin':['cardpin','pin'],
    'card.zip':['cardzip','zip','billingzip','postalcode','zipcode'],
    'bank.holder':['bankholder','accountholder','accountname'],
    'bank.acctType':['bankaccttype','accounttype','banktype'],
    'bank.routing':['bankrouting','routing','routingnumber','abarouting','sortcode'],
    'bank.account':['bankaccount','accountnumber','bankaccountnumber'],
    'bank.swift':['bankswift','swift','iban','bic','swiftcode']
  };
  function typeFrom(v){
    v=norm(v||'');
    if(/card|credit|debit|payment/.test(v)) return 'card';
    if(/bank/.test(v)) return 'bank';
    if(/note|identity/.test(v)) return 'note';
    return 'login';
  }
  function expFrom(v){
    const d=digits(v); if(!d) return '';
    let m,y; const parts=v.split(/[\/\-.\s]/).filter(Boolean);
    if(parts.length>=2){ if(parts[0].length===4){y=parts[0];m=parts[1];} else {m=parts[0];y=parts[1];} }
    else if(d.length===4){m=d.slice(0,2);y=d.slice(2);} else if(d.length===6){m=d.slice(0,2);y=d.slice(2);}
    if(!m||!y) return '';
    return String(+m).padStart(2,'0')+'/'+y.slice(-2);
  }
  let pending=[];
  function readCSV(text){
    const rows=parseCSV(text); if(rows.length<2) return {items:[],dupes:0,empty:0,error:'That file has no rows to import.'};
    const head=rows[0].map(norm), idx={};
    Object.entries(ALIAS).forEach(([k,names])=>{const i=head.findIndex(h=>names.includes(h));if(i>=0)idx[k]=i;});
    if(idx.name==null&&idx.username==null&&idx.url==null&&idx.password==null) return {items:[],dupes:0,empty:0,error:'1Key couldn’t find name, username or password columns in that file.'};
    const known=new Set(entries.map(e=>JSON.stringify([gk(e),e.user||'',e.pass||'',e.notes||'',JSON.stringify(e.fields||{})])));
    const items=[]; let dupes=0, empty=0;
    rows.slice(1).forEach(r=>{
      const get=k=>idx[k]==null?'':uncell((r[idx[k]]||'').trim());
      const hasCard=['card.number','card.cvv'].some(k=>get(k)), hasBank=['bank.account','bank.routing'].some(k=>get(k));
      let t=idx.type!=null&&get('type')?typeFrom(get('type')):(hasCard?'card':hasBank?'bank':'login');
      if(t==='login'&&!get('username')&&!get('password')&&get('notes')&&!get('url')) t='note';
      const url=get('url'); let host='';
      try{host=url?new URL(/^https?:/i.test(url)?url:'https://'+url).hostname.replace(/^www\./,''):'';}catch{}
      const name=get('name')||host||get('username')||'';
      let notes=get('notes');
      if(url&&!notes.includes(url)) notes=[notes,'Website: '+url].filter(Boolean).join('\n');
      const e={id:crypto.randomUUID(),type:t,subject:name,icon:normalizeIcon(get('icon'))||'',color:normalizeHex(get('color'))||'',notes};
      const ts=Date.parse(get('updated')); e.updated=isFinite(ts)?ts:Date.now();
      if(/^(1|true|yes|y)$/i.test(get('archived'))) e.archived=true;
      if(get('folder')){const f=get('folder').replace(/\s+/g,' ').slice(0,40);e.folder=folderNames().find(x=>x.toLowerCase()===f.toLowerCase())||f;}
      if(/^(1|true|yes|y)$/i.test(get('primary'))) e.primary=true;
      if(t==='login'){e.user=get('username');e.pass=get('password');}
      else if(t==='card'||t==='bank'){
        e.fields={};
        TYPES[t].fields.forEach(f=>{let v=get(t+'.'+f.k);if(!v)return;if(f.k==='exp')v=expFrom(v);else if(f.fmt)v=FMT[f.fmt](v);else if(f.upper)v=v.toUpperCase();if(v)e.fields[f.k]=v;});
      }
      const content=[e.user,e.pass,e.notes,...Object.values(e.fields||{})].some(Boolean);
      if(!content&&!name){empty++;return;}
      if(!e.subject) e.subject=t==='login'?'Imported login':TYPES[t].label;
      const key=JSON.stringify([gk(e),e.user||'',e.pass||'',e.notes||'',JSON.stringify(e.fields||{})]);
      if(known.has(key)){dupes++;return;}
      known.add(key); items.push(e);
    });
    /* Icon, color and primary belong to a name: imported items take the look their name already has, items that share
       a name in the file share the first look given, and each name keeps at most one primary. */
    const looks=new Map();
    entries.forEach(e=>{if((e.icon||e.color)&&!looks.has(gk(e)))looks.set(gk(e),{icon:e.icon||'',color:e.color||''});});
    items.forEach(e=>{if((e.icon||e.color)&&!looks.has(gk(e)))looks.set(gk(e),{icon:e.icon,color:e.color});});
    items.forEach(e=>{const l=looks.get(gk(e));e.icon=l?l.icon:'';e.color=l?l.color:'';});
    const hasPrimary=new Set(entries.filter(e=>e.primary).map(gk));
    items.forEach(e=>{if(!e.primary)return;const k=gk(e);if(hasPrimary.has(k))delete e.primary;else hasPrimary.add(k);});
    return {items,dupes,empty};
  }
  function plural(n,one,many){return n+' '+(n===1?one:many);}
  $('csvPick').onclick=()=>$('csvFile').click();
  $('csvFile').addEventListener('change',async()=>{
    $('csvBox').classList.toggle('hidden',!$('csvFile').files[0]);
    const file=$('csvFile').files[0]; pending=[]; $('csvImport').classList.add('hidden');
    if(!file) return;
    $('csvName').textContent=file.name;
    let text; try{text=await file.text();}catch(e){$('csvSummary').textContent='That file couldn’t be read.';notify('error','CSV import failed',describe(e));return;}
    const r=readCSV(text);
    if(r.error){$('csvSummary').textContent=r.error;notify('warning','CSV import: nothing to import',file.name+'\n'+r.error);return;}
    pending=r.items;
    const byType=TYPE_ORDER.map(t=>[t,r.items.filter(e=>e.type===t).length]).filter(([,n])=>n).map(([t,n])=>plural(n,TYPES[t].noun,TYPES[t].plural.toLowerCase()));
    const skipped=[r.dupes?plural(r.dupes,'duplicate','duplicates')+' skipped':'',r.empty?plural(r.empty,'empty row','empty rows')+' skipped':''].filter(Boolean);
    const arch=pending.filter(e=>e.archived).length, fol=[...new Set(pending.map(e=>e.folder).filter(Boolean))];
    const newFol=fol.filter(f=>!folderNames().includes(f));
    const where=fol.length?' into '+(fol.length===1?'the folder '+fol[0]:fol.length+' folders')+(newFol.length?' ('+newFol.length+' new)':''):'';
    $('csvSummary').textContent=(pending.length?'Ready to import '+byType.join(', ')+(arch?' ('+arch+' archived)':'')+where+'.':'Nothing new to import.')+(skipped.length?' '+skipped.join(', ')+'.':'');
    if(pending.length){$('csvImportTitle').textContent='Import '+plural(pending.length,'item','items');$('csvImport').classList.remove('hidden');}
  });
  $('csvImport').onclick=async()=>{
    if(!pending.length) return;
    const n=pending.length, before=entries.length, backupLooks=entries.map(e=>[e.icon,e.color]);
    /* a name that had no look picks up the one from the file */
    pending.forEach(p=>{if(p.icon||p.color)entries.forEach(e=>{if(gk(e)===gk(p)&&!e.icon&&!e.color){e.icon=p.icon;e.color=p.color;}});});
    entries.push(...pending);
    const ok=await persist();
    if(!ok){entries=entries.slice(0,before);entries.forEach((e,i)=>{[e.icon,e.color]=backupLooks[i];});render();return;}
    pending=[]; $('csvFile').value=''; $('csvName').textContent='No file chosen'; $('csvSummary').textContent=''; $('csvImport').classList.add('hidden');
    $('dbase').close(); render(); toast('Imported '+plural(n,'item','items'));
    notify('info','CSV import finished',plural(n,'item was','items were')+' added to your vault.');
  };
  function exportCSV(list,suffix){
    const rows=[COLS.join(',')];
    /* stable order: type, then name, then archived last, so the file reads well in a spreadsheet */
    [...list].sort((a,b)=>TYPE_ORDER.indexOf(typeOf(a))-TYPE_ORDER.indexOf(typeOf(b))||byName(a.subject,b.subject)||(!!a.archived-!!b.archived)).forEach(e=>{
      const t=typeOf(e), F=e.fields||{};
      const rec={type:t,name:e.subject,username:e.user||'',password:e.pass||'',notes:e.notes||'',icon:e.icon||'',color:e.color||'',archived:e.archived?'true':'',primary:e.primary?'true':'',updated:e.updated?new Date(e.updated).toISOString():'',folder:e.folder||''};
      TYPES.card.fields.forEach(f=>rec['card_'+f.k.toLowerCase()]=t==='card'?F[f.k]||'':'');
      TYPES.bank.fields.forEach(f=>rec['bank_'+f.k.toLowerCase()]=t==='bank'?F[f.k]||'':'');
      rows.push(COLS.map(c=>cell(rec[c])).join(','));
    });
    const blob=new Blob(['\uFEFF'+rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
    const a=el('a'); a.href=URL.createObjectURL(blob); a.download='1key-export'+(suffix||'')+'-'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    const a2=list.filter(e=>e.archived).length, f2=new Set(list.map(e=>e.folder).filter(Boolean)).size;
    toast('Exported '+plural(list.length,'item','items')+(a2||f2?' (with '+[a2?a2+' archived':'',f2?plural(f2,'folder','folders'):''].filter(Boolean).join(' and ')+')':''));
  }
  $('csvExport').onclick=()=>exportCSV(entries);
  /* Deleting everything needs the sentence typed exactly, so it can't happen by accident. */
  const WIPE='I understand this will permanently delete all of my items.';
  $('wipePhrase').textContent=WIPE;
  const normSentence=v=>v.toLowerCase().replace(/[’']/g,"'").replace(/\s+/g,' ').trim().replace(/\.$/,'');
  const wipeOk=()=>!!entries.length&&normSentence($('wipeText').value)===normSentence(WIPE);
  function wipeOpen(){
    $('wipeText').value=''; $('wipeText').classList.remove('match'); $('wipeText').disabled=!entries.length; $('wipeBtn').disabled=true;
    $('wipeCount').textContent=plural(entries.length,'item','items');
    $('wipeDlg').showModal(); if(entries.length)$('wipeText').focus();
  }
  $('wipeStart').onclick=wipeOpen;
  $('closeWipe').onclick=()=>{$('wipeDlg').close();$('wipeStart').focus();};
  $('wipeText').addEventListener('input',()=>{const ok=wipeOk();$('wipeBtn').disabled=!ok;$('wipeText').classList.toggle('match',ok);});
  $('wipeText').addEventListener('keydown',e=>{if(e.key==='Enter'&&wipeOk()){e.preventDefault();$('wipeBtn').click();}});
  $('wipeExport').onclick=()=>exportCSV(entries);
  $('wipeBtn').onclick=async()=>{
    if(!wipeOk()) return;
    const backup=entries, n=entries.length;
    entries=[];
    const ok=await persist();
    if(!ok){entries=backup;render();return;}
    $('wipeText').value=''; $('wipeBtn').disabled=true; $('wipeDlg').close(); $('dbase').close(); setSelecting(false); render();
    toast('Deleted '+plural(n,'item','items'));
    notify('info','Vault cleared',plural(n,'item was','items were')+' deleted.');
  };
  function openDb(){
    const n=entries.length, a=entries.filter(e=>e.archived).length;
    $('dbSub').textContent=n?plural(n,'item','items')+(a?', '+a+' archived':'')+(folderNames().length?', '+plural(folderNames().length,'folder','folders'):''):'Your vault is empty.';
    $('wipeStart').disabled=!n; $('csvBox').classList.add('hidden'); $('csvImport').classList.add('hidden');
    $('wipeInfo').textContent=n?'Removes '+plural(n,'item','items')+(a?', including '+a+' archived,':'')+' from this device and Firebase. This can’t be undone.':'Your vault is already empty.';
    $('wipeText').value=''; $('wipeText').disabled=!n; $('wipeBtn').disabled=true;
    $('csvSummary').textContent=''; $('csvName').textContent='No file chosen'; $('csvFile').value=''; pending=[];
    $('csvExport').disabled=!n;
    toolActive($('dbBtn'),$('dbase'));
    $('dbase').showModal();
  }
  $('dbBtn').onclick=openDb; $('dbBtnM').onclick=openDb;
  $('closeDb').onclick=()=>$('dbase').close();
})();
