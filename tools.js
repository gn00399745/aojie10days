/* =========================================================
   旅途小工具：🍽️ 菜單翻譯＋點餐、🚻 附近廁所
   ========================================================= */
(function(){
const $ = (s,r=document)=>r.querySelector(s);
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 過敏原 ---------- */
const AL = {
  pork:{zh:'豬肉', de:'Schweinefleisch', cs:'vepřové maso', ic:'🐷'},
  beef:{zh:'牛肉', de:'Rindfleisch', cs:'hovězí maso', ic:'🐮'},
  milk:{zh:'奶', de:'Milch', cs:'mléko', ic:'🥛'},
  egg:{zh:'蛋', de:'Eier', cs:'vejce', ic:'🥚'},
  gluten:{zh:'麩質', de:'Gluten', cs:'lepek', ic:'🌾'},
  nuts:{zh:'堅果', de:'Nüsse', cs:'ořechy', ic:'🥜'},
  fish:{zh:'魚', de:'Fisch', cs:'ryby', ic:'🐟'},
  alc:{zh:'酒精', de:'Alkohol', cs:'alkohol', ic:'🍷'},
};

/* ---------- 菜單字典 [原文, 中文, 說明, 過敏原, 招牌?] ---------- */
const MENU = {
  at:{name:'奧地利菜單', sub:'Speisekarte・德語', lang:'de', cur:'€', secs:[
    {t:'湯 Suppen', items:[
      ['Frittatensuppe','煎餅絲清湯','牛肉清湯加切絲的薄煎餅，最常見的前菜湯',['beef','egg','milk','gluten'],1],
      ['Leberknödelsuppe','肝丸子湯','清湯裡一顆大肝丸子，奧地利傳統',['beef','egg','gluten']],
      ['Grießnockerlsuppe','粗麥粉丸子湯','軟軟的麵丸子，口味清淡',['beef','egg','milk','gluten']],
      ['Gulaschsuppe','匈牙利紅椒牛肉湯','濃濃紅椒味，冷天喝很暖',['beef']],
      ['Knoblauchcremesuppe','大蒜奶油湯','',['milk','gluten']],
    ]},
    {t:'主菜 Hauptspeisen', items:[
      ['Wiener Schnitzel vom Kalb','維也納炸小牛排','薄薄一大片，擠檸檬吃。只寫 Wiener Schnitzel 才保證是小牛肉',['beef','egg','gluten'],1],
      ['Schnitzel vom Schwein','炸豬排','「Wiener Art」也常是豬肉，比小牛排便宜',['pork','egg','gluten']],
      ['Tafelspitz','清燉牛臀肉','皇帝最愛，配蘋果辣根醬、炸馬鈴薯餅',['beef'],1],
      ['Rindsgulasch mit Semmelknödel','紅椒燉牛肉配麵包丸子','',['beef','egg','milk','gluten']],
      ['Schweinsbraten','烤豬肉','常配酸菜、麵包丸子',['pork','gluten']],
      ['Stelze','烤豬腳','皮脆肉嫩，份量很大，可兩人分',['pork'],1],
      ['Backhendl','奧式炸雞','',['egg','gluten']],
      ['Käsespätzle','起司麵疙瘩','加炸洋蔥酥，素食可點',['milk','egg','gluten']],
      ['Kaspressknödel','起司煎丸子','常放在湯裡或配沙拉',['milk','egg','gluten']],
      ['Bratwurst / Käsekrainer','烤香腸／起司香腸','路邊攤最常見，配芥末和麵包',['pork','milk']],
      ['Forelle Müllerin','奶油煎鱒魚','湖區（哈修塔特）的特色',['fish','milk','gluten']],
      ['Zwiebelrostbraten','洋蔥煎牛排','',['beef','gluten']],
    ]},
    {t:'配菜 Beilagen', items:[
      ['Erdäpfelsalat','奧式馬鈴薯沙拉','酸酸的醋味，不是美乃滋',[]],
      ['Pommes','薯條','',[]],
      ['Semmelknödel','麵包丸子','',['egg','milk','gluten']],
      ['Sauerkraut','酸菜','',[]],
      ['Gemischter Salat','綜合沙拉','',[]],
    ]},
    {t:'甜點 Desserts', items:[
      ['Apfelstrudel','蘋果捲','熱的，淋香草醬或配鮮奶油',['gluten','milk','egg'],1],
      ['Sachertorte','薩赫蛋糕','巧克力杏桃蛋糕，配無糖鮮奶油',['gluten','milk','egg'],1],
      ['Kaiserschmarrn','皇帝煎餅碎','撒糖粉、配李子醬，份量大',['gluten','milk','egg'],1],
      ['Palatschinken','奧式可麗餅','常包杏桃果醬',['gluten','milk','egg']],
      ['Topfenstrudel','乳酪捲','',['gluten','milk','egg']],
      ['Germknödel','罌粟籽甜包子','大顆熱包子，淋奶油、撒罌粟籽',['gluten','milk']],
    ]},
    {t:'飲料 Getränke', items:[
      ['Wiener Melange','米朗琪咖啡','維也納招牌，咖啡加奶泡',['milk'],1],
      ['Einspänner','單駕馬車咖啡','黑咖啡上面一大坨鮮奶油',['milk']],
      ['Heiße Schokolade','熱巧克力','',['milk']],
      ['Tee','茶','',[]],
      ['Mineralwasser still / prickelnd','礦泉水（無氣泡／有氣泡）','',[]],
      ['Leitungswasser','自來水','維也納的自來水是阿爾卑斯山泉，有些店免費',[]],
      ['Apfelsaft gespritzt','蘋果汁兌氣泡水','',[]],
      ['Almdudler','阿爾卑斯草本汽水','奧地利國民汽水',[]],
      ['Bier','啤酒','',['gluten','alc']],
      ['Glühwein','熱紅酒','',['alc']],
      ['Kinderpunsch','兒童熱果汁（無酒精）','',[]],
    ]},
  ]},
  cz:{name:'捷克菜單', sub:'Jídelní lístek・捷克語', lang:'cs', cur:'Kč', secs:[
    {t:'湯 Polévky', items:[
      ['Česnečka','大蒜湯','常加起司和炸麵包丁，捷克人的感冒良方',['milk','gluten'],1],
      ['Kulajda','蘑菇蒔蘿奶油湯','加水波蛋和馬鈴薯，南波希米亞特色',['milk','egg']],
      ['Gulášová polévka','紅椒牛肉湯','',['beef']],
      ['Bramboračka','馬鈴薯湯','有蘑菇和香料',['gluten']],
      ['Hovězí vývar','牛肉清湯','常加麵條或肝丸子',['beef','gluten']],
    ]},
    {t:'主菜 Hlavní jídla', items:[
      ['Svíčková na smetaně','奶油醬燉牛肉','配麵包丸子、蔓越莓、鮮奶油，捷克國菜',['beef','milk','gluten','egg'],1],
      ['Vepřo knedlo zelo','烤豬肉＋麵包丸子＋酸菜','最經典的捷克家常菜',['pork','gluten','egg'],1],
      ['Pečená kachna','捷克烤鴨','配紫甘藍和丸子',['gluten']],
      ['Vepřové koleno','烤豬腳','超大份，可兩三人分',['pork'],1],
      ['Guláš s knedlíkem','燉牛肉配麵包丸子','',['beef','gluten','egg']],
      ['Smažený sýr','炸起司','配塔塔醬、薯條，素食可點',['milk','egg','gluten'],1],
      ['Řízek','炸肉排（多為豬肉）','',['pork','egg','gluten']],
      ['Pstruh','鱒魚','',['fish']],
      ['Kapr','鯉魚','捷克聖誕夜的傳統菜，多半炸的',['fish','gluten','egg']],
      ['Bramboráky','馬鈴薯煎餅','加大蒜和馬鬱蘭，香脆',['egg','gluten']],
      ['Utopenec','醃香腸','配啤酒的小菜',['pork']],
      ['Nakládaný hermelín','醃卡門貝爾起司','配啤酒的小菜',['milk']],
    ]},
    {t:'配菜 Přílohy', items:[
      ['Houskové knedlíky','麵包丸子','',['gluten','egg','milk']],
      ['Bramborové knedlíky','馬鈴薯丸子','',['gluten','egg']],
      ['Hranolky','薯條','',[]],
      ['Bramborový salát','馬鈴薯沙拉','',['egg']],
      ['Zelí','酸菜／燉甘藍','',[]],
    ]},
    {t:'甜點 Dezerty', items:[
      ['Medovník','蜂蜜蛋糕','',['gluten','milk','egg','nuts'],1],
      ['Palačinky','捷克可麗餅','',['gluten','milk','egg']],
      ['Ovocné knedlíky','水果丸子','甜的丸子包水果，淋奶油和糖',['gluten','milk','egg']],
      ['Jablečný závin','蘋果捲','',['gluten','milk','egg']],
      ['Trdelník','煙囪捲','街頭甜點，觀光客多',['gluten','milk','egg']],
    ]},
    {t:'飲料 Nápoje', items:[
      ['Pivo (malé / velké)','啤酒（小杯 0.3L／大杯 0.5L）','捷克啤酒比水便宜',['gluten','alc'],1],
      ['Budějovický Budvar','捷克百威啤酒','和美國百威不同，麥香較濃',['gluten','alc']],
      ['Plzeň / Pilsner Urquell','皮爾森啤酒','',['gluten','alc']],
      ['Nealkoholické pivo','無酒精啤酒','',['gluten']],
      ['Neperlivá voda / Perlivá voda','礦泉水（無氣泡／有氣泡）','',[]],
      ['Kofola','捷克可樂','捷克國民汽水，草本味',[]],
      ['Svařák','熱紅酒','',['alc']],
      ['Medovina','蜂蜜酒','',['alc']],
      ['Káva / Čaj','咖啡／茶','',[]],
      ['Horká čokoláda','熱巧克力','',['milk']],
    ]},
  ]},
};
const ORDER_TXT = {
  de:{h:'Bestellung', hi:'Wir möchten bitte bestellen:', al:'Allergie / bitte ohne:', bye:'Danke schön!'},
  cs:{h:'Objednávka', hi:'Prosím, objednáváme si:', al:'Alergie / prosím bez:', bye:'Děkujeme!'},
};

/* ---------- 狀態 ---------- */
const KEY='acx-menu-order-v1';
let st = (()=>{ try{ return JSON.parse(localStorage.getItem(KEY))||null; }catch(e){ return null; } })()
  || {country:'at', items:[], allergy:[], rate:{'€':35, 'Kč':1.45}};
const save=()=>{ try{ localStorage.setItem(KEY, JSON.stringify(st)); }catch(e){} };

/* ---------- 共用面板 ---------- */
function sheet(id, title, sub){
  let el = document.getElementById(id);
  if(el) return el;
  el = document.createElement('div'); el.id=id; el.className='tool-ov';
  el.innerHTML = `<div class="tool-sheet" role="dialog" aria-label="${esc(title)}">
    <div class="tool-head"><h2>${title}</h2><div class="tool-sub">${sub}</div></div>
    <div class="tool-body"></div>
    <div class="tool-foot"><button type="button" class="tool-close" aria-label="關閉">✕</button><span class="tool-foot-note"></span></div>
  </div>`;
  el.addEventListener('click', e=>{ if(e.target===el || e.target.closest('.tool-close')) closeSheet(el); });
  document.body.appendChild(el); return el;
}
function openSheet(el){ el.classList.add('show'); document.body.classList.add('modal-open'); document.body.style.overflow='hidden'; }
function closeSheet(el){ el.classList.remove('show'); document.body.classList.remove('modal-open'); document.body.style.overflow=''; }
function toast(msg){ const t=document.createElement('div'); t.className='jr-toast'; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),1800); }

/* =========================================================
   🍽️ 菜單翻譯＋點餐
   ========================================================= */
let menuQuery='';
function findDish(orig){
  for(const c of Object.values(MENU)) for(const s of c.secs) for(const d of s.items) if(d[0]===orig) return d;
  return null;
}
function renderMenu(){
  const el = sheet('menuSheet','🍽️ 菜單翻譯・點餐','看不懂菜單？找到菜名按 ⊕ 加進點餐單，再拿給店員看');
  const body = $('.tool-body', el);
  const M = MENU[st.country];
  const q = menuQuery.trim().toLowerCase();
  const n = st.items.reduce((a,b)=>a+b.qty,0);
  const hit = d=> !q || (d[0]+d[1]+d[2]).toLowerCase().includes(q);
  body.innerHTML = `
    <div class="mn-tabs">
      ${Object.entries(MENU).map(([k,c])=>`<button type="button" data-mn-country="${k}" class="${k===st.country?'on':''}">${k==='at'?'🇦🇹':'🇨🇿'} ${c.name}</button>`).join('')}
    </div>
    <div class="mn-tools">
      <input type="search" class="mn-search" placeholder="🔍 輸入菜單上的字，例如 Schnitzel、knedlík" value="${esc(menuQuery)}">
      <a class="mn-cam" href="https://translate.google.com/?sl=auto&tl=zh-TW&op=images" target="_blank" rel="noopener">📷 字典裡找不到？用 Google 翻譯相機拍菜單</a>
    </div>
    <div class="mn-paper">
      <div class="mn-orn">❦</div>
      <div class="mn-title">${M.name}</div>
      <div class="mn-paper-sub">${M.sub}</div>
      ${M.secs.map(s=>{ const its=s.items.filter(hit); if(!its.length) return ''; return `
        <div class="mn-sec"><span>${s.t}</span></div>
        ${its.map(d=>{ const inOrder=st.items.find(x=>x.orig===d[0]); return `
          <div class="mn-row">
            <div class="mn-main">
              <div class="mn-zh"><b>${d[1]}</b><i class="mn-dots"></i></div>
              <div class="mn-orig">${d[0]}</div>
              ${d[2]?`<div class="mn-desc">${d[2]}</div>`:''}
              <div class="mn-tags">${d[4]?'<span class="sig">必吃</span>':''}${d[3].map(a=>`<span class="${st.allergy.includes(a)?'warn':''}">${AL[a].ic} ${AL[a].zh}</span>`).join('')}</div>
            </div>
            <button type="button" class="mn-add${inOrder?' on':''}" data-mn-add="${esc(d[0])}" aria-label="加入 ${esc(d[1])}">${inOrder?inOrder.qty:'+'}</button>
          </div>`; }).join('')}`; }).join('') || '<p class="mn-empty">字典裡找不到這道菜。可以用下面「自己輸入」加進點餐單，或用 Google 翻譯相機拍菜單。</p>'}
      <div class="mn-orn">❦</div>
      <div class="mn-custom">
        <div class="mn-custom-h">✍️ 自己輸入菜單上的菜名</div>
        <input type="text" class="mn-c-orig" placeholder="照抄菜單原文，例如 Tagessuppe">
        <input type="text" class="mn-c-zh" placeholder="中文備註（自己看的，可不填）">
        <button type="button" class="mn-c-add">＋ 加入點餐單</button>
      </div>
    </div>
    <div class="mn-allergy">
      <div class="mn-allergy-h">⚠️ 我不吃／過敏（會標紅，並寫在給店員看的單上）</div>
      <div class="mn-chips">${Object.entries(AL).map(([k,a])=>`<button type="button" data-mn-al="${k}" class="${st.allergy.includes(k)?'on':''}">${a.ic} ${a.zh}</button>`).join('')}</div>
    </div>
    <div class="mn-spacer"></div>
    ${n?`<div class="mn-bar">
      <button type="button" class="mn-bar-btn" data-mn-cart>🧾 點餐單 <b>${n}</b> 道　查看 ›</button>
    </div>`:''}`;
  $('.tool-foot-note', el).textContent = 'Guten Appetit!';
}
function renderCart(){
  const el = sheet('menuSheet','','');
  const body = $('.tool-body', el);
  const cur = MENU[st.country].cur, rate = st.rate[cur];
  let total=0, priced=true;
  st.items.forEach(x=>{ const p=parseFloat(x.price); if(isNaN(p)) priced=false; else total+=p*x.qty; });
  body.innerHTML = `
    <button type="button" class="mn-back" data-mn-back>‹ 回到菜單</button>
    <h3 class="mn-cart-h">🧾 我的點餐單</h3>
    ${st.items.length? `<ul class="mn-cart">
      ${st.items.map((x,i)=>{ const d=findDish(x.orig); return `
        <li>
          <div class="mn-cart-name"><b>${esc(d?d[1]:(x.zh||x.orig))}</b><small>${esc(x.orig)}</small></div>
          <div class="mn-qty">
            <button type="button" data-mn-q="${i}" data-d="-1" aria-label="減少">−</button><span>${x.qty}</span><button type="button" data-mn-q="${i}" data-d="1" aria-label="增加">＋</button>
          </div>
          <label class="mn-price">${cur}<input type="number" inputmode="decimal" step="0.1" min="0" placeholder="價錢" data-mn-p="${i}" value="${esc(x.price??'')}"></label>
        </li>`; }).join('')}
    </ul>
    <div class="mn-total">合計 <b>${cur} ${total.toFixed(cur==='Kč'?0:2)}</b> ≈ NT$ ${Math.round(total*rate).toLocaleString()}
      ${priced?'':'<small>（輸入菜單上的價錢就會幫你加總）</small>'}
      <label class="mn-rate">匯率 1 ${cur} ≈ NT$ <input type="number" step="0.01" data-mn-rate value="${rate}"></label>
      <small>價格多半含稅；奧地利習慣多給約 5–10% 小費，捷克把尾數進位。</small>
    </div>
    <button type="button" class="mn-show" data-mn-show>🙋 給店員看</button>
    <button type="button" class="mn-clear" data-mn-clear>清空點餐單</button>`
    : '<p class="mn-empty">還沒有點菜，回菜單按 ⊕ 加入。</p>'}`;
}
function renderShow(){
  const T = ORDER_TXT[MENU[st.country].lang];
  const ov = document.createElement('div'); ov.className='mn-waiter';
  ov.innerHTML = `<div class="mn-w-card">
      <div class="mn-w-h">${T.h}</div>
      <div class="mn-w-hi">${T.hi}</div>
      <ul>${st.items.map(x=>`<li><b>${x.qty} ×</b> ${esc(x.orig)}</li>`).join('')}</ul>
      ${st.allergy.length?`<div class="mn-w-al">⚠️ ${T.al}<br><b>${st.allergy.map(a=>AL[a][MENU[st.country].lang]).join(', ')}</b></div>`:''}
      <div class="mn-w-bye">${T.bye}</div>
    </div>
    <div class="mn-w-tip">點一下關閉・把螢幕轉給店員看</div>`;
  ov.onclick=()=>ov.remove(); document.body.appendChild(ov);
}
function addItem(orig, zh){
  const ex = st.items.find(x=>x.orig===orig);
  if(ex) ex.qty++; else st.items.push({orig, zh:zh||'', qty:1, price:''});
  save();
}
function openMenu(){ const el=sheet('menuSheet','🍽️ 菜單翻譯・點餐','看不懂菜單？找到菜名按 ⊕ 加進點餐單，再拿給店員看'); renderMenu(); openSheet(el); }

document.addEventListener('click', e=>{
  const sh = e.target.closest('#menuSheet'); if(!sh) return;
  let b;
  if((b=e.target.closest('[data-mn-country]'))){ const k=b.dataset.mnCountry; if(k===st.country) return; if(st.items.length && !confirm('換國家會清空目前的點餐單，確定嗎？')) return; st.country=k; st.items=[]; menuQuery=''; save(); renderMenu(); }
  else if((b=e.target.closest('[data-mn-add]'))){ addItem(b.dataset.mnAdd); const sc=$('.tool-body',sh).scrollTop; renderMenu(); $('.tool-body',sh).scrollTop=sc; toast('已加入點餐單'); }
  else if((b=e.target.closest('[data-mn-al]'))){ const k=b.dataset.mnAl; st.allergy = st.allergy.includes(k)? st.allergy.filter(x=>x!==k) : [...st.allergy,k]; save(); const sc=$('.tool-body',sh).scrollTop; renderMenu(); $('.tool-body',sh).scrollTop=sc; }
  else if(e.target.closest('.mn-c-add')){ const o=$('.mn-c-orig',sh).value.trim(); if(!o){ $('.mn-c-orig',sh).focus(); return; } addItem(o, $('.mn-c-zh',sh).value.trim()); renderMenu(); toast('已加入點餐單'); }
  else if(e.target.closest('[data-mn-cart]')){ renderCart(); $('.tool-body',sh).scrollTop=0; }
  else if(e.target.closest('[data-mn-back]')){ renderMenu(); }
  else if((b=e.target.closest('[data-mn-q]'))){ const x=st.items[+b.dataset.mnQ]; x.qty+= +b.dataset.d; if(x.qty<=0) st.items.splice(+b.dataset.mnQ,1); save(); renderCart(); }
  else if(e.target.closest('[data-mn-show]')){ renderShow(); }
  else if(e.target.closest('[data-mn-clear]')){ if(confirm('清空點餐單？')){ st.items=[]; save(); renderCart(); } }
});
document.addEventListener('input', e=>{
  const sh = e.target.closest('#menuSheet'); if(!sh) return;
  if(e.target.matches('.mn-search')){ menuQuery=e.target.value; const pos=e.target.selectionStart; renderMenu(); const s=$('.mn-search',sh); s.focus(); s.setSelectionRange(pos,pos); }
});
document.addEventListener('change', e=>{
  const sh = e.target.closest('#menuSheet'); if(!sh) return;
  if(e.target.matches('[data-mn-p]')){ st.items[+e.target.dataset.mnP].price=e.target.value; save(); renderCart(); }
  if(e.target.matches('[data-mn-rate]')){ const v=parseFloat(e.target.value); if(v>0){ st.rate[MENU[st.country].cur]=v; save(); renderCart(); } }
});

/* =========================================================
   🚻 附近廁所（OpenStreetMap）
   ========================================================= */
const PLACES = [
  ['布拉格舊城廣場',50.0875,14.4213],['布拉格城堡',50.0904,14.4005],['CK 小鎮',48.8109,14.3152],
  ['薩爾茲堡舊城',47.7987,13.0456],['哈修塔特',47.5622,13.6493],['維也納史蒂芬廣場',48.2085,16.3731],['維也納美泉宮',48.1849,16.3122],
];
let WC_DATA = null;
const OVERPASS = ['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter'];
function dist(a,b,c,d){ const R=6371000, r=Math.PI/180; const x=(d-b)*r*Math.cos((a+c)/2*r), y=(c-a)*r; return Math.sqrt(x*x+y*y)*R; }
function fmtD(m){ return m<1000? `${Math.round(m/10)*10} 公尺` : `${(m/1000).toFixed(1)} 公里`; }
async function findToilets(lat,lng,label,radius=800){
  const body = $('.tool-body', $('#wcSheet'));
  const list = $('.wc-list', body);
  list.innerHTML = `<p class="wc-msg">🔎 正在找 ${esc(label)} 附近 ${radius>=1000?radius/1000+' 公里':radius+' 公尺'} 內的廁所…</p>`;
  let rows = [];
  // 1) 先用內建資料（出發前已下載行程沿途 10 個城鎮的公廁，離線也能用）
  try{
    if(!WC_DATA) WC_DATA = await (await fetch('toilets.json')).json();
    rows = WC_DATA.map(([la,lo,t])=>({la,lo,t,d:dist(lat,lng,la,lo)})).filter(x=>x.d<=radius);
  }catch(e){}
  // 2) 不在行程範圍內才即時查 OpenStreetMap
  if(!rows.length){
    list.innerHTML = `<p class="wc-msg">🔎 內建資料沒有這附近，改從網路查詢中（可能要等十幾秒）…</p>`;
    const q = `[out:json][timeout:20];nwr["amenity"="toilets"](around:${radius},${lat},${lng});out center 60;`;
    let data = null;
    for(const ep of OVERPASS){
      try{
        const ac = new AbortController(); const tm = setTimeout(()=>ac.abort(), 25000);
        const r = await fetch(ep, {method:'POST', body:'data='+encodeURIComponent(q), headers:{'Content-Type':'application/x-www-form-urlencoded'}, signal:ac.signal});
        clearTimeout(tm);
        if(!r.ok) continue;
        const j = await r.json();
        if(j && Array.isArray(j.elements)){ data=j; break; }
      }catch(err){ /* 換下一台 */ }
    }
    if(!data){
      list.innerHTML = `<p class="wc-msg">😵 連不上廁所資料（可能沒網路或伺服器忙）。<br><a href="https://www.google.com/maps/search/toilet/@${lat},${lng},16z" target="_blank" rel="noopener">改用 Google 地圖搜尋「toilet」</a></p>`;
      return;
    }
    rows = data.elements.map(el=>{
      const la = el.lat ?? el.center?.lat, lo = el.lon ?? el.center?.lon;
      return {la, lo, t:el.tags||{}, d:la?dist(lat,lng,la,lo):1e9};
    }).filter(x=>x.la && !['private','no'].includes(x.t.access));
  }
  rows.sort((a,b)=>a.d-b.d);
  if(!rows.length){
    list.innerHTML = `<p class="wc-msg">附近 ${radius} 公尺內沒有登記的公廁。</p>${radius<2000?`<button type="button" class="wc-more" data-wc-more="${lat},${lng},${esc(label)}">擴大到 2 公里再找</button>`:''}`;
    return;
  }
  list.innerHTML = `<p class="wc-msg">找到 ${rows.length} 間，由近到遠：</p>` + rows.slice(0,25).map(x=>{
    const t=x.t, fee = t.fee==='yes'? `💶 收費${t.charge?'（'+esc(t.charge)+'）':''}` : t.fee==='no'? '🆓 免費' : '💶 可能收費';
    const tags = [fee];
    if(t.access==='customers') tags.push('🧾 限消費者');
    if(t.wheelchair==='yes') tags.push('♿ 無障礙');
    if(t.changing_table==='yes') tags.push('🍼 尿布台');
    if(t.opening_hours) tags.push('🕒 '+esc(t.opening_hours));
    const name = t.name || t.operator || (t.access==='customers'?'店家廁所':'公共廁所');
    return `<a class="wc-item" href="https://www.google.com/maps/dir/?api=1&destination=${x.la},${x.lo}&travelmode=walking" target="_blank" rel="noopener">
      <div class="wc-d">${fmtD(x.d)}<small>步行約 ${Math.max(1,Math.round(x.d/75))} 分</small></div>
      <div class="wc-info"><b>${esc(name)}</b><div class="wc-tags">${tags.map(s=>`<span>${s}</span>`).join('')}</div></div>
      <div class="wc-go">導航 ›</div>
    </a>`;
  }).join('') + `<p class="wc-src">資料來自 OpenStreetMap 志工（2026/12 下載），開放時間和收費可能有變動。</p>`;
}
function openWC(){
  const el = sheet('wcSheet','🚻 附近廁所','歐洲廁所多半要付 €0.5–1，先準備好硬幣');
  const body = $('.tool-body', el);
  body.innerHTML = `
    <button type="button" class="wc-locate" data-wc-locate>📍 用我現在的位置找</button>
    <div class="wc-or">或選一個地點看看</div>
    <div class="wc-places">${PLACES.map((p,i)=>`<button type="button" data-wc-place="${i}">${p[0]}</button>`).join('')}</div>
    <div class="wc-list"></div>
    <div class="wc-tips">
      <b>💡 找不到公廁時</b>
      <ul><li>麥當勞、星巴克：常要用收據上的密碼開門，買杯飲料最快。</li>
      <li>百貨公司、博物館、大型車站：乾淨，車站多為收費。</li>
      <li>咖啡館、餐廳用餐時順便上，最省錢。</li>
      <li>德文 <b>Damen</b>／捷克文 <b>Ženy</b> 是女廁；<b>Herren</b>／<b>Muži</b> 是男廁。</li></ul>
    </div>`;
  $('.tool-foot-note', el).textContent = 'WC・Toilette・Záchod';
  openSheet(el);
}
document.addEventListener('click', e=>{
  const sh = e.target.closest('#wcSheet'); if(!sh) return;
  let b;
  if(e.target.closest('[data-wc-locate]')){
    const list=$('.wc-list',sh);
    if(!navigator.geolocation){ list.innerHTML='<p class="wc-msg">這支手機不支援定位，請選上面的地點。</p>'; return; }
    list.innerHTML='<p class="wc-msg">📡 定位中…（第一次會問你是否允許使用位置）</p>';
    navigator.geolocation.getCurrentPosition(
      p=>findToilets(p.coords.latitude, p.coords.longitude, '你的位置'),
      ()=>{ list.innerHTML='<p class="wc-msg">沒辦法取得位置。請到手機設定允許瀏覽器使用位置，或選上面的地點。</p>'; },
      {enableHighAccuracy:true, timeout:12000, maximumAge:60000});
  }
  else if((b=e.target.closest('[data-wc-place]'))){ const p=PLACES[+b.dataset.wcPlace]; findToilets(p[1],p[2],p[0]); }
  else if((b=e.target.closest('[data-wc-more]'))){ const [la,lo,...l]=b.dataset.wcMore.split(','); findToilets(+la,+lo,l.join(','),2000); }
});

window.Tools = {openMenu, openWC};

/* ---------- 樣式 ---------- */
const css = `
.tool-ov{ position:fixed; inset:0; z-index:1300; background:rgba(15,25,20,.55); display:none; align-items:center; justify-content:center; padding:16px; }
.tool-ov.show{ display:flex; }
.tool-sheet{ width:min(640px,100%); max-height:92dvh; display:flex; flex-direction:column; background:var(--paper); border-radius:22px; overflow:hidden; box-shadow:0 20px 60px rgba(0,0,0,.4); }
.tool-head{ padding:18px 20px 12px; background:var(--red-dark); color:#FBF3DF; }
.tool-head h2{ margin:0; font-family:var(--serif); font-size:1.5rem; }
.tool-sub{ font-size:.9rem; opacity:.85; margin-top:2px; }
.tool-head:has(h2:empty){ display:none; }
.tool-body{ flex:1; overflow-y:auto; padding:16px; -webkit-overflow-scrolling:touch; position:relative; }
.tool-foot{ display:flex; align-items:center; gap:12px; padding:10px 14px calc(10px + env(safe-area-inset-bottom)); border-top:1px solid var(--line); background:var(--paper-deep); }
.tool-close{ flex:0 0 auto; width:48px; height:48px; border-radius:50%; border:2px solid var(--gold-light); background:var(--red); color:#fff; font-size:1.25rem; cursor:pointer; }
.tool-foot-note{ flex:1; text-align:right; font-family:var(--script); font-size:1.5rem; color:var(--red); opacity:.8; white-space:nowrap; overflow:hidden; }
@media (max-width:640px){ .tool-ov{ padding:0; align-items:flex-end; } .tool-sheet{ border-radius:22px 22px 0 0; max-height:94dvh; height:94dvh; } }

.mn-tabs{ display:flex; gap:8px; margin-bottom:10px; }
.mn-tabs button{ flex:1; padding:10px; border-radius:12px; border:2px solid var(--line); background:#fff; font-weight:800; font-size:.95rem; cursor:pointer; font-family:inherit; color:var(--ink); }
.mn-tabs button.on{ border-color:var(--red); background:var(--red); color:#fff; }
.mn-tools{ display:flex; flex-direction:column; gap:8px; margin-bottom:14px; }
.mn-search{ width:100%; box-sizing:border-box; padding:11px 14px; border-radius:12px; border:1px solid var(--line); font-size:1rem; font-family:inherit; background:#fff; }
.mn-cam{ font-size:.88rem; color:var(--red); font-weight:700; text-decoration:none; }
.mn-paper{ background:#FFFBF1; border:2px solid #C9A24A; outline:1px solid #C9A24A; outline-offset:-8px; border-radius:6px; padding:22px 18px; box-shadow:0 6px 18px rgba(80,50,10,.12); }
.mn-orn{ text-align:center; color:#B28A3A; font-size:1.3rem; }
.mn-title{ text-align:center; font-family:"Playfair Display",var(--serif); font-size:1.7rem; font-weight:800; color:#2B1D10; margin-top:2px; }
.mn-paper-sub{ text-align:center; font-size:.85rem; color:#7A6440; margin-bottom:6px; }
.mn-sec{ display:flex; align-items:center; gap:10px; margin:20px 0 8px; color:#9A7430; font-weight:800; font-size:.92rem; letter-spacing:.08em; }
.mn-sec::before,.mn-sec::after{ content:''; flex:1; height:1px; background:#D8BF8A; }
.mn-row{ display:flex; gap:10px; align-items:flex-start; padding:10px 0; }
.mn-main{ flex:1; min-width:0; }
.mn-zh{ display:flex; align-items:baseline; gap:6px; }
.mn-zh b{ font-size:1.12rem; color:#2B1D10; }
.mn-dots{ flex:1; border-bottom:2px dotted #CDB585; transform:translateY(-4px); }
.mn-orig{ font-family:"Playfair Display",serif; font-style:italic; color:#7A6440; font-size:.92rem; }
.mn-desc{ font-size:.88rem; color:#4A3B28; margin-top:2px; line-height:1.5; }
.mn-tags{ display:flex; flex-wrap:wrap; gap:4px; margin-top:5px; }
.mn-tags span{ font-size:.72rem; padding:1px 7px; border-radius:999px; border:1px solid #D8BF8A; color:#7A5A16; background:#fff; }
.mn-tags span.sig{ border-color:var(--red); color:var(--red); }
.mn-tags span.warn{ background:var(--red); border-color:var(--red); color:#fff; font-weight:800; }
.mn-add{ flex:0 0 auto; width:38px; height:38px; border-radius:50%; border:2px solid #C9A24A; background:#fff; color:#9A7430; font-size:1.25rem; font-weight:800; cursor:pointer; margin-top:2px; }
.mn-add.on{ background:var(--jade); border-color:var(--jade); color:#fff; font-size:1rem; }
.mn-empty{ text-align:center; color:var(--ink-soft); padding:14px 4px; }
.mn-custom{ margin-top:14px; padding-top:12px; border-top:1px dashed #D8BF8A; display:flex; flex-direction:column; gap:8px; }
.mn-custom-h{ font-weight:800; color:#7A5A16; font-size:.92rem; }
.mn-custom input{ padding:10px 12px; border-radius:10px; border:1px solid var(--line); font-size:1rem; font-family:inherit; }
.mn-c-add{ padding:10px; border-radius:10px; border:0; background:#9A7430; color:#fff; font-weight:800; font-size:.95rem; cursor:pointer; font-family:inherit; }
.mn-allergy{ margin-top:16px; }
.mn-allergy-h{ font-weight:800; font-size:.92rem; margin-bottom:8px; }
.mn-chips{ display:flex; flex-wrap:wrap; gap:6px; }
.mn-chips button{ padding:6px 12px; border-radius:999px; border:1px solid var(--line); background:#fff; font-size:.88rem; cursor:pointer; font-family:inherit; color:var(--ink); }
.mn-chips button.on{ background:var(--red); border-color:var(--red); color:#fff; font-weight:800; }
.mn-spacer{ height:70px; }
.mn-bar{ position:sticky; bottom:-16px; margin:0 -16px -16px; padding:10px 16px 14px; background:linear-gradient(180deg,rgba(247,239,223,0),var(--paper) 30%); }
.mn-bar-btn{ width:100%; padding:14px; border-radius:14px; border:0; background:var(--red); color:#fff; font-size:1.05rem; font-weight:800; cursor:pointer; font-family:inherit; box-shadow:0 6px 16px rgba(126,26,38,.35); }
.mn-bar-btn b{ display:inline-block; min-width:24px; padding:0 6px; border-radius:999px; background:#fff; color:var(--red); }
.mn-bar-btn:disabled{ background:#B9AFA0; box-shadow:none; }
.mn-back{ background:none; border:0; color:var(--red); font-weight:800; font-size:1rem; padding:0; cursor:pointer; font-family:inherit; }
.mn-cart-h{ font-family:var(--serif); color:var(--pine); margin:10px 0; }
.mn-cart{ list-style:none; margin:0; padding:0; }
.mn-cart li{ display:grid; grid-template-columns:1fr auto; gap:6px 10px; padding:12px 0; border-bottom:1px dashed var(--line); align-items:center; }
.mn-cart-name{ display:flex; flex-direction:column; min-width:0; }
.mn-cart-name small{ font-family:"Playfair Display",serif; font-style:italic; color:var(--ink-soft); }
.mn-qty{ display:flex; align-items:center; gap:8px; }
.mn-qty button{ width:34px; height:34px; border-radius:50%; border:1px solid var(--gold); background:#fff; font-size:1.1rem; cursor:pointer; }
.mn-qty span{ min-width:18px; text-align:center; font-weight:800; }
.mn-price{ grid-column:1 / -1; display:flex; align-items:center; gap:6px; font-size:.9rem; color:var(--ink-soft); }
.mn-price input{ width:110px; padding:7px 10px; border-radius:8px; border:1px solid var(--line); font-size:1rem; }
.mn-total{ margin:14px 0; padding:12px 14px; border-radius:14px; background:#FBF1DA; display:flex; flex-direction:column; gap:6px; font-size:1rem; }
.mn-total small{ color:var(--ink-soft); font-size:.82rem; }
.mn-rate{ font-size:.85rem; color:var(--ink-soft); }
.mn-rate input{ width:70px; padding:4px 6px; border-radius:6px; border:1px solid var(--line); }
.mn-show{ width:100%; padding:15px; border-radius:14px; border:0; background:var(--jade); color:#fff; font-size:1.15rem; font-weight:800; cursor:pointer; font-family:inherit; }
.mn-clear{ width:100%; margin-top:10px; padding:10px; border-radius:12px; border:1px solid var(--line); background:transparent; color:var(--ink-soft); cursor:pointer; font-family:inherit; }
.mn-waiter{ position:fixed; inset:0; z-index:1600; background:#FFFBF1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; overflow:auto; }
.mn-w-card{ width:min(560px,100%); border:3px double #C9A24A; border-radius:10px; padding:24px 22px; background:#fff; }
.mn-w-h{ font-family:"Playfair Display",serif; font-size:2rem; font-weight:800; text-align:center; color:#2B1D10; }
.mn-w-hi{ text-align:center; font-size:1.15rem; color:#7A6440; margin:4px 0 14px; }
.mn-w-card ul{ list-style:none; padding:0; margin:0; }
.mn-w-card li{ font-size:1.6rem; line-height:1.35; padding:10px 0; border-bottom:1px dashed #D8BF8A; font-family:"Playfair Display",serif; color:#1A1209; }
.mn-w-card li b{ color:var(--red); }
.mn-w-al{ margin-top:16px; padding:12px; border-radius:10px; background:#FDE8E8; color:#8A1C24; font-size:1.15rem; line-height:1.5; }
.mn-w-bye{ text-align:center; margin-top:16px; font-family:var(--script); font-size:2rem; color:var(--red); }
.mn-w-tip{ margin-top:14px; font-size:.85rem; color:#9A8A70; }

.wc-locate{ width:100%; padding:15px; border-radius:14px; border:0; background:var(--red); color:#fff; font-size:1.1rem; font-weight:800; cursor:pointer; font-family:inherit; }
.wc-or{ text-align:center; color:var(--ink-soft); font-size:.86rem; margin:12px 0 8px; }
.wc-places{ display:flex; flex-wrap:wrap; gap:6px; }
.wc-places button{ padding:7px 12px; border-radius:999px; border:1px solid var(--line); background:#fff; font-size:.88rem; cursor:pointer; font-family:inherit; color:var(--ink); }
.wc-list{ margin-top:14px; }
.wc-msg{ color:var(--ink-soft); font-size:.92rem; }
.wc-msg a{ color:var(--red); font-weight:700; }
.wc-item{ display:flex; gap:12px; align-items:center; padding:12px; margin-bottom:8px; border-radius:14px; background:#fff; border:1px solid var(--line); text-decoration:none; color:var(--ink); }
.wc-d{ flex:0 0 80px; text-align:center; font-weight:800; color:var(--red-dark); font-size:.98rem; line-height:1.2; white-space:nowrap; }
.wc-d small{ display:block; font-weight:400; font-size:.75rem; color:var(--ink-soft); }
.wc-info{ flex:1; min-width:0; }
.wc-info b{ display:block; font-size:1rem; }
.wc-tags{ display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; }
.wc-tags span{ font-size:.75rem; padding:1px 7px; border-radius:999px; background:var(--paper-deep); color:var(--ink-soft); word-break:break-all; }
.wc-go{ flex:0 0 auto; color:var(--jade); font-weight:800; font-size:.9rem; }
.wc-more{ padding:10px 14px; border-radius:12px; border:1px solid var(--gold); background:#fff; cursor:pointer; font-family:inherit; }
.wc-src{ font-size:.78rem; color:var(--ink-soft); }
.wc-tips{ margin-top:16px; padding:12px 14px; border-radius:14px; background:#FBF1DA; font-size:.9rem; }
.wc-tips ul{ margin:6px 0 0; padding-left:1.2em; line-height:1.7; }
`;
const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s);
})();
