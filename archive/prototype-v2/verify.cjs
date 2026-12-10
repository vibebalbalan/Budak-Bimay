const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const files=fs.readdirSync(__dirname).filter(f=>f.endsWith('.html'));
let links=0;
for(const f of files){
  const html=fs.readFileSync(path.join(__dirname,f),'utf8');
  for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)){
    const ref=match[1];
    if(/^(https?:|#|data:)/.test(ref))continue;
    if(!fs.existsSync(path.resolve(__dirname,ref)))throw Error(f+' has a missing local reference: '+ref);
    links++;
  }
  if(/>Bayar<|>Top-up<|Pembayaran berhasil|Transaksi ditolak|Tugas berbayar/.test(html))throw Error('Obsolete payment flow in '+f);
  if(!html.includes('<x-dc>')||!html.includes('data-dc-script'))throw Error('Missing canvas structure: '+f);
}
const canvas=JSON.parse(fs.readFileSync(path.join(__dirname,'canvas.json'),'utf8'));
for(const f of Object.keys(canvas.boards))if(!fs.existsSync(path.join(__dirname,f)))throw Error('Missing canvas board: '+f);
for(const f of ['app-core.js','app.js'])new vm.Script(fs.readFileSync(path.join(__dirname,f),'utf8'),{filename:f});
console.log(`${files.length} HTML files, ${links} local asset/navigation references, ${Object.keys(canvas.boards).length} canvas boards: valid.`);
console.log('Application scripts parse successfully. Obsolete payment screens have been replaced.');
