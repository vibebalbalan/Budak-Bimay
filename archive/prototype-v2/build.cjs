const fs=require('node:fs');
const path=require('node:path');
const M=require('./app-core.js');
const css=fs.readFileSync(path.join(__dirname,'styles.css'),'utf8');
const data=M.seed();
function page(title,markup,{desktop=false,route='',width=390,height=844}={}){return `<!doctype html>\n<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#185845"><title>${title} · MyUang</title>${route?'<script src="./app-core.js" defer></script><script src="./app.js" defer></script>':''}</head><body${desktop?' class="standalone"':''}>${desktop?'<aside class="desktop-rail" id="desktop-rail"></aside>':''}<x-dc><style>${css}</style>${route?`<div id="app" data-route="${route}">`:''}${markup}${route?'</div>':''}</x-dc>${desktop?'<aside class="desktop-aside" id="desktop-aside"></aside>':''}<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${width},"height":${height}}}'>class Component extends DCLogic { renderVals(){return {};} }</script></body></html>\n`;}
for(const [route,file]of Object.entries(M.routes)){const screenData=JSON.parse(JSON.stringify(data));if(['parent','allowance','budget','discussion','report'].includes(route))screenData.role='parent';fs.writeFileSync(path.join(__dirname,file),page(M.titles[route],M.render(route,screenData),{route}));}
fs.writeFileSync(path.join(__dirname,'index.html'),page('Uang saku terencana',M.render('home',data),{desktop:true,route:'home'}));
fs.writeFileSync(path.join(__dirname,'Main.dc.html'),page('Design system v2',M.designSheet(),{width:1280,height:1900}));
fs.writeFileSync(path.join(__dirname,'Infografis-A4.dc.html'),page('Perjalanan MyUang',M.infographic(),{width:794,height:1123}));
const canvas=JSON.parse(fs.readFileSync(path.join(__dirname,'canvas.json'),'utf8'));
for(const [route,file]of Object.entries(M.routes)){if(canvas.boards[file])canvas.boards[file].title=M.titles[route];else{const i=Object.keys(canvas.boards).length-21;canvas.boards[file]={x:1480+i*470,y:5356,w:390,h:844,title:M.titles[route],is_interactive:true};canvas.order.push(file);}}
canvas.boards['Main.dc.html'].h=1900;canvas.boards['Main.dc.html'].title='MyUang · Design system v2';canvas.boards['Infografis-A4.dc.html'].y=6520;
canvas.notes.batchB.text='Batch B · Kesepakatan keluarga';canvas.notes.batchD.text='Batch D · Rencana & refleksi';canvas.notes.batchE={x:1480,y:5056,text:'Batch E · Catat & kenali uangmu',kind:'title1',maxW:2400};
canvas.notes.alurDemo.text='MyUang v2 · Catat, rencanakan, bertumbuh\n\n1. Pengenalan → Pilih ruang → Jelajahi keluarga contoh\n2. Anak: Beranda → Catat uang / Simulasi / Cocokkan uang\n3. Target: Alokasikan → Pisahkan di luar aplikasi → Konfirmasi tersimpan\n4. Orang tua: Rencana uang saku → Anggaran → Ruang diskusi → Cerita uang\n5. Buka index.html untuk prototipe responsif dengan penyimpanan lokal.';
fs.writeFileSync(path.join(__dirname,'canvas.json'),JSON.stringify(canvas,null,2)+'\n');
console.log(`Generated ${Object.keys(M.routes).length} screens, index, design system, infographic, and canvas.`);
