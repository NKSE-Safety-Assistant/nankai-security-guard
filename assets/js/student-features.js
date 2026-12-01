(async () => {
const staticDemo = location.protocol === 'file:' || location.hostname.endsWith('.github.io');
let prefix = 'nks_';
if (!staticDemo) {
  try {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    if (response.status === 401) {
      location.reload();
      return;
    }
    if (!response.ok) throw new Error();
    const { user } = await response.json();
    if (user.role !== 'student' || !user.feishuUserId) throw new Error();
    prefix = 'nks_' + user.feishuUserId + ':';
  } catch {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = '无法读取学生身份，请刷新页面再试。';
    document.querySelector('main')?.prepend(message);
    return;
  }
}

const $=s=>document.querySelector(s),safe=(x)=>{const e=document.createElement('span');e.textContent=String(x);return e.innerHTML},read=(k,def=[])=>{try{return JSON.parse(localStorage.getItem(prefix+k))??def}catch{return def}},write=(k,v)=>localStorage.setItem(prefix+k,JSON.stringify(v));
const page=location.pathname.split('/').pop();
if(page==='exam.html'){
 let pool=[],questions=[],idx=0,score=0,answered=false,review=[],answers=[];
 const render=()=>{const q=questions[idx];$('#examPos').textContent=`第 ${idx+1} / ${questions.length} 题`;$('#examScore').textContent=`当前答对 ${score} 题`;$('#examQuestion').textContent=q.question;$('#examChoices').replaceChildren();$('#examExplain').classList.add('nk-hide');$('#examNext').classList.add('nk-hide');answered=false;q.options.forEach((opt,i)=>{const b=document.createElement('button');b.className='nk-quiz-opt';b.textContent=String.fromCharCode(65+i)+'. '+opt;b.onclick=()=>{if(answered)return;answered=true;answers.push({questionId:q.id,selectedAnswer:[i]});b.classList.add('selected');const correct=Array.isArray(q.answer)?q.answer.includes(i):String(q.answer)===String(i);if(correct)score++;else review.push(q);if(window.NKMistakes)NKMistakes.recordResult({question:q,selected:[i],correct}).catch(()=>{});const note=$('#examExplain');note.classList.remove('nk-hide');note.textContent=(correct?'回答正确。':'回答有误。')+' 正确答案：'+(Array.isArray(q.answer)?q.answer.map(x=>String.fromCharCode(65+Number(x))).join('、'):String.fromCharCode(65+Number(q.answer)))+'。 '+(q.explain||'');$('#examNext').classList.remove('nk-hide');$('#examNext').textContent=idx===questions.length-1?'查看成绩':'下一题 →'};$('#examChoices').append(b)})};
 $('#examStart').onclick=async()=>{try{if(!pool.length){const res=await fetch(staticDemo ? 'data/quiz-questions.json' : '/api/quiz-questions');if(!res.ok)throw Error('题库无法加载');const data=await res.json();pool=(data.questions||[]).filter(q=>q.type==='single'&&Array.isArray(q.options)&&q.options.length>=2&&Number.isInteger(Number(q.answer))&&Number(q.answer)>=0&&Number(q.answer)<q.options.length);if(!pool.length)throw Error('暂无可用单选题')};questions=[...pool].sort(()=>Math.random()-.5).slice(0,Math.min(10,pool.length));idx=score=0;review=[];answers=[];$('#examStart').classList.add('nk-hide');render()}catch(e){$('#examQuestion').textContent='无法载入题库：'+e.message}};
 $('#examNext').onclick=async()=>{if(!answered)return;if(idx+1<questions.length){idx++;render();return}if (!staticDemo) {
   const next = $('#examNext');
   next.disabled = true;
   try {
     const res = await fetch('/api/quiz-attempts', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answers})});
     if (!res.ok) throw new Error();
   } catch {
     $('#examExplain').textContent = '成绩尚未提交，请检查登录和网络后重试。';
     next.textContent = '重新提交成绩';
     return;
   } finally { next.disabled = false; }
 }
 const history=read('exam_history');history.unshift({date:new Date().toLocaleString('zh-CN'),score,total:questions.length});write('exam_history',history.slice(0,50));$('#examPos').textContent='练习完成';$('#examQuestion').textContent=`本次答对 ${score} / ${questions.length} 题`;$('#examChoices').textContent='成绩已保存到本机学习档案，错题已收录。';$('#examExplain').classList.add('nk-hide');$('#examNext').classList.add('nk-hide');$('#examStart').classList.remove('nk-hide');$('#examStart').textContent='再练一次 ↗'};
}
if(page==='profile.html'){const ex=read('exam_history');$('#pfExams').textContent=ex.length;if(window.NKMistakes)NKMistakes.ready.then(ok=>{if(ok)$('#pfWrong').textContent=NKMistakes.stats().pending});$('#pfBest').textContent=ex.length?Math.max(...ex.map(x=>Math.round(x.score/x.total*100)))+'%':'—';$('#pfHistory').replaceChildren();if(!ex.length)$('#pfHistory').innerHTML='<div class="nk-empty">尚无模拟考试记录。<a href="exam.html">开始第一次练习 →</a></div>';else ex.slice(0,15).forEach(x=>{const d=document.createElement('div');d.className='nk-item nk-row';const a=document.createElement('span');a.textContent=x.date;const b=document.createElement('strong');b.textContent=`${x.score}/${x.total} · ${Math.round(x.score/x.total*100)}%`;d.append(a,b);$('#pfHistory').append(d)})}
if(page==='map.html'){document.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{$('#mapSelection').textContent=b.dataset.map;$('#mapDetail').textContent='此为概念点位。正式位置、开放时间和联系电话待校方核验后才能显示。'})}
if(page==='news.html'){const items=[['消防安全','校园宿舍用电安全提示','养成安全用电习惯，避免私拉乱接，不堵塞消防通道。'],['反诈教育','警惕虚假兼职与刷单返利','不轻信高额回报，保护账户和支付信息。'],['出行安全','夜间出行与求助建议','选择光线充足的路线，遇险尽快前往有人值守的区域。'],['网络安全','账号和验证码防护','谨防钓鱼链接，学校账号仅通过官方渠道登录。'],['消防安全','消防疏散基本原则','牢记安全出口，火情中优先疏散并报警。'],['反诈教育','识别冒充老师的转账要求','遇到紧急汇款请求应通过独立渠道核实。']];const render=()=>{const term=$('#newsSearch').value.trim(),cat=$('#newsCategory').value,wrap=$('#newsList');wrap.replaceChildren();items.filter(x=>(cat==='全部领域'||x[0]===cat)&&x.join(' ').includes(term)).forEach(x=>{const el=document.createElement('article');el.className='nk-panel';const tag=document.createElement('span');tag.className='nk-pill';tag.textContent=x[0]+' · 科普示例';const h=document.createElement('h2');h.textContent=x[1];const d=document.createElement('p');d.textContent=x[2];el.append(tag,h,d);wrap.append(el)});if(!wrap.children.length)wrap.innerHTML='<div class="nk-empty">暂无符合条件的内容。</div>'};$('#newsSearch').oninput=render;$('#newsCategory').onchange=render;render()}
if(page==='assistant.html'){
 let chunks=[];
 const normalize=value=>String(value||'').toLowerCase().replace(/[\s，。？！、,.!?：:；;（）()《》“”"']/g,'');
 const expandQuery=value=>{let text=normalize(value);const aliases=[[/冒烟|焦糊|发烫/g,'冒烟焦糊发烫插座用电消防'],[/验证码|远程控制|客服/g,'验证码远程控制客服诈骗账号'],[/尾随|跟踪/g,'尾随跟踪夜间出行治安'],[/电动车|电瓶车/g,'电动车电动自行车充电消防'],[/链接|二维码|钓鱼/g,'链接二维码钓鱼网络账号'],[/实验室|气味|泄漏/g,'实验室气味泄漏化学品']];aliases.forEach(([pattern,replacement])=>{if(pattern.test(text))text+=replacement});return text};
 const tokens=value=>{const text=expandQuery(value);const set=new Set((text.match(/[a-z0-9]{2,}/g)||[]));const chinese=text.replace(/[^\u4e00-\u9fff]/g,'');for(let size=2;size<=4;size++)for(let i=0;i+size<=chinese.length;i++)set.add(chinese.slice(i,i+size));return [...set]};
 const scoreChunk=(chunk,query)=>{const hay=normalize([chunk.title,chunk.category,chunk.text,chunk.summary,chunk.action].join(' '));const queryText=normalize(query);let score=0;if(queryText&&hay.includes(queryText))score+=18;if(normalize(chunk.title)&&queryText.includes(normalize(chunk.title)))score+=12;if(normalize(chunk.category)&&queryText.includes(normalize(chunk.category)))score+=8;tokens(query).forEach(token=>{if(hay.includes(token))score+=token.length>=4?5:token.length===3?3:1});if(chunk.sourceType==='topic')score+=1;return score};
 const retrieve=query=>{const seen=new Set();return chunks.map(chunk=>({chunk,score:scoreChunk(chunk,query)})).filter(item=>item.score>=3).sort((a,b)=>b.score-a.score).filter(item=>{const key=item.chunk.title+'|'+item.chunk.sourceType;if(seen.has(key))return false;seen.add(key);return true}).slice(0,3).map(item=>item.chunk)};
 const shortSentence=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();if(text.length<=150)return text;const end=text.slice(0,150).search(/[。！？；]/);return end>35?text.slice(0,end+1):text.slice(0,147)+'…'};
 const buildResponse=(query,hits)=>{
   const urgent=/火灾|火情|冒烟|爆炸|受伤|流血|求救|威胁|尾随|泄漏|刺激性气味/.test(query);
   if(!hits.length)return urgent?'先离开可能有危险的区域，并联系现场值守人员或报警。现有知识库没有找到与你描述完全对应的条目；如果方便，请再补充发生地点和具体情况。':'现有知识库没有查到足够明确的内容。你可以把场景说具体一点，比如发生地点、看到的现象，或者对方让你做了什么，我再帮你判断。';
   const first=hits[0];const lines=[];
   if(urgent)lines.push('如果危险正在发生，先离开现场，不要为了确认情况靠近风险源。');
   if(first.action)lines.push(shortSentence(first.action));
   if(first.summary)lines.push(shortSentence(first.summary));
   if(!first.action&&!first.summary)lines.push(shortSentence(first.text));
   const second=hits[1];if(second){const extra=second.action||second.summary||second.text;if(extra)lines.push('另外，'+shortSentence(extra));}
   const sources=hits.filter(item=>item.sourceUrl||item.title).slice(0,2).map(item=>`${item.title}${item.publishedAt?'（'+item.publishedAt+'）':''}${item.sourceUrl?'\n'+item.sourceUrl:''}`);
   let response=lines.filter((line,index,array)=>line&&array.indexOf(line)===index).join('\n\n');
   if(sources.length)response+='\n\n参考：'+sources.join('\n');
   if(urgent)response+='\n\n如果已经出现明火、人员受伤或现实威胁，请立即联系正式应急渠道，不要只依赖在线问答。';
   return response;
 };
 const appendMessage=(role,message)=>{const box=$('#assistantChat');const el=document.createElement('div');el.className='nk-item';const h=document.createElement('strong');h.textContent=role;const p=document.createElement('p');p.style.whiteSpace='pre-line';p.textContent=message;el.append(h,p);box.append(el);box.scrollTop=box.scrollHeight};
 const knowledgeReady=fetch('data/assistant-knowledge-chunks.json',{cache:'no-store'}).then(response=>response.ok?response.json():Promise.reject()).then(data=>{chunks=Array.isArray(data.chunks)?data.chunks:[]}).catch(()=>fetch('data/student-topics.json').then(response=>response.json()).then(items=>{chunks=items.map((item,index)=>({id:'topic-'+index,sourceType:'topic',...item,text:`${item.summary} ${item.action}`}))}).catch(()=>{chunks=[]}));
 const answer=async query=>{appendMessage('你',query);await knowledgeReady;appendMessage('校园安全助手',buildResponse(query,retrieve(query)))};
 $('#assistantForm').onsubmit=async event=>{event.preventDefault();const query=$('#assistantInput').value.trim();if(!query)return;$('#assistantInput').value='';await answer(query)};
 document.querySelectorAll('[data-prompt]').forEach(button=>button.onclick=()=>answer(button.dataset.prompt));
}
if(page==='notifications.html'){const demo=[{id:'a',title:'欢迎使用新版校园安全学习中心',body:'可以从学习任务、安全答题和安全知识库开始体验。',read:false},{id:'b',title:'模拟考试已开放',body:'练习后可在个人中心查看本机成绩与错题记录。',read:false},{id:'c',title:'隐患上报已接入原有飞书入口',body:'点击隐患上报可打开原有飞书表单；是否受理由校方流程决定。',read:false}];const render=()=>{const items=read('notifications',demo).filter(x=>x.id!=='b').map(x=>x.id==='a'?{...x,body:demo[0].body}:x);$('#notifyList').replaceChildren();items.forEach(x=>{const el=document.createElement('div');el.className='nk-item';const mark=document.createElement('span');mark.className='nk-tag';mark.textContent=x.read?'已读':'未读';const title=document.createElement('strong');title.textContent=x.title;const body=document.createElement('p');body.textContent=x.body;const btn=document.createElement('button');btn.className='nk-btn alt';btn.textContent='标记已读';btn.disabled=x.read;btn.onclick=()=>{write('notifications',items.map(y=>y.id===x.id?{...y,read:true}:y));render()};el.append(mark,title,body,btn);$('#notifyList').append(el)})};$('#notifyRead').onclick=()=>{write('notifications',read('notifications',demo).map(x=>({...x,read:true})));render()};$('#notifyReset').onclick=()=>{write('notifications',demo);render()};render()}
if(page==='activity.html'){const events=[['消防安全微课堂','学习消防器材识别与疏散原则','科普活动示例'],['校园反诈知识挑战','练习识别兼职返利、钓鱼链接等风险','线上活动示例'],['实验室安全公开课','理解常见实验风险和防护要求','讲座示例']];const render=()=>{$('#activityList').replaceChildren();const joined=read('activities');events.forEach((x,i)=>{const el=document.createElement('article');el.className='nk-panel';const badge=document.createElement('span');badge.className='nk-pill';badge.textContent=x[2]+' · 非真实报名';const h=document.createElement('h2');h.textContent=x[0];const d=document.createElement('p');d.textContent=x[1];const b=document.createElement('button');b.className='nk-btn alt';b.textContent=joined.includes(i)?'已加入本机计划 ✓':'加入我的活动计划';b.onclick=()=>{const next=read('activities');if(!next.includes(i))next.push(i);else next.splice(next.indexOf(i),1);write('activities',next);render()};el.append(badge,h,d,b);$('#activityList').append(el)});$('#activityMy').textContent=joined.length?joined.map(i=>events[i][0]).join(' · '):'还没有加入活动计划。'};render()}
if(page==='notifications.html'){fetch('/api/student/notifications').then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||'消息读取失败');return d.notifications||[]}).then(items=>{if(!items.length)return;const wrap=$('#notifyList');wrap.replaceChildren();items.forEach(x=>{const el=document.createElement('div');el.className='nk-item';const mark=document.createElement('span');mark.className='nk-tag';mark.textContent=x.status==='unread'?'新提醒':'已读';const title=document.createElement('strong');title.textContent=x.title;const body=document.createElement('p');body.textContent=x.message;const time=document.createElement('small');time.textContent=x.createdAt||'';const link=document.createElement('a');link.className='nk-btn alt';link.href='tasks.html';link.textContent='前往学习任务';el.append(mark,title,body,time,link);wrap.append(el)});const note=document.querySelector('.nk-note');if(note)note.textContent='这里展示管理员发送的学习任务提醒。'}).catch(()=>{})}
})();
