(function(){
'use strict';
const M=window.MyUang,KEY='myuang-family-v2',root=document.getElementById('app');if(!M||!root)return;
let state=M.seed(),ui={},route=root.dataset.route||'home',undo=null,toastTimer;
try{const stored=JSON.parse(localStorage.getItem(KEY)||'null');if(stored&&stored.version===2&&stored.kids?.raka&&stored.kids?.nadia)state=stored;}catch{}
function save(next){state=next;try{localStorage.setItem(KEY,JSON.stringify(state));return true;}catch{toast('Penyimpanan browser tidak tersedia. Perubahan hanya berlaku selama halaman ini terbuka.');return false;}}
function render(keepScroll=false){const scroll=root.querySelector('.content')?.scrollTop||0;root.innerHTML=M.render(route,state,ui);document.title=M.titles[route]+' · MyUang';const side=M.desktop(state,route);const rail=document.getElementById('desktop-rail'),aside=document.getElementById('desktop-aside');if(rail)rail.innerHTML=side.rail;if(aside)aside.innerHTML=side.aside;if(keepScroll)root.querySelector('.content').scrollTop=scroll;}
function go(next,push=true){if(!M.routes[next])return;route=next;if(['parent','allowance','budget','discussion'].includes(next))save(M.mutate(state,{type:'role',role:'parent'}));if(['home','record','habits'].includes(next))save(M.mutate(state,{type:'role',role:'child'}));if(push)history.pushState({route},'',location.pathname+'?view='+encodeURIComponent(route));render();}
function toast(message,withUndo=false){let el=document.getElementById('toast');if(!el){el=document.createElement('div');el.id='toast';el.className='toast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.append(el);}el.replaceChildren(document.createTextNode(message));if(withUndo){const b=document.createElement('button');b.type='button';b.textContent='Urungkan';b.dataset.action='undo';b.style.cssText='margin-left:12px;color:#d6ee8e;background:none;border:0;text-decoration:underline;padding:6px';el.append(b);}el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,withUndo?10000:5000);}
function apply(a){if(a.type!=='deleteRecord')undo=null;save(M.mutate(state,a));}
document.addEventListener('click',e=>{const a=e.target.closest('[data-route]');if(a&&!(e.ctrlKey||e.metaKey||e.shiftKey)){e.preventDefault();go(a.dataset.route);return;}const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const action=b.dataset.action;try{switch(action){
case'kind':ui.kind=b.dataset.value;render();break;
case'quickAmount':{const input=root.querySelector('[name="amount"]');input.value=b.dataset.value;input.focus();break;}
case'filter':ui.filter=b.dataset.value;render();break;
case'period':ui.period=b.dataset.value;render();break;
case'kid':apply({type:'kid',id:b.dataset.id});render();break;
case'switchParent':apply({type:'role',role:'parent'});go('parent');break;
case'switchChild':apply({type:'role',role:'child'});go('home');break;
case'received':ui.kind='income';ui.recordAmount=M.current(state).allowance.amount;go('record');break;
case'editGoal':ui.editGoal=!ui.editGoal;render();break;
case'habit':apply({type:'habit'});render(true);toast('Langkah kecil hari ini sudah tercatat.');break;
case'quizAnswer':apply({type:'quizAnswer',answer:b.dataset.value});render();break;
case'quizNext':apply({type:'quizNext'});render();break;
case'quizReset':apply({type:'quizReset'});render();break;
case'deleteRecord':undo=JSON.parse(JSON.stringify(state));apply({type:'deleteRecord',id:b.dataset.id});render(true);toast('Catatan dibatalkan.',true);break;
case'undo':if(undo){save(undo);undo=null;render(true);toast('Catatan dikembalikan.');}break;
case'resetDemo':if(ui.confirmReset){save(M.seed());ui={};go('home');toast('Data contoh dipulihkan.');}else{ui.confirmReset=true;b.textContent='Tekan sekali lagi untuk pulihkan semua data contoh';toast('Catatan lokal akan diganti data contoh. Tekan lagi jika ingin melanjutkan.');}break;
}}catch(error){toast(error.message);}});
document.addEventListener('submit',e=>{const form=e.target.closest('[data-form]');if(!form)return;e.preventDefault();if(!form.reportValidity())return;const data=Object.fromEntries(new FormData(form)),type=form.dataset.form;try{switch(type){
case'record':{apply({type:'record',kind:data.kind,amount:Number(data.amount),category:data.category,note:data.note,date:data.date,id:globalThis.crypto?.randomUUID?.()||'r-'+Date.now()});ui.recordAmount='';go('success');break;}
case'reserve':apply({type,amount:Number(data.amount)});render();toast('Alokasi target diperbarui.');break;
case'releaseReserve':apply({type,amount:Number(data.amount)});render();toast('Alokasi disesuaikan dengan kebutuhanmu.');break;
case'saveGoal':apply({type,amount:Number(data.amount)});render();toast('Uang yang sudah dipisahkan tercatat di target.');break;
case'goal':apply({type,name:data.name,amount:Number(data.amount),weekly:Number(data.weekly)});ui.editGoal=false;render();toast('Rencana target diperbarui.');break;
case'simulation':if(!Number.isSafeInteger(Number(data.amount))||Number(data.amount)<=0)throw Error('Masukkan nominal bulat lebih dari Rp0.');ui.simAmount=Number(data.amount);ui.simName=data.name;render();break;
case'plan':apply({type,name:data.name,amount:Number(data.amount),note:data.note});render();toast('Rencana tersimpan di ruang diskusi keluarga.');break;
case'reconcile':apply({type,amount:Number(data.amount),note:data.note});go('home');toast('Catatan sudah dicocokkan dengan uang sebenarnya.');break;
case'budget':apply({type,values:data});render();toast('Anggaran mingguan disimpan.');break;
case'allowance':apply({type,amount:Number(data.amount),frequency:data.frequency,next:data.next});render();toast('Rencana uang saku disimpan.');break;
case'discuss':apply({type,id:data.id,message:data.message});render();toast('Hasil obrolan keluarga disimpan.');break;
}}catch(error){const el=form.querySelector('.form-error');if(el){el.hidden=false;el.textContent=error.message;el.scrollIntoView({block:'nearest'});}else toast(error.message);}});
window.addEventListener('popstate',()=>{const next=new URLSearchParams(location.search).get('view');go(next&&M.routes[next]?next:root.dataset.route||'home',false);});
window.addEventListener('storage',e=>{if(e.key===KEY){try{const updated=JSON.parse(e.newValue);if(updated?.version===2){state=updated;render(true);}}catch{}}});
const requested=new URLSearchParams(location.search).get('view');go(requested&&M.routes[requested]?requested:route,false);
})();
