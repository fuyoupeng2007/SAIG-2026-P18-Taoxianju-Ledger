(function () {
  var server=document.getElementById('server'), menu=document.getElementById('menu'),
      note=document.getElementById('note'), order=document.getElementById('order')
  var seat=/^#(0[1-9]|[1-9][0-9]?)[.](\w[\w-]{19}|-[\w-]{19})$/.exec(location.hash)
  document.getElementById('again').onclick=function(){location.reload()}
  if(seat){
    order.href='/?table='+seat[1]+'&k='+seat[2]
    order.textContent='进入 '+seat[1]+' 桌点餐'
  }
  function get(path){
    return fetch(path,{cache:'no-store',credentials:'same-origin'}).then(function(r){
      if(!r.ok)throw Error('HTTP '+r.status)
      return r.json()
    })
  }
  var current=server
  get('/app-info').then(function(s){
    if(s.app!=='txj-shop-v1')throw Error('未找到陶仙居')
    server.textContent='陶仙居 '+s.version+' 服务可用'
    current=menu
    return get('/api/init')
  }).then(function(){
    return get('/api/state')
  }).then(function(data){
    var available=data.menu.items.filter(function(x){return !x.sold_out && x.stock!==0})
    menu.textContent='菜单读取成功 · '+available.length+' 款可选'
    note.textContent=seat?'请核对桌号后进入菜单。':'连接正常。下单时请用手机扫描本桌的点餐码。'
  }).catch(function(e){
    current.textContent='检查未通过 · '+e.message.slice(0,55)
    if(current===server)menu.textContent='尚未读取菜单'
    note.textContent='手机已连到电脑。请用同一个浏览器允许本站使用 Cookie 后重试。'
  })
})()