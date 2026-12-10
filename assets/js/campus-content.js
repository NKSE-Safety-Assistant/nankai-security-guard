(() => {
  const root = document.querySelector('[data-campus-content]');
  if (!root) return;
  const kind = root.dataset.campusContent, $ = id => document.getElementById(id);
  const search = $('contentSearch'), category = $('contentCategory'), type = $('contentType'), year = $('contentYear'), sort = $('contentSort');
  const list = $('contentList'), result = $('contentResult'), pager = $('contentPager');
  let data = [], page = 1;
  const size = 9;
  const node = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className=cls; if(text != null) n.textContent=text; return n; };
  const option = (select,value,label=value) => {const n=node('option','',label);n.value=value;select.append(n);};
  const domains=['治安','政保','交通','消防'];
  const icons={治安:'治',政保:'保',交通:'行',消防:'火'};
  function card(item) {
    const article = node('article','campus-content-card');
    const top = node('div','campus-card-top');
    const icon = node('span','campus-category-icon',icons[item.category] || '安'); icon.setAttribute('aria-hidden','true');
    const labels = node('div','campus-card-tags'); labels.append(node('span','campus-tag',item.category),node('span','campus-tag subdued',kind==='activity' ? (item.status === '待核实' ? '以官方通知为准' : item.status) : item.recordType));
    top.append(icon,labels); article.append(top);
    const h=node('h2','',item.title);article.append(h);
    const meta=node('div','campus-card-meta'); meta.append(node('span','',`发布：${item.publishedAt}`));
    if(item.eventDate) meta.append(node('span','',`活动/事项日期：${item.eventDate}`));
    if(item.campus) meta.append(node('span','',item.campus)); article.append(meta);
    article.append(node('p','campus-summary',item.summary));
    const foot=node('div','campus-card-foot');foot.append(node('span','campus-source',item.sourceName));
    try {const url=new URL(item.sourceUrl); if(url.protocol==='https:' && (url.hostname==='nankai.edu.cn'||url.hostname.endsWith('.nankai.edu.cn'))){const a=node('a','campus-source-link',kind==='activity'?'查看官方报道 ↗':'阅读官方原文 ↗');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';foot.append(a);}}catch{}
    article.append(foot);return article;
  }
  function render() {
    root.querySelectorAll("[data-domain]").forEach(btn=>btn.setAttribute("aria-pressed",String(category.value===btn.dataset.domain)));
    const q=search.value.trim().toLowerCase();
    const items=data.filter(x=>(!category.value||x.category===category.value)&&(!type.value||x.recordType===type.value)&&(!year.value||x.publishedAt.startsWith(year.value))&&(!q||[x.title,x.summary,x.category,x.sourceName,x.campus].join(' ').toLowerCase().includes(q)));
    items.sort((a,b)=>(sort.value==='old'?1:-1)*(a.publishedAt.localeCompare(b.publishedAt)||a.id.localeCompare(b.id)));
    const pages=Math.max(1,Math.ceil(items.length/size));page=Math.min(page,pages);
    result.textContent=`共 ${items.length} 条${kind==='activity'?'活动':'资讯'} · 第 ${page} / ${pages} 页`;
    list.replaceChildren(...items.slice((page-1)*size,page*size).map(card));
    if(!items.length) list.append(node('p','campus-empty','暂无符合条件的内容，请调整搜索或筛选条件。'));
    pager.replaceChildren();
    if(pages>1){
      const prev=node('button','campus-page-btn','上一页');prev.disabled=page===1;prev.onclick=()=>changePage(page-1);
      const next=node('button','campus-page-btn','下一页');next.disabled=page===pages;next.onclick=()=>changePage(page+1);
      pager.append(prev,node('span','',`${page} / ${pages}`),next);
    }
  }
  function changePage(n){page=n;render();result.scrollIntoView({block:'start',behavior:'smooth'});}
  function filters(){for(const [el,key] of [[category,'category'],[type,'recordType'],[year,'publishedAt']]){const values=key==='category'?domains:[...new Set(data.map(x=>key==='publishedAt'?x[key].slice(0,4):x[key]))].sort();if(key==='publishedAt')values.reverse();values.forEach(v=>option(el,v));}}
  async function load(){
    try{
      let res;
      if(location.hostname.endsWith('.github.io')) res=await fetch('data/campus-safety-content.json',{cache:'no-store'});
      else {
        res=await fetch('/api/campus-content?kind='+kind,{cache:'no-store'});
        // Static HTTP hosting has no API. Only fall back if the endpoint does not exist.
        if(res.status===404) res=await fetch('data/campus-safety-content.json',{cache:'no-store'});
      }
      if(!res.ok)throw Error('HTTP '+res.status);
      const payload=await res.json();if(!Array.isArray(payload.items))throw Error('数据格式错误');
      data=payload.items.filter(x=>x.kind===kind);
      $('contentUpdated').textContent=payload.verifiedAt?`资料收录核验日期：${payload.verifiedAt}`:'官方来源资料库';
      $('contentTotal').textContent=data.length;
      $('contentCategories').textContent=domains.length;
      root.querySelectorAll('[data-domain-count]').forEach(el=>el.textContent=data.filter(x=>x.category===el.dataset.domainCount).length+' 条');
      filters();render();
    }catch(e){result.textContent='内容暂时无法加载，请刷新页面重试。';list.replaceChildren(node('p','campus-empty','内容暂时无法加载，请稍后刷新页面重试。'));}
  }
  [search,category,type,year,sort].forEach(el=>el.addEventListener(el===search?'input':'change',()=>{page=1;render();}));
  $('contentReset').addEventListener('click',()=>{search.value=category.value=type.value=year.value='';sort.value='new';page=1;render();});
  root.querySelectorAll('[data-domain]').forEach(btn=>btn.addEventListener('click',()=>{category.value=category.value===btn.dataset.domain?'':btn.dataset.domain;page=1;render();}));
  load();
})();
