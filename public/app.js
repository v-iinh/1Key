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
  function iconMark(name,icon,color,apply){
    const ico=el('span','ico'); ico.setAttribute('aria-hidden','true');
    const bg=color?colorsFor(color):null;
    const showMono=()=>{ico.textContent=monogram(name);ico.dataset.mode='mono';apply(bg||monoColors(name));};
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

  /* ---------- view state ---------- */
  let view='all', openId=null, layout='grid';
  try{ if(localStorage.getItem('1key.layout')==='list') layout='list'; }catch(e){}
  const gk=e=>e.subject.trim().toLowerCase();
  const byName=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});

  function setView(v){
    view=v; closeSheet(true);
    document.querySelectorAll('[data-view]').forEach(b=>{b.dataset.view===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');});
    render(); window.scrollTo({top:0});
  }
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  function setLayout(l){layout=l;try{localStorage.setItem('1key.layout',l);}catch(e){}render();}
  document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>setLayout(b.dataset.layout));

  function visibleGroups(){
    const q=$('q').value.trim().toLowerCase();
    const hits=entries.filter(e=>(view==='archived'?e.archived:!e.archived)&&(!q||e.subject.toLowerCase().includes(q)||(e.user||'').toLowerCase().includes(q)||(e.notes||'').toLowerCase().includes(q)));
    const groups=new Map();
    hits.forEach(e=>{const k=gk(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);});
    return [...groups.entries()].map(([k,accts])=>({k,accts:accts.sort((a,b)=>Number(!!b.primary)-Number(!!a.primary)||byName(a.user||'',b.user||'')),name:accts[0].subject.trim()})).sort((a,b)=>byName(a.name,b.name));
  }

  function render(){
    const q=$('q').value.trim().toLowerCase(), grid=$('grid'); grid.textContent='';
    grid.className='grid'+(layout==='list'?' list':'');
    document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.layout===layout));
    const nAll=entries.filter(e=>!e.archived).length, nArch=entries.length-nAll;
    $('nAll').textContent=nAll||''; $('nArch').textContent=nArch||'';
    $('viewTitle').textContent=view==='archived'?'Archived':'All accounts';
    const groups=visibleGroups();
    const n=groups.reduce((s,g)=>s+g.accts.length,0);
    $('count').textContent=n+(n===1?' account':' accounts');

    if(!groups.length){
      const box=el('div','empty');
      let msg;
      if(q) msg='Nothing matches “'+$('q').value.trim()+'”. Search looks in names, usernames and notes.';
      else if(view==='archived') msg='No archived accounts. Archive an account to keep it out of your main list without deleting it.';
      else if(!entries.length) msg='Your vault is empty. Add the first account you want to keep here.';
      else msg='Every account is archived. Open Archived to see them.';
      box.appendChild(el('p',null,msg));
      if(!q&&view==='all'&&!entries.length){const b=textBtn('','Add account',()=>openDlg());b.insertAdjacentHTML('afterbegin',IC.plus);box.appendChild(b);}
      grid.appendChild(box);
    }
    groups.forEach(g=>{
      const t=el('button','tile'); t.type='button'; t.dataset.k=g.k;
      if(view==='archived') t.classList.add('arch');
      t.setAttribute('aria-label',g.name+(g.accts.length>1?', '+g.accts.length+' accounts':''));
      t.appendChild(iconMark(g.name,groupIcon(g),groupColor(g),c=>paint(t,c)));
      const tx=el('span','tx');
      tx.appendChild(el('span','nm',g.name));
      tx.appendChild(el('span','sub',g.accts.length>1?g.accts.length+' accounts':(g.accts[0].user||'No username')));
      t.appendChild(tx);
      const meta=el('span','meta');
      if(g.accts.length>1){const c=el('span','chip count');c.innerHTML=IC.user;c.append(String(g.accts.length));meta.appendChild(c);}
      t.appendChild(meta);
      if(q&&!g.k.includes(q)){const m=g.accts.some(a=>(a.user||'').toLowerCase().includes(q))?'Username match':'Notes match';t.appendChild(el('span','chip found',m));}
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
    const val=el('div','val'+(opts.notes?' notes':''));
    let shown=!opts.secret;
    const draw=()=>{val.classList.toggle('none',!value);val.classList.toggle('mask',!!value&&!shown);val.textContent=value?(shown?value:'\u2022'.repeat(Math.min(value.length,16))):'None';};
    draw(); v.appendChild(val);
    if(!opts.notes&&value){
      if(opts.secret){const s=iconBtn('eye','Show '+label.toLowerCase(),()=>{shown=!shown;s.innerHTML=IC[shown?'eyeOff':'eye'];const l=(shown?'Hide ':'Show ')+label.toLowerCase();s.setAttribute('aria-label',l);s.title=l;draw();});v.appendChild(s);}
      v.appendChild(iconBtn('copy','Copy '+label.toLowerCase(),async()=>{try{await navigator.clipboard.writeText(value);toast(label+' copied');}catch(e){toast('Copy is blocked. Use Show instead.');}}));
    }
    row.appendChild(v); return row;
  }

  function acctBody(e,peers){
    const frag=document.createDocumentFragment();
    frag.appendChild(field('Username',e.user));
    frag.appendChild(field('Password',e.pass,{secret:true}));
    if(e.notes) frag.appendChild(field('Notes',e.notes,{notes:true}));
    const a=el('div','actions');
    if(peers?.length>1){
      const primary=iconBtn('bookmark',e.primary?'Clear primary account':'Set as primary account',async()=>{
        const selected=!e.primary;
        peers.forEach(account=>account.primary=selected&&account.id===e.id);
        openAcct=selected?e.id:false;
        const saved=await persist();
        if(!saved) openAcct=null;
        render();
        if(saved) toast(selected?'Primary account updated':'Primary account cleared');
      });
      primary.classList.add('bookmark');
      primary.classList.toggle('is-primary',!!e.primary);
      primary.setAttribute('aria-pressed',String(!!e.primary));
      a.appendChild(primary);
    }
    a.appendChild(textBtn('ghost sm','Edit',()=>openDlg(e)));
    a.appendChild(textBtn('ghost sm',e.archived?'Restore':'Archive',async()=>{e.archived=!e.archived;await persist();render();toast(e.archived?'Account archived':'Account restored');}));
    const del=textBtn('danger sm','Delete',async()=>{
      if(del.dataset.sure){entries=entries.filter(x=>x.id!==e.id);await persist();render();toast('Account deleted');}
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
      const ic=el('span','acc-av',(e.user||'?').trim()[0]?.toUpperCase()||'?'); ic.setAttribute('aria-hidden','true');
      const tx=el('span','acc-t'); tx.appendChild(el('span','acc-u',e.user||'No username'));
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
    t.appendChild(el('p',null,g.accts.length>1?g.accts.length+' accounts':(g.accts[0].archived?'Archived':'1 account')));
    h.appendChild(t);
    h.appendChild(Object.assign(iconBtn('close','Close',()=>closeSheet()),{className:'icon close'}));
    sheet.appendChild(h);
    const b=el('div','pb');
    b.appendChild(g.accts.length>1?accordion(g.accts):acctBlock(g.accts[0]));
    if(view==='all'){const add=textBtn('ghost addmore','Add another account here',()=>openDlg(null,g.name,{icon:groupIcon(g),color:groupColor(g)}));add.insertAdjacentHTML('afterbegin',IC.plus);b.appendChild(add);}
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
  document.addEventListener('keydown',e=>{
    if($('vault').classList.contains('hidden')||document.querySelector('dialog[open]')) return;
    const typing=/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if(e.key==='/'&&!typing){e.preventDefault();$('q').focus();}
  });

  /* ---------- add / edit ---------- */
  let editing=null, passSuggestion='';
  function refreshPassSuggestion(){
    passSuggestion=!editing&&!$('f-pass').value?generate(20,true):'';
    $('passSuggestionText').textContent=passSuggestion;
    $('passSuggestion').classList.toggle('hidden',!passSuggestion);
  }
  function openDlg(e,subject,look){
    editing=e||null;
    $('dlgTitle').textContent=e?'Edit account':'Add account';
    $('f-subject').value=e?e.subject:(subject||''); $('f-user').value=e?e.user:'';
    refreshNameSuggestion();
    const src=e||look||{};
    $('f-icon').value=src.icon||''; $('f-color').value=src.color||'';
    $('f-icon').setCustomValidity(''); $('f-color').setCustomValidity('');
    syncPicker(); drawPreview();
    $('f-pass').value=e?e.pass:''; $('f-notes').value=e?e.notes:'';
    refreshPassSuggestion();
    dupCheck(); $('dlg').showModal();
    if(matchMedia('(min-width:861px)').matches)(subject&&!e?$('f-user'):$('f-subject')).focus();
  }
  function dupCheck(){
    const k=$('f-subject').value.trim().toLowerCase(), n=$('dupNote');
    const c=k?entries.filter(x=>x!==editing&&gk(x)===k).length:0;
    n.classList.toggle('hidden',!c);
    if(c) n.textContent='You already have '+(c===1?'an account':c+' accounts')+' here. This one will be grouped with '+(c===1?'it':'them')+', so use the username to tell them apart.';
  }
  function nameCompletion(){
    const value=$('f-subject').value;
    if(!value) return '';
    return [...new Set(entries.map(x=>x.subject.trim()).filter(Boolean))]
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
    const m=iconMark($('f-subject').value.trim()||'?',icon,color,c=>paint(box,c));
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
    const data={subject:$('f-subject').value.trim(),icon,color,user:$('f-user').value.trim(),pass:$('f-pass').value,notes:$('f-notes').value.trim()};
    if(!data.subject) return;
    if(editing) Object.assign(editing,data);
    else{ editing={id:crypto.randomUUID(),...data}; entries.push(editing); }
    const nameKey=data.subject.trim().toLowerCase();
    entries.filter(account=>account.subject.trim().toLowerCase()===nameKey).forEach(account=>{
      account.icon=data.icon;
      account.color=data.color;
    });
    $('dlg').close();
    const target=editing.archived?'archived':'all';
    if(view!==target) setView(target);
    openId=gk(editing); openAcct=editing.id; $('q').value=''; await persist(); render(); openSheet(openId); toast('Account saved');
  });
})();
