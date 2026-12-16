const $=id=>document.getElementById(id);
let sb=null,profile=null,products=[],sales=[],cart=[];
const money=n=>'৳'+Number(n||0).toLocaleString('bn-BD',{maximumFractionDigits:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function message(id,text,error=false){$(id).textContent=text;$(id).classList.remove('hidden','error','success');$(id).classList.add(error?'error':'success')}
function fail(e){message('appMsg',e.message||String(e),true)}
function tab(id){document.querySelectorAll('.section').forEach(x=>x.classList.toggle('active',x.id===id));document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('primary',x.dataset.tab===id))}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function readyConfig(){return window.SUPABASE_URL?.startsWith('https://')&&window.SUPABASE_ANON_KEY&&!window.SUPABASE_ANON_KEY.startsWith('PASTE_')}
async function init(){
 if(!readyConfig()){message('authMsg','config.js-এ Supabase URL ও anon key বসানো হয়নি।',true);$('authMsg').classList.remove('hidden');return}
 sb=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_ANON_KEY);
 const {data:{session}}=await sb.auth.getSession();if(session)await enter();
 sb.auth.onAuthStateChange((_event,session)=>{if(session)enter();else showAuth()});
}
function showAuth(){$('auth').classList.remove('hidden');$('app').classList.add('hidden');$('userbar').classList.add('hidden')}
async function enter(){
 const {data:{user}}=await sb.auth.getUser();if(!user)return;
 const {data:p,error}=await sb.from('profiles').select('shop_id,role,full_name').eq('id',user.id).single();
 if(error||!p){await sb.auth.signOut();message('authMsg','এই ইউজারের দোকান/রোল সেট করা নেই। Admin-কে profiles টেবিলে সেটআপ করতে বলুন।',true);$('authMsg').classList.remove('hidden');return}
 profile=p;$('auth').classList.add('hidden');$('app').classList.remove('hidden');$('userbar').classList.remove('hidden');$('useremail').textContent=user.email+' · '+p.role;
 await refresh();
}
$('login').onclick=async()=>{try{const {error}=await sb.auth.signInWithPassword({email:$('email').value,password:$('password').value});if(error)throw error}catch(e){message('authMsg',e.message,true);$('authMsg').classList.remove('hidden')}};
$('logout').onclick=()=>sb.auth.signOut();
async function refresh(){try{let a=await sb.from('products').select('*').order('name');if(a.error)throw a.error;products=a.data||[];let b=await sb.from('sales').select('*').order('created_at',{ascending:false}).limit(200);if(b.error)throw b.error;sales=b.data||[];render()}catch(e){fail(e)}}
function render(){
 $('statProducts').textContent=products.length.toLocaleString('bn-BD');$('statStock').textContent=products.reduce((s,p)=>s+p.stock_qty,0).toLocaleString('bn-BD');$('statSales').textContent=money(sales.reduce((s,x)=>s+Number(x.total),0));$('statDue').textContent=money(sales.reduce((s,x)=>s+Number(x.due),0));
 $('lowStock').innerHTML=products.filter(p=>p.stock_qty<=5).map(p=>`<p>${esc(p.name)} — ${p.stock_qty}</p>`).join('')||'কম স্টকের পণ্য নেই';
 const q=$('productSearch').value.toLowerCase();$('productRows').innerHTML=products.filter(p=>(p.name+' '+(p.sku||'')).toLowerCase().includes(q)).map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.sku||'')}</td><td>${money(p.cost_price)}</td><td>${money(p.sell_price)}</td><td>${p.stock_qty}</td><td>${profile.role==='admin'?`<button class="btn danger" onclick="removeProduct('${p.id}')">Delete</button>`:''}</td></tr>`).join('');
 const sq=$('saleSearch').value.toLowerCase();$('saleProducts').innerHTML=products.filter(p=>p.stock_qty>0&&(p.name+' '+(p.sku||'')).toLowerCase().includes(sq)).map(p=>`<p class="row"><span>${esc(p.name)} · ${money(p.sell_price)} · স্টক ${p.stock_qty}</span><button class="btn" onclick="addCart('${p.id}')">যোগ</button></p>`).join('');
 $('cart').innerHTML=cart.map(c=>{let p=products.find(x=>x.id===c.id);return `<p class="row"><span>${esc(p.name)} × ${c.qty}</span><b>${money(p.sell_price*c.qty)}</b><button class="btn danger" onclick="dropCart('${p.id}')">×</button></p>`}).join('')||'কার্ট খালি';
 const total=cart.reduce((s,c)=>{let p=products.find(x=>x.id===c.id);return s+p.sell_price*c.qty},0);$('saleTotal').textContent='সর্বমোট: '+money(total);
 $('saleRows').innerHTML=sales.map(s=>`<tr><td>${new Date(s.created_at).toLocaleString('bn-BD')}</td><td>${esc(s.customer_name||'Walk-in')}</td><td>${money(s.total)}</td><td>${money(s.paid)}</td><td>${money(s.due)}</td></tr>`).join('');
}
$('productSearch').oninput=render;$('saleSearch').oninput=render;
$('productForm').onsubmit=async e=>{e.preventDefault();try{if(profile.role!=='admin')throw Error('শুধু Admin পণ্য যোগ করতে পারবেন');let row={shop_id:profile.shop_id,name:$('pname').value.trim(),sku:$('psku').value.trim()||null,cost_price:Number($('pcost').value),sell_price:Number($('pprice').value),stock_qty:Number($('pqty').value)};let {error}=await sb.from('products').insert(row);if(error)throw error;e.target.reset();await refresh();message('appMsg','পণ্য সংরক্ষণ হয়েছে')}catch(e){fail(e)}};
window.removeProduct=async id=>{if(!confirm('পণ্যটি মুছবেন?'))return;try{let {error}=await sb.from('products').delete().eq('id',id);if(error)throw error;await refresh()}catch(e){fail(e)}};
window.addCart=id=>{let p=products.find(x=>x.id===id),c=cart.find(x=>x.id===id);if(c){if(c.qty>=p.stock_qty)return alert('স্টক পর্যাপ্ত নয়');c.qty++}else cart.push({id,qty:1});render()};
window.dropCart=id=>{cart=cart.filter(x=>x.id!==id);render()};
$('checkout').onclick=async()=>{try{if(!cart.length)throw Error('কার্ট খালি');let total=cart.reduce((s,c)=>s+products.find(p=>p.id===c.id).sell_price*c.qty,0),paid=Number($('paid').value||0);if(paid<0||paid>total)throw Error('পরিশোধের পরিমাণ যাচাই করুন');let items=cart.map(c=>({product_id:c.id,quantity:c.qty}));let {error}=await sb.rpc('checkout_sale',{p_customer_name:$('customer').value.trim()||'Walk-in',p_paid:paid,p_items:items});if(error)throw error;cart=[];$('paid').value=0;$('customer').value='';await refresh();message('appMsg','বিক্রয় সফলভাবে সংরক্ষিত হয়েছে')}catch(e){fail(e)}};
$('expenseForm').onsubmit=async e=>{e.preventDefault();try{let {error}=await sb.from('expenses').insert({shop_id:profile.shop_id,title:$('expenseTitle').value.trim(),amount:Number($('expenseAmount').value)});if(error)throw error;e.target.reset();message('appMsg','খরচ সংরক্ষিত হয়েছে')}catch(e){fail(e)}};
init();
