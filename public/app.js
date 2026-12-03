import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signOut} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFirestore,doc,getDoc,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {firebaseConfig,allowedEmail} from './firebase-config.js';

const app=initializeApp(firebaseConfig), auth=getAuth(app), db=getFirestore(app);

(function(){
  const ITER=600000;
  const $=id=>document.getElementById(id);
  const enc=new TextEncoder(), dec=new TextDecoder();
  let cryptoKey=null, salt=null, iter=ITER, entries=[], version=0, remote=null, openId=null, idleTimer=null, fails=0;

  const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const vaultRef=()=>doc(db,'users',auth.currentUser.uid,'vault','main');
  function show(which){['boot','signin','lock','vault'].forEach(id=>$(id).classList.toggle('hidden',id!==which));}
  function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2600);}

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

  /* sign in with Google. The Firestore rules only accept the allowed email, so other accounts are refused by the server. */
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
  $('signOutBtn').onclick=async()=>{await signOut(auth);location.reload();};

  onAuthStateChanged(auth,async user=>{
    if(!user){show('signin');return;}
    try{ const snap=await getDoc(vaultRef()); remote=snap.exists()?snap.data():null; }
    catch(x){
      if(x.code==='permission-denied'){ await signOut(auth); show('signin'); $('siErr').textContent='This Google account does not have access to this vault.'; }
      else{ show('signin'); $('siErr').textContent='Could not reach the vault. Check your connection and try again.'; }
      return;
    }
    const fresh=!remote;
    $('lockSub').textContent=fresh?'Create a master password. It encrypts your vault before it leaves this device, and it cannot be recovered if you forget it.':'';
    $('lockBtn').textContent=fresh?'Create vault':'Unlock';
    $('mpLabel').textContent=fresh?'New master password':'Master password';
    $('confirmWrap').classList.toggle('hidden',!fresh); $('mp2').required=fresh;
    $('mp').autocomplete=fresh?'new-password':'current-password';
    show('lock'); $('mp').focus();
  });

  /* unlock (master password, never sent anywhere) */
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

  function showVault(){ show('vault'); $('q').value=''; openId=null; render(); $('q').focus(); resetIdle(); }
  function lock(){ cryptoKey=null; entries=[]; openId=null; clearTimeout(idleTimer); location.reload(); }
  function resetIdle(){clearTimeout(idleTimer); if(cryptoKey) idleTimer=setTimeout(lock,5*60*1000);}
  ['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,resetIdle,{passive:true}));
  $('lockNow').onclick=lock;

  /* list */
  function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}

  function field(label,value,opts={}){
    const row=el('div','row'); row.appendChild(el('div','k',label));
    const v=el('div','v');
    const val=el('div','val'+(opts.notes?' notes':''));
    let shown=!opts.secret;
    const paint=()=>{val.textContent=value?(shown?value:'\u2022'.repeat(Math.min(value.length,14))):'\u2014';};
    paint(); v.appendChild(val);
    if(!opts.notes && value){
      const acts=el('div','acts');
      if(opts.secret){const s=el('button','btn ghost small','Show');s.type='button';s.onclick=()=>{shown=!shown;s.textContent=shown?'Hide':'Show';paint();};acts.appendChild(s);}
      const c=el('button','btn ghost small','Copy');c.type='button';
      c.onclick=async()=>{try{await navigator.clipboard.writeText(value);toast(label+' copied');}catch(e){toast('Copy is blocked. Use Show instead.');}};
      acts.appendChild(c); v.appendChild(acts);
    }
    row.appendChild(v); return row;
  }

  let showArch=false;
  const gk=e=>e.subject.trim().toLowerCase();
  const byName=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});

  let openAcct=null;
  function acctBlock(e,multi){
    const expanded=!multi||openAcct===e.id;
    const box=el('div','acct'+(multi&&expanded?' on':''));
    if(multi){
      const h=el('button','acct-h'); h.type='button'; h.setAttribute('aria-expanded',expanded);
      h.appendChild(el('span','nm',e.user||'No username'));
      if(e.archived) h.appendChild(el('span','tag','Archived'));
      h.appendChild(el('span','chev','\u203A'));
      h.onclick=()=>{openAcct=expanded?null:e.id;render();};
      box.appendChild(h);
    }
    if(!expanded) return box;
    box.appendChild(field('Username',e.user));
    box.appendChild(field('Password',e.pass,{secret:true}));
    if(e.notes) box.appendChild(field('Notes',e.notes,{notes:true}));
    const a=el('div','actions');
    const ed=el('button','btn ghost small','Edit');ed.type='button';ed.onclick=()=>openDlg(e);
    const ar=el('button','btn ghost small',e.archived?'Unarchive':'Archive');ar.type='button';
    ar.onclick=async()=>{e.archived=!e.archived;await persist();render();toast(e.archived?'Account archived':'Account restored');};
    const del=el('button','btn danger small','Delete');del.type='button';
    del.onclick=async()=>{ if(del.dataset.sure){entries=entries.filter(x=>x.id!==e.id);openAcct=null;await persist();render();toast('Account deleted');}
      else{del.dataset.sure=1;del.textContent='Tap again to delete';} };
    a.append(ed,ar,del); box.appendChild(a); return box;
  }

  function render(){
    const q=$('q').value.trim().toLowerCase(), list=$('list'); list.textContent='';
    const nArch=entries.filter(e=>e.archived).length;
    const t=$('archToggle'); t.textContent=showArch?'Hide archived':'Show archived'+(nArch?' ('+nArch+')':''); t.setAttribute('aria-pressed',showArch);
    const hits=entries.filter(e=>(showArch||!e.archived)&&(!q||e.subject.toLowerCase().includes(q)||(e.notes||'').toLowerCase().includes(q)));
    $('count').textContent=hits.length+(hits.length===1?' account':' accounts');
    if(!hits.length){
      list.appendChild(el('div','empty',!entries.length?'No accounts yet. Choose Add account to save your first one.':(q?'Nothing matches that search in subjects or notes.':'All accounts are archived. Choose Show archived to see them.')));
      return;
    }
    const groups=new Map();
    hits.forEach(e=>{const k=gk(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);});
    let last='';
    [...groups.keys()].sort(byName).forEach(k=>{
      const accts=groups.get(k).sort((a,b)=>byName(a.user||'',b.user||''));
      const name=accts[0].subject.trim(), isOpen=openId===k;
      const ch=/[a-z]/i.test(name[0])?name[0].toUpperCase():'#';
      if(ch!==last){list.appendChild(el('div','grp',ch));last=ch;}
      const item=el('div','item'+(isOpen?' open':'')+(accts.every(x=>x.archived)?' arch':''));
      const b=el('button','subject'); b.type='button'; b.setAttribute('aria-expanded',isOpen);
      const nm=el('span','nm'); nm.appendChild(document.createTextNode(name));
      if(q&&!k.includes(q)) nm.appendChild(el('small','hint','Found in notes'));
      b.appendChild(nm);
      if(accts.length>1) b.appendChild(el('span','tag',accts.length+' accounts'));
      if(accts.every(x=>x.archived)) b.appendChild(el('span','tag','Archived'));
      b.appendChild(el('span','chev','\u203A'));
      b.onclick=()=>{openId=isOpen?null:k;openAcct=null;render();};
      item.appendChild(b);
      if(isOpen){
        const d=el('div','detail');
        accts.forEach(e=>d.appendChild(acctBlock(e,accts.length>1)));
        item.appendChild(d);
      }
      list.appendChild(item);
    });
  }
  $('archToggle').onclick=()=>{showArch=!showArch;openId=null;openAcct=null;render();};
  $('q').addEventListener('input',()=>{openId=null;openAcct=null;render();});

  /* add / edit */
  let editing=null;
  function openDlg(e){
    editing=e||null;
    $('dlgTitle').textContent=e?'Edit account':'Add account';
    $('f-subject').value=e?e.subject:''; $('f-user').value=e?e.user:'';
    $('f-pass').value=e?e.pass:''; $('f-notes').value=e?e.notes:'';
    const dl=$('subjects'); dl.textContent='';
    [...new Set(entries.map(x=>x.subject.trim()))].sort(byName).forEach(n=>{const o=document.createElement('option');o.value=n;dl.appendChild(o);});
    dupCheck(); $('dlg').showModal(); $('f-subject').focus();
  }
  function dupCheck(){
    const k=$('f-subject').value.trim().toLowerCase(), n=$('dupNote');
    const c=k?entries.filter(x=>x!==editing&&gk(x)===k).length:0;
    n.classList.toggle('hidden',!c);
    if(c) n.textContent='You already have '+(c===1?'an account':c+' accounts')+' under this subject. This one will be grouped with '+(c===1?'it':'them')+', so use the username to tell them apart.';
  }
  $('f-subject').addEventListener('input',dupCheck);
  $('addBtn').onclick=()=>openDlg();
  $('cancelEntry').onclick=()=>$('dlg').close();
  $('entryForm').addEventListener('submit',async ()=>{
    const data={subject:$('f-subject').value.trim(),user:$('f-user').value.trim(),pass:$('f-pass').value,notes:$('f-notes').value.trim()};
    if(!data.subject) return;
    if(editing) Object.assign(editing,data);
    else{ editing={id:crypto.randomUUID(),...data}; entries.push(editing); }
    openId=gk(editing); openAcct=editing.id; $('q').value=''; await persist(); render(); toast('Account saved');
  });
})();
