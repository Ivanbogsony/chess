'use strict';
(()=>{
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog')
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)))
$('logo').innerHTML=piece({type:'n',color:'w'})
let profile={elo:800,w:0,d:0,l:0,sound:true}
try{Object.assign(profile,JSON.parse(localStorage.tempo1))}catch{}
function save(){try{localStorage.tempo1=JSON.stringify(profile)}catch{}}
let game,side,elo,coach,selected,targets=[],finished,usedHelp,worker,timer,thinking,context
let adaptive=true,color='w'
$('range').value=1200
const target=()=>adaptive?profile.elo+75:Number($('range').value)
function settings(){
 $('auto').classList.toggle('on',adaptive)
 $('manual').classList.toggle('on',!adaptive)
 $('range').hidden=adaptive
 $('strength').textContent=target()+' Эло'
 $('diff').textContent=adaptive?'+75 к вашему':target()<1320?'Примерно':'Stockfish'
 $('info').textContent=adaptive?'Тренер подстраивается под ваш рейтинг после каждой партии.':'Сила бота фиксирована до конца партии.'
 for(const el of $('colors').children)el.classList.toggle('on',el.value===color)
 $('start').innerHTML=icon('Plus')+(game?.history().length&&!finished?'Новая партия':'Начать партию')
}
function configure(){
 settings()
 if(game&&!game.history().length&&!finished)start()
 else if(!finished)msg('Настройки применятся в новой партии.')
}
$('auto').onclick=()=>{adaptive=true;configure()}
$('manual').onclick=()=>{adaptive=false;configure()}
$('range').oninput=configure
for(const el of $('colors').children)el.onclick=()=>{color=el.value;configure()}
function profileView(){
 $('stats').innerHTML=icon('ChartNoAxesColumnIncreasing')+profile.elo+' Эло'
 $('rating').textContent=profile.elo
 $('sound').innerHTML=icon(profile.sound?'Volume2':'VolumeX')
 $('sound').title=profile.sound?'Выключить звук':'Включить звук'
}
$('sound').onclick=()=>{profile.sound=!profile.sound;save();profileView();beep()}
function beep(m={}){
 if(!profile.sound)return
 try{
 context??=new AudioContext()
 context.resume()
 const tap=(index,delay=0,rate=1)=>{
 const buf=context.createBuffer(1,wood[index].length,24000)
 buf.copyToChannel(wood[index],0)
 const source=context.createBufferSource()
 source.buffer=buf
 source.playbackRate.value=rate*(.97+Math.random()*.06)
 source.connect(context.destination)
 source.start(context.currentTime+delay)
 }
 if(m.captured){tap(2);tap(1,.065,.88)}
 else if(m.san?.startsWith('O')){tap(1);tap(0,.13)}
 else tap(m.color==='b'?1:0,0,m.san?.includes('+')?1.12:1)
 }catch{}
}
function popup(title,body,options){
 dialog.querySelector('h2').textContent=title
 $('body').innerHTML=body
 const footer=dialog.querySelector('footer')
 footer.replaceChildren()
 options.forEach(([label,action],i)=>{
 const btn=document.createElement('button')
 btn.innerHTML=label
 if(i===1&&options.length===2)btn.className='primary'
 btn.onclick=()=>{dialog.close();action?.()}
 footer.append(btn)
 })
 dialog.showModal()
}
$('stats').onclick=()=>{
 const {w,d,l,elo}=profile
 const edit=!game.history().length||finished
 popup('Ваш рейтинг',elo+' Эло · '+(w+d+l)+' партий<p>Победы — '+w+' · Ничьи — '+d+' · Поражения — '+l+'</p>Рейтинг действует только в этом браузере. После подсказки или отмены хода рейтинг не меняется.'+(edit?'<p>Укажите свой уровень от 100 до 3115 Эло.</p><input type="number" id="initial" min="100" max="3115" value="'+elo+'">':'<p>Изменить рейтинг можно до первого хода.</p>'),edit?[['Закрыть'],['Сохранить',()=>{
 const n=Number($('initial').value)
 if(n>=100&&n<=3115){profile.elo=Math.round(n);save();profileView();configure()}
 else $('stats').click()
 }]]:[['Закрыть']])
}
const msg=t=>$('message').textContent=t
function stop(){
 clearTimeout(timer)
 worker?.terminate()
 worker=null
 thinking=false
}
function start(){
 report=null
 stop()
 game=new Chess()
 coach=adaptive
 elo=target()
 side=color==='?'?(Math.random()<.5?'w':'b'):color
 game.setHeader('White',side==='w'?'Player':'Bot')
 game.setHeader('Black',side==='b'?'Player':'Bot')
 finished=usedHelp=false
 clear()
 msg('')
 $('rival').textContent=coach?'Тренер':'Бот'
 $('level').textContent=elo+' Эло'
 settings();profileView();draw()
 if(side==='b')search(false)
}
$('start').onclick=()=>{
 if(!finished&&game.history().length)popup('Начать заново?','Текущая партия завершится без изменения рейтинга.',[['Отмена'],['Начать',start]])
 else start()
}
function clear(){selected=null;targets=[]}
function draw(){
 $('review').disabled=!game.history().length||(!finished&&game.turn()!==side)
 $('review').textContent=finished?'Анализ партии':'Разобрать ходы'
 $('review').parentElement.querySelector('.actions').hidden=!!finished
 const moves=game.history({verbose:true}),last=moves.at(-1),mine=side===game.turn()
 $('top').textContent=finished?'':mine?'':'Думает…'
 $('bottom').textContent=finished?'Партия окончена':mine?(game.inCheck()?'Шах! Ваш ход':'Ваш ход'):''
 $('hint').disabled=finished||!mine||thinking
 $('undo').disabled=finished||!moves.some(m=>m.color===side)
 $('resign').disabled=finished||!moves.length
 $('copy').disabled=!moves.length
 paint(game,last)
 renderHistory(moves)
}
function paint(position,last){
 const cells=[]
 for(let i=0;i<64;i++){
 const j=side==='w'?i:63-i
 const sq='abcdefgh'[j%8]+(8-(j>>3))
 const p=position.get(sq),el=document.createElement('div')
 el.className='cell'+((i%8+(i>>3))%2?' dark':'')
 el.dataset.sq=sq
 if(i%8===0)el.dataset.y=sq[1]
 if(i>=56)el.dataset.x=sq[0]
 if(p)el.innerHTML=piece(p)
 if(last&&(last.from===sq||last.to===sq))el.classList.add('last')
 if(sq===selected)el.classList.add('selected')
 if(p?.type==='k'&&p.color===position.turn()&&position.inCheck())el.classList.add('check')
 if(targets.some(m=>m.to===sq)){el.classList.add('move');if(p)el.classList.add('take')}
 if($('analysis').hidden)el.onclick=()=>choose(sq)
 cells.push(el)
 }
 $('board').replaceChildren(...cells)
}
function renderHistory(moves){
 let html=''
 for(let i=0;i<moves.length;i+=2)html+='<div>'+(i/2+1)+'.<b>'+moves[i].san+'</b><b>'+(moves[i+1]?.san||'')+'</b></div>'
 $('history').innerHTML=html||'Здесь появятся ваши ходы'
 $('history').scrollTop=$('history').scrollHeight
}
function choose(sq){
 if(finished||game.turn()!==side)return
 if(thinking)stop()
 const list=targets.filter(m=>m.to===sq)
 if(list.length>1)return popup('Превращение пешки','Выберите фигуру',list.map(m=>[piece({type:m.promotion,color:side}),()=>play(m)]))
 if(list.length)return play(list[0])
 if(game.get(sq)?.color===side&&sq!==selected){
 selected=sq
 targets=game.moves({square:sq,verbose:true})
 }else clear()
 draw()
}
function play(m){
 game.move(m)
 clear();msg('');beep(m)
 if(game.isCheckmate())return end(game.turn()===side?0:1,'Мат')
 if(game.isDraw())return end(.5,game.isStalemate()?'Пат':game.isInsufficientMaterial()?'Недостаточно материала':game.isThreefoldRepetition()?'Троекратное повторение':'Правило 50 ходов')
 settings();draw()
 if(game.turn()!==side)search(false)
}
function end(score,reason){
 if(finished)return
 if(dialog.open)dialog.close()
 stop();finished=true;clear()
 game.setHeader('Result',score===.5?'1/2-1/2':(score===1)===(side==='w')?'1-0':'0-1')
 const prev=profile.elo
 profile[['l','d','w'][score*2]]++
 if(!usedHelp){
 const expected=1/(1+10**((elo-prev)/400))
 profile.elo=Math.min(3115,Math.max(100,prev+Math.round(48*(score-expected))))
 }
 const delta=profile.elo-prev
 const title=['Поражение','Ничья','Победа!'][score*2]
 msg(title+' · '+reason)
 save();profileView();settings();draw()
 popup(title,reason+'<p>'+(usedHelp?'Тренировка с помощью. Рейтинг сохранён.':'Ваш рейтинг — '+profile.elo+' Эло ('+(delta>0?'+':'')+delta+')')+'</p>Следующий соперник — '+target()+' Эло.',[['К доске'],['Анализ',review],['Ещё раз',start]])
}
$('resign').onclick=()=>popup('Сдаться?','Партия будет записана как поражение.',[['Отмена'],['Сдаться',()=>end(0,'Вы сдались')]])
$('undo').onclick=()=>{
 stop()
 do{game.undo()}while(game.turn()!==side)
 usedHelp=true;clear();settings();draw();msg('Ход отменён. Партия без рейтинга.')
}
$('copy').onclick=async()=>{
 const pgn=game.pgn()
 try{await navigator.clipboard.writeText(pgn);msg('Запись партии скопирована.')}
 catch{popup('Запись партии','<textarea readonly></textarea>',[['Закрыть']]);dialog.querySelector('textarea').value=pgn}
}
$('hint').onclick=()=>{clear();msg('Ищу ход…');search(true)}
function explain(m){
 selected=m.from;targets=game.moves({square:m.from,verbose:true})
 usedHelp=true
 const names={p:'пешку',b:'слона',n:'коня',q:'ферзя',r:'ладью'}
 let why=m.san.includes('#')?'мат':m.san.includes('+')?'шах королю':m.captured?'заберите '+names[m.captured]:m.san.startsWith('O')?'рокировка для защиты короля':m.promotion?'превращение в '+names[m.promotion]:/^[de][45]$/.test(m.to)?'займите центр':/^[bn]$/.test(m.piece)&&/[18]/.test(m.from)?'развивайте фигуру':'проверьте, какие поля теперь контролирует фигура'
 msg(m.from+' → '+m.to+' — '+why+'. Без рейтинга.')
 draw()
}
// A separate worker per request keeps cancelled searches isolated.
function search(hint){
 stop();thinking=true;draw()
 const legal=game.moves({verbose:true})
 const began=Date.now()
 function deliver(move,failure=false){
 stop()
 if(hint){
 if(failure){msg('Движок недоступен. Попробуйте ещё раз.');draw()}
 else explain(move)
 return
 }
 timer=setTimeout(()=>{
 if(failure)usedHelp=true
 play(move)
 if(failure&&!finished)msg('Запасной бот. Партия без рейтинга.')
 },Math.max(0,480-(Date.now()-began)))
 }
 const random=()=>legal[Math.floor(Math.random()*legal.length)]
 if(!hint&&elo<1320&&Math.random()<.9*((1320-elo)/1220)**1.5)return deliver(random())
 const fail=()=>deliver(random(),true)
 try{
 const w=worker=new Worker(workerURL+'#engine.wasm')
 const send=s=>w.postMessage(s)
 timer=setTimeout(fail,12000)
 w.onerror=e=>{console.error(e.message,e.lineno);if(worker===w)fail()}
 w.onmessage=({data})=>{
 if(worker!==w)return
 if(data==='uciok'){
 if(!hint){
 send('setoption name UCI_LimitStrength value true')
 send('setoption name UCI_Elo value '+Math.max(1320,elo))
 }
 send('position startpos moves '+game.history({verbose:true}).map(m=>m.lan).join(' '))
 send('go movetime '+(hint?650:Math.round(150+950*(elo/3190)**3)))
 }
 if(data.startsWith('bestmove ')){
 const move=legal.find(m=>m.lan===data.split(' ')[1])
 if(move)deliver(move)
 else fail()
 }
 }
 send('uci')
 }catch(e){console.error(e);fail()}
}
// Scores in centipawns, relative to the player about to move.
let report=null, cursor=0, variant=false
const labels={
 diamond:['◆','Бриллиантовый','#069886'],
 brilliant:['!!','Блестящий','#127bb7'],
 great:['!','Отличный','#498b39'],
 good:['✓','Хороший','#638752'],
 slight:['?!','Неточность','#c18b11'],
 mistake:['?','Ошибка','#d7661d'],
 blunder:['??','Зевок','#ce3d41'],
 missed:['×','Упущенная возможность','#a44979']
}
function classify(m,a,b){
 const best=a.pv[0]===m.lan,loss=Math.max(0,a.score+b.score)
 const gap=a.second==null?0:a.score-a.second
 const value={p:1,b:3,n:3,r:5,q:9,k:0}
 const sacrifice=best&&value[m.piece]>=3&&value[m.piece]>(value[m.captured]||0)&&
 new Chess(m.after).moves({verbose:true}).some(r=>r.to===m.to&&r.captured&&value[r.piece]<value[m.piece])
 if(best&&sacrifice&&a.score>=-30&&gap>=100)return 'diamond'
 if(best&&gap>=130&&a.score>=-60)return 'brilliant'
 if(best||loss<=25)return 'great'
 if((a.score>9000&&-b.score<9000&&b.score<100)||(a.score>=150&&-b.score<65&&b.score<100&&loss>=110))return 'missed'
 if(loss>=250)return 'blunder'
 if(loss>=110)return 'mistake'
 if(loss>=55)return 'slight'
 return 'good'
}
function badge(key){
 const [sign,,tone]=labels[key]
 return '<span class="mark" style="--tone:'+tone+'">'+sign+'</span>'
}
function format(n){
 if(Math.abs(n)===10000)return 'Мат'
 if(Math.abs(n)>9000)return (n<0?'−':'+')+'М'+(10000-Math.abs(n))
 return (n>0?'+':'')+(n/100).toFixed(2)
}
function focusMove(i,playSound=false,showBest=false){
 const r=report
 if(i<0||i>=r.keys.length)return
 cursor=i;variant=showBest
 const m=r.moves[i],a=r.scores[i],b=r.scores[i+1],key=r.keys[i]
 const position=new Chess(m.before),line=[]
 for(const uci of a.pv.slice(0,4)){
 try{line.push(position.move(uci).san)}catch{break}
 }
 const view=new Chess(m.before)
 const played=view.move(showBest?a.pv[0]:m.lan)
 paint(view,played)
 if(playSound)beep(played)
 if(!showBest)document.querySelector('[data-sq="'+m.to+'"]').insertAdjacentHTML('beforeend',badge(key))
 const sign=m.color==='w'?1:-1
 const number=Math.floor(i/2)+1+(sign===1?'. ':'… ')
 $('detail').innerHTML='<strong>'+badge(key)+labels[key][1]+'</strong><p>'+number+m.san+' · Оценка за белых '+format(a.score*sign)+' → '+format(-b.score*sign)+'</p><b>'+(m.lan===a.pv[0]?'Лучший ход сыгран':'Лучше было '+line[0])+'</b><p>Вариант движка · '+line.join(' ')+'</p>'
 $('prev').disabled=i===0
 $('next').disabled=i===r.keys.length-1
 $('variant').textContent=variant?'Вернуть ход':'Показать лучший'
 $('variant').disabled=m.lan===a.pv[0]
 $('bottom').textContent=showBest?'Лучший ход · '+played.san:'Ход '+number+m.san
 $('top').textContent='Разбор'
 const list=$('list'),el=list.children[i]
 list.querySelector('.current')?.classList.remove('current')
 el.classList.add('current')
 list.scrollTop=el.offsetTop-list.offsetTop-list.clientHeight/2+20
}
function addRow(i){
 const m=report.moves[i],key=report.keys[i],el=document.createElement('button')
 el.innerHTML='<b>'+(1+(i>>1))+(m.color==='w'?'. ':'… ')+m.san+'</b>'+badge(key)+labels[key][1]
 el.onclick=()=>focusMove(i,true)
 $('list').append(el)
}
function updateProgress(){
 const n=report.keys.length,total=report.moves.length
 $('progress').max=total
 $('progress').value=n
 $('status').textContent=n===total?'Готово · Stockfish 17.1':'Анализирую ходы… '+n+' из '+total
 $('count').textContent=n+' / '+total
 $('next').disabled=cursor>=n-1
}
$('prev').onclick=()=>focusMove(cursor-1,true)
$('next').onclick=()=>focusMove(cursor+1,true)
$('variant').onclick=()=>focusMove(cursor,true,!variant)
document.addEventListener('keydown',e=>{
 if($('analysis').hidden||dialog.open)return
 if(e.key==='ArrowRight')$('next').click()
 if(e.key==='ArrowLeft')$('prev').click()
 if(e.key==='Escape')$('close').click()
})
$('close').onclick=()=>{
 stop()
 $('analysis').hidden=true
 document.querySelector('aside').hidden=false
 $('board').classList.remove('locked')
 draw()
 if(!finished)msg('После анализа партия продолжается без рейтинга.')
}
$('review').onclick=()=>{
 if(finished)review()
 else popup('Разобрать ходы?','Вы увидите лучшие варианты за обе стороны. Партия продолжится без изменения рейтинга.',[['Отмена'],['Разобрать',review]])
}
function review(){
 stop();clear()
 if(!finished)usedHelp=true
 const moves=game.history({verbose:true}),id=moves.map(m=>m.lan).join(' ')
 if(report?.id!==id)report={id,moves,keys:[],scores:[]}
 const r=report
 document.querySelector('aside').hidden=true
 $('analysis').hidden=false
 $('board').classList.add('locked')
 $('list').replaceChildren()
 $('detail').textContent='Сравниваю сыгранные ходы с лучшими вариантами…'
 $('prev').disabled=$('variant').disabled=true
 cursor=0
 r.keys.forEach((_,i)=>addRow(i))
 if(r.keys.length)focusMove(0)
 updateProgress()
 if(r.keys.length===moves.length)return
 const fail=()=>{stop();$('status').textContent='Анализ прерван. Закройте и откройте разбор ещё раз.'}
 let w,first,second
 function request(){
 const i=r.scores.length
 if(i>moves.length){stop();return}
 if(i===moves.length&&game.isGameOver()){
 accept({score:game.isCheckmate()?-10000:0,pv:[]});return
 }
 first=second=null
 clearTimeout(timer);timer=setTimeout(fail,25000)
 w.postMessage('position startpos moves '+moves.slice(0,i).map(m=>m.lan).join(' '))
 w.postMessage('go depth 10 nodes 24000')
 }
 function accept(result){
 r.scores.push(result)
 const i=r.scores.length-2
 if(i>=0){
 r.keys.push(classify(moves[i],r.scores[i],result))
 addRow(i);updateProgress()
 if(!i)focusMove(0)
 }
 request()
 }
 try{
 w=worker=new Worker(workerURL+'#engine.wasm')
 timer=setTimeout(fail,25000)
 w.onerror=()=>{if(worker===w)fail()}
 w.onmessage=({data})=>{
 if(worker!==w)return
 if(data==='uciok'){
 w.postMessage('setoption name MultiPV value 2')
 request()
 }
 const match=data.match(/multipv ([12]) score (cp|mate) (-?\d+) .*?pv (.+)/)
 if(match){
 const [,rank,unit,num,path]=match
 const score=unit==='cp'?Number(num):Math.sign(Number(num))*(10000-Math.abs(Number(num)))
 if(rank==='1')first={score,pv:path.trim().split(/\s+/)}
 else second=score
 }
 if(data.startsWith('bestmove ')){
 if(!first)return fail()
 accept({...first,second})
 }
 }
 w.postMessage('uci')
 }catch{fail()}
}
start()
})()
