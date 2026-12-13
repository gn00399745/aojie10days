/* =========================================================
   行前準備 Check List（打勾狀態存在這支手機裡）
   每項：[文字, 補充說明(可省略)]
   ========================================================= */
window.CHECKLIST = [
  {id:'pre', t:'📋 出發前準備', note:'第一次入境申根要到自動查驗機拍照、按指紋、掃護照（EES），排隊會比較久。', items:[
    ['護照效期 6 個月以上','以出國日 12/16 算；不能污損、要有空白頁、簽名欄要親自簽名'],
    ['確認 ETIAS 要不要申請','只用歐盟官網 <a href="https://travel-europe.europa.eu/etias_en" target="_blank" rel="noopener">travel-europe.europa.eu/etias</a>，網路上有不少冒充官網的代辦網站'],
    ['特殊飲食（素食、不吃牛…）已告知業務','至少出發前兩週'],
    ['保旅平險','要含海外突發疾病'],
    ['存好奧思禮海外醫療援助專線','+886-2-6619-9333（付費）；官網可用網路電話。號碼也在下方「🆘 緊急聯絡」'],
    ['準備 eSIM 或網卡','有些飯店沒有 Wi-Fi，郊區、高速公路上訊號弱'],
    ['下載 Google Maps 離線地圖','布拉格、CK 小鎮、薩爾茲堡、維也納'],
    ['換好歐元現金 €300–400','小費每天約 €10–12、自費行程、零食'],
    ['多準備歐元硬幣','上廁所每次 €0.5–1，市集小攤也常只收現金'],
    ['兩張不同發卡組織的信用卡','先開通海外刷卡；刷卡時選「當地貨幣」付款，不要選台幣'],
    ['想好克朗怎麼換','3,000–5,000 CZK 就夠，可到當地 ATM 領；不要在機場或寫「0% 手續費」的換匯所換'],
    ['告訴家人航班','去程 CI063 12/16 23:35；回程 CI064 12/25 05:35 抵達桃園。接機可問機場服務中心 (03) 398-3274'],
  ]},
  {id:'bag', t:'🧳 托運行李箱', note:'團體票經濟艙可託運 2 件、每件 23 公斤、長寬高合計 ≤158 公分。', items:[
    ['托運箱 24–28 吋','輪子大、耐摔，布拉格石板路多；出發時留 1/3 空位裝紀念品'],
    ['發熱衣 3–4 套','衣物總共約 4–5 套，洋蔥式穿法'],
    ['毛衣或刷毛 2 件',''],
    ['羽絨外套 1 件','防風防水'],
    ['長褲 3 件',''],
    ['羊毛襪',''],
    ['毛帽、手套、圍巾、暖暖包','氣溫約 -5℃～0℃，常下雪'],
    ['防滑防水、好走的鞋','哈修塔特下雪很滑；可多帶一雙備用'],
    ['進教堂、宮殿穿的得體衣服','不穿拖鞋涼鞋，裙褲要過膝，不露背'],
    ['室內拖鞋',''],
    ['盥洗用品：牙膏、牙刷、刮鬍刀','飯店漸漸不提供拋棄式用品'],
    ['乳液、護唇膏、護手霜、潤髮乳','歐洲很乾'],
    ['防曬乳、太陽眼鏡','冬天紫外線仍強'],
    ['摺疊傘或輕便雨衣',''],
    ['歐規轉接頭（C／F 型雙圓孔）多帶幾個','220–230V；充電器標 110–240V 就能直接用。不要用延長線，不帶吹風機、電棒捲'],
    ['快煮壺或保溫瓶','飯店房間多半沒有熱水壺；水龍頭熱水不能喝'],
    ['購物袋',''],
    ['常備藥：暈機、感冒、腸胃、止痛、OK 繃','領隊不能提供內服藥。處方藥附英文處方'],
    ['零食 2–3 包','不能含肉、奶'],
    ['指甲刀、刀剪、腳架、自拍棒','只能放託運'],
  ]},
  {id:'carry', t:'🎒 隨身包', note:'手提行李 1 件、7 公斤、56×36×23 公分。', items:[
    ['護照',''],
    ['信用卡、歐元現金',''],
    ['手機、充電器、傳輸線',''],
    ['行動電源、備用鋰電池','100Wh 以下，只能隨身。機上全程禁用，要關機放夾鏈袋'],
    ['相機、記憶卡、電池',''],
    ['一套換洗衣物','萬一託運行李晚到'],
    ['當天要吃的藥',''],
    ['液體每瓶 ≤100ml，裝進 1 公升透明夾鏈袋','每人限 1 袋'],
    ['眼鏡／隱形眼鏡、保溫杯',''],
    ['防盜背包（有拉鍊）','維也納、布拉格扒手多；手機別放後口袋，不在公共場合數鈔票'],
    ['打火機最多 1 個（傳統款）','只能隨身，不能託運'],
  ]},
  {id:'no', t:'🚫 不能帶、要注意', note:'', items:[
    ['帶進歐盟：不帶肉類、乳製品','有肉燥包的泡麵也算'],
    ['不買、不穿、不帶仿冒品','歐盟最重可處 4 年徒刑、€10,000 罰款'],
    ['防狼噴霧不帶上飛機',''],
    ['台幣現金 ≤10 萬、外幣 ≤等值 1 萬美元','超過要申報'],
  ]},
  {id:'buy', t:'🎁 紀念品清單', note:'同一家店買到約 €75（奧地利）或 CZK 2,000（捷克）以上可以退稅，結帳時請店家開退稅單。酒類回台注意免稅額。<a href="#souvenirBlock" onclick="document.getElementById(\'souvenirBlock\').scrollIntoView({behavior:\'smooth\'});return false">看照片圖鑑 ↓</a>', items:[
    ['🇦🇹 莫札特巧克力球',''],
    ['🇦🇹 Manner 威化餅',''],
    ['🇦🇹 薩赫蛋糕（木盒裝）',''],
    ['🇦🇹 Julius Meinl 咖啡',''],
    ['🇦🇹 哈修塔特鹽',''],
    ['🇦🇹 南瓜籽油',''],
    ['🇦🇹 施華洛世奇',''],
    ['🇦🇹 冰酒',''],
    ['🇨🇿 波希米亞水晶玻璃',''],
    ['🇨🇿 石榴石',''],
    ['🇨🇿 木偶',''],
    ['🇨🇿 鼴鼠 Krtek 周邊',''],
    ['🇨🇿 菠丹妮手工皂',''],
    ['🇨🇿 啤酒洗髮精',''],
    ['🇨🇿 溫泉薄餅','卡羅維瓦利、瑪利安斯凱蘭澤'],
    ['🇨🇿 Becherovka 草藥酒',''],
  ]},
  {id:'home', t:'✈️ 回程與入境台灣', note:'', items:[
    ['離開捷克前把克朗花完','回到奧地利後就用不到'],
    ['導覽機主機還給領隊','遺失或損壞要賠 NT$2,000'],
    ['維也納機場辦退稅','要退稅的商品先辦好再託運，或放隨身'],
    ['不帶肉製品回台','香腸、火腿、含肉泡麵都不行'],
    ['不帶新鮮蔬果、水果、種子回台',''],
    ['電子煙不能帶入台灣',''],
    ['免稅額：酒 1 公升、菸 200 支（滿 20 歲）','購物總值 NT$2 萬以內；超過走紅線申報'],
    ['填寫旅遊意見調查','回團後五日內'],
  ]},
];

(function(){
  const KEY = 'acx-checklist-v1';
  const load = ()=>{ try{ return JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){ return {}; } };
  const save = s=>{ try{ localStorage.setItem(KEY, JSON.stringify(s)); }catch(e){} };
  const esc = s=> s.replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const itemId = (sec,i)=> sec.id+':'+sec.items[i][0];

  function update(root){
    const st = load(); let all=0, done=0;
    root.querySelectorAll('.ck-sec').forEach(d=>{
      const boxes = d.querySelectorAll('input[type=checkbox]');
      const n = [...boxes].filter(b=>b.checked).length;
      all += boxes.length; done += n;
      d.querySelector('.ck-count').textContent = `${n}/${boxes.length}`;
      d.classList.toggle('ck-full', n===boxes.length);
    });
    root.querySelector('.ck-total').textContent = `已完成 ${done} / ${all}`;
    root.querySelector('.ck-bar i').style.width = (all? done/all*100 : 0) + '%';
    root.classList.toggle('ck-alldone', done===all);
  }

  window.renderChecklist = function(root){
    if(!root) return;
    const st = load();
    root.innerHTML = `
      <div class="ck-top">
        <div class="ck-total"></div>
        <button type="button" class="ck-reset">清除全部勾選</button>
      </div>
      <div class="ck-bar"><i></i></div>
      <p class="ck-hint">打勾的狀態會記在這支手機上，關掉再開也還在。</p>
      ${CHECKLIST.map(sec=>`
        <details class="ck-sec" open>
          <summary><span>${sec.t}</span><span class="ck-count"></span></summary>
          ${sec.note? `<p class="ck-note">💡 ${sec.note}</p>`:''}
          <ul class="ck-list">
            ${sec.items.map((it,i)=>{ const id=itemId(sec,i); return `
              <li><label>
                <input type="checkbox" data-ck="${esc(id)}" ${st[id]?'checked':''}>
                <span class="ck-box" aria-hidden="true"></span>
                <span class="ck-txt"><b>${it[0]}</b>${it[1]? `<small>${it[1]}</small>`:''}</span>
              </label></li>`; }).join('')}
          </ul>
        </details>`).join('')}
      <div class="ck-done-msg">🎄 全部準備好了，出發囉！</div>`;
    root.addEventListener('change', e=>{
      const b = e.target.closest('[data-ck]'); if(!b) return;
      const s = load(); if(b.checked) s[b.dataset.ck]=1; else delete s[b.dataset.ck];
      save(s); update(root);
    });
    root.querySelector('.ck-reset').onclick = ()=>{
      if(!confirm('要清除全部勾選嗎？')) return;
      save({}); root.querySelectorAll('[data-ck]').forEach(b=>b.checked=false); update(root);
    };
    update(root);
  };
})();
