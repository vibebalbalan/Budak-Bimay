const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const M=require('./app-core.js');
const source=fs.readFileSync(require('node:path').join(__dirname,'app.js'),'utf8');
function boot(storage=new Map()){
  const handlers={},root={dataset:{route:'home'},innerHTML:'',querySelector:()=>({scrollTop:0})};
  const elements={app:root};
  const location={pathname:'/index.html',search:''};
  const element=()=>({style:{},dataset:{},setAttribute(){},replaceChildren(){},append(){},hidden:false});
  const context={console,URLSearchParams,location,history:{pushState(_state,_title,url){location.search=url.includes('?')?'?'+url.split('?')[1]:'';}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setTimeout:()=>1,clearTimeout(){},FormData:class{constructor(form){this.data=form.values;}*[Symbol.iterator](){yield*Object.entries(this.data);}},document:{getElementById:id=>elements[id]||null,addEventListener:(name,fn)=>handlers[name]=fn,createElement:()=>element(),createTextNode:s=>s,body:{append(el){elements[el.id]=el;}}},window:{MyUang:M,addEventListener:(name,fn)=>handlers[name]=fn}};
  vm.runInNewContext(source,context,{filename:'app.js'});
  return {root,storage,context,state:()=>JSON.parse(storage.get('myuang-family-v2')),click(action,data={}){const b={dataset:{action,...data}};handlers.click({target:{closest:s=>s==='[data-action]'?b:null}});},navigate(route){handlers.click({target:{closest:s=>s==='[data-route]'?{dataset:{route}}:null},preventDefault(){}});},submit(type,values){const error={hidden:true,textContent:'',scrollIntoView(){}};const form={dataset:{form:type},values,reportValidity:()=>true,querySelector:()=>error};handlers.submit({target:{closest:()=>form},preventDefault(){}});return error;}};
}
test('App expense flow updates dashboard, success screen and persisted data after reload',()=>{
  let app=boot();app.navigate('record');assert.match(app.root.innerHTML,/data-form="record"/);
  app.submit('record',{kind:'expense',amount:'5000',category:'Jajan',note:'Roti',date:M.dateKey()});
  assert.match(app.root.innerHTML,/Catatanmu/);assert.equal(M.cash(M.current(app.state())),85000);
  app=boot(app.storage);assert.match(app.root.innerHTML,/Rp85\.000/);
});
test('A simulated purchase can become a discussion, with no money movement',()=>{
  const app=boot();app.navigate('simulation');app.submit('simulation',{name:'Buku gambar',amount:'35000'});app.navigate('plan');
  assert.match(app.root.innerHTML,/Buku gambar/);app.submit('plan',{name:'Buku gambar',amount:'35000',note:'Untuk menggambar'});
  app.click('switchParent');app.navigate('discussion');assert.match(app.root.innerHTML,/Buku gambar/);
  const id=M.current(app.state()).plans[0].id;app.submit('discuss',{id,message:'Beli setelah kebutuhan sekolah cukup.'});
  assert.match(app.root.innerHTML,/Sudah dibicarakan/);assert.equal(M.cash(M.current(app.state())),90000);
});
test('Invalid form input shows an error without changing persisted money',()=>{
  const app=boot();app.navigate('record');const error=app.submit('record',{kind:'expense',amount:'-50',category:'Jajan',date:M.dateKey()});
  assert.equal(error.hidden,false);assert.equal(M.cash(M.current(app.state())),90000);assert.match(app.root.innerHTML,/data-form="record"/);
});
test('Cancel and undo restore the complete saving state',()=>{
  const app=boot();app.navigate('goal');app.submit('saveGoal',{amount:'10000'});const id=M.current(app.state()).records[0].id;
  app.navigate('history');app.click('deleteRecord',{id});assert.equal(M.current(app.state()).goal.saved,270000);
  app.click('undo');assert.equal(M.current(app.state()).goal.saved,280000);assert.equal(M.cash(M.current(app.state())),80000);
});
