/* SHACL tools site. Content lives in data/site.json; the admin area commits changes to it through the GitHub API. */
const CONFIG=Object.assign({owner:'',repo:'',branch:'main',dataPath:'data/site.json'},window.SITE_CONFIG||{});
const CONTENT_KEYS=['categories','projects','people','papers','relationTypes','relations'];
const state={categories:[],projects:[],people:[],papers:[],relationTypes:[],relations:[],
 admin:false,adminTab:'projects',editing:null,draftRelations:[],draftIcon:null,
 editingItem:null,token:null,sha:null,saving:false,error:null,retryable:false,loadError:null};
function loadContent(data){CONTENT_KEYS.forEach(key=>{state[key]=Array.isArray(data[key])?data[key]:[];});}
function contentForSaving(){
 const copy={};
 CONTENT_KEYS.forEach(key=>{copy[key]=JSON.parse(JSON.stringify(state[key]));});
 copy.projects.forEach(p=>{delete p.iconData;});
 return copy;
}
const ICONS={
 wand:'<path d="M5 19 16 8"/><path d="m14 6 4 4"/><path d="M18 3v3M16.5 4.5h3M7 4v2M6 5h2M20 13v2M19 14h2"/>',
 speech:'<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
 brain:'<circle cx="6" cy="7" r="2"/><circle cx="18" cy="7" r="2"/><circle cx="12" cy="17" r="2"/><path d="M8 7h8M7 9l4 6M17 9l-4 6"/>',
 delta:'<path d="M12 4 4 19h16z"/><path d="M12 10v4M10 12h4"/>',
 chart:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
 scale:'<path d="M12 4v16M7 20h10M5 8h14"/><path d="m5 8-2 6h4zM19 8l-2 6h4z"/>',
 shape:'<path d="M12 3 21 8v8l-9 5-9-5V8z"/><path d="M12 12 3 8M12 12l9-4M12 12v9"/>',
 funnel:'<path d="M4 5h16l-6 7v6l-4 2v-8z"/>'
};
const $=selector=>document.querySelector(selector);
const esc=text=>String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
/* Only http(s) links are ever put into the page; anything else (for example javascript:) is dropped. */
const safeUrl=url=>/^https?:\/\//i.test(String(url||'').trim())?String(url).trim():'';
const slug=text=>String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const cat=id=>state.categories.find(c=>c.id===id)||{id:'',name:'Unsorted',hue:220,blurb:''};
const project=id=>state.projects.find(p=>p.id===id);
const person=id=>state.people.find(p=>p.id===id);
const visibleProjects=()=>state.projects.filter(p=>p.status==='public');
const stageStyle=categoryId=>`style="--h:${Number(cat(categoryId).hue)||0}"`;
function iconHtml(p){
 const picture=p.iconData||p.iconFile;
 const inner=picture?`<img src="${esc(picture)}" alt="">`:`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[p.icon]||ICONS.shape}</svg>`;
 return `<span class="ico">${inner}</span>`;
}
function projectChip(p){return `<a href="#p-${esc(p.id)}">${esc(p.name)}</a>`;}
function peopleOfProject(projectId){
 const ids=new Set();
 state.papers.filter(paper=>paper.projects.includes(projectId)).forEach(paper=>paper.authors.forEach(a=>ids.add(a)));
 return [...ids].map(person).filter(Boolean);
}
function authorsText(paper){
 if(!paper.authors.length)return 'Authors to be added';
 return paper.authors.map(id=>person(id)?.name||id).join(', ');
}
function paperItem(paper,withProjects){
 const paperUrl=safeUrl(paper.url);
 const title=paperUrl?`<a href="${esc(paperUrl)}">${esc(paper.title)}</a>`:esc(paper.title);
 const projects=withProjects?paper.projects.map(project).filter(p=>p&&p.status==='public').map(projectChip).join(', '):'';
 return `<li>${esc(authorsText(paper))}. ${title}. ${esc(paper.venue)}${paper.year?', '+esc(paper.year):''}.${projects?` <span class="m">Project: ${projects}</span>`:''}</li>`;
}
function renderSidebar(){
 $('#sidenav').innerHTML=state.categories.map(category=>{
  const items=visibleProjects().filter(p=>p.category===category.id);
  if(!items.length)return '';
  return `<div><h2>${esc(category.name)}</h2><ul>${items.map(p=>`<li><a href="#p-${esc(p.id)}" data-nav="p-${esc(p.id)}">${iconHtml(p)}${esc(p.name)}</a></li>`).join('')}</ul></div>`;
 }).join('');
}
function renderHome(){
 const rows=state.categories.map(category=>{
  const items=visibleProjects().filter(p=>p.category===category.id);
  return items.map((p,index)=>`<tr>${index===0?`<th scope="rowgroup" rowspan="${items.length}">${esc(category.name)}<div class="m">${esc(category.blurb)}</div></th>`:''}<td>${projectChip(p)}</td><td>${esc(p.tagline)}</td></tr>`).join('');
 }).join('');
 $('#ptable').innerHTML=`<thead><tr><th scope="col">Step</th><th scope="col">Project</th><th scope="col">What it does</th></tr></thead><tbody>${rows}</tbody>`;
}
function renderProject(id){
 const p=project(id);
 if(!p||p.status!=='public'){$('#v-project').innerHTML='<h1>Project not found</h1><p><a href="#home">Back to all projects</a></p>';return;}
 const papers=state.papers.filter(paper=>paper.projects.includes(id));
 const people=peopleOfProject(id);
 const related=state.relations.filter(r=>r.from===id||r.to===id).map(r=>{
  const other=project(r.from===id?r.to:r.from);
  if(!other||other.status!=='public')return '';
  return r.from===id?`<li>${esc(p.name)} ${esc(r.type)} ${projectChip(other)}.</li>`:`<li>${projectChip(other)} ${esc(r.type)} ${esc(p.name)}.</li>`;
 }).join('');
 const info=[['Step',esc(cat(p.category).name)]];
 if(safeUrl(p.repo))info.push(['Code',`<a href="${esc(safeUrl(p.repo))}">GitHub</a>`]);
 if(safeUrl(p.site))info.push(['Website',`<a href="${esc(safeUrl(p.site))}">Project site</a>`]);
 if(people.length)info.push(['People',people.map(pp=>esc(pp.name)).join(', ')]);
 if(p.inGraph)info.push(['Graph','<a href="#graph">Show in graph</a>']);
 $('#v-project').innerHTML=`<div class="article">
  <h1>${esc(p.name)}</h1>
  <aside class="infobox"><div class="pic">${iconHtml(p)}</div><table>${info.map(([label,value])=>`<tr><th scope="row">${label}</th><td>${value}</td></tr>`).join('')}</table></aside>
  <p><b>${esc(p.name)}</b>: ${esc(p.tagline)}</p>
  <p>${esc(p.description)}</p>
  <h2>Input and output</h2>
  <div class="tw"><table class="t kv"><tr><th scope="row">Goes in</th><td>${esc(p.input)}</td></tr><tr><th scope="row">Comes out</th><td>${esc(p.output)}</td></tr></table></div>
  ${papers.length?`<h2>Papers</h2><ol class="refs">${papers.map(paper=>paperItem(paper,false)).join('')}</ol>`:''}
  ${related?`<h2>Related projects</h2><ul class="refs">${related}</ul>`:''}
 </div>`;
}
function renderPapers(){
 const sorted=[...state.papers].sort((a,b)=>(b.year||0)-(a.year||0));
 $('#v-papers').innerHTML=`<h1>Papers</h1><p>Publications behind the tools, newest first.</p><ol class="refs">${sorted.map(paper=>paperItem(paper,true)).join('')}</ol>`;
}
function renderPeople(){
 const rows=state.people.map(pp=>{
  const projects=visibleProjects().filter(p=>peopleOfProject(p.id).some(x=>x.id===pp.id));
  const personUrl=safeUrl(pp.link);
  const name=personUrl?`<a href="${esc(personUrl)}">${esc(pp.name)}</a>`:esc(pp.name);
  return `<tr><td>${name}</td><td>${projects.map(projectChip).join(', ')}</td></tr>`;
 }).join('');
 $('#v-people').innerHTML=`<h1>People</h1><p>Who worked on which tool, taken from the author lists of the papers.</p><div class="tw"><table class="t"><thead><tr><th scope="col">Name</th><th scope="col">Projects</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---------- graph ---------- */
function buildGraph(){
 const showPapers=$('#g-papers').checked,showPeople=$('#g-people').checked;
 const nodes=[],edges=[],byId={};
 const add=node=>{nodes.push(node);byId[node.id]=node;};
 const shown=visibleProjects().filter(p=>p.inGraph);
 const usedCategories=state.categories.filter(c=>shown.some(p=>p.category===c.id));
 usedCategories.forEach(c=>add({id:'c:'+c.id,type:'class',label:c.name,hue:c.hue}));
 shown.forEach(p=>{add({id:'p:'+p.id,type:'project',label:p.name,hue:cat(p.category).hue,href:'#p-'+p.id});if(byId['c:'+p.category])edges.push({a:'p:'+p.id,b:'c:'+p.category});});
 if(showPapers)state.papers.forEach(paper=>{
  const targets=paper.projects.filter(id=>byId['p:'+id]);
  if(!targets.length)return;
  add({id:'d:'+paper.id,type:'paper',label:paper.title.length>18?paper.title.slice(0,16)+'…':paper.title,full:paper.title});
  targets.forEach(id=>edges.push({a:'d:'+paper.id,b:'p:'+id}));
 });
 if(showPeople)state.people.forEach(pp=>{
  const links=[];
  state.papers.forEach(paper=>{
   if(!paper.authors.includes(pp.id))return;
   if(showPapers&&byId['d:'+paper.id])links.push('d:'+paper.id);
   else paper.projects.forEach(id=>{if(byId['p:'+id])links.push('p:'+id);});
  });
  if(!links.length)return;
  add({id:'h:'+pp.id,type:'person',label:pp.name});
  [...new Set(links)].forEach(target=>edges.push({a:'h:'+pp.id,b:target}));
 });
 state.relations.forEach(r=>{if(byId['p:'+r.from]&&byId['p:'+r.to])edges.push({a:'p:'+r.from,b:'p:'+r.to,custom:true,label:r.type});});
 return {nodes,edges,byId};
}
function layoutGraph(graph,width,height){
 const radius={class:110,project:200,paper:250,person:285};
 const counts={},seen={};
 graph.nodes.forEach(n=>counts[n.type]=(counts[n.type]||0)+1);
 graph.nodes.forEach(n=>{
  const index=seen[n.type]=(seen[n.type]||0)+1;
  const angle=index/counts[n.type]*Math.PI*2+(n.type==='person'?0.3:n.type==='paper'?0.15:0);
  n.x=width/2+Math.cos(angle)*radius[n.type]*1.4;n.y=height/2+Math.sin(angle)*radius[n.type];
 });
 for(let step=0;step<320;step++){
  const cooling=1-step/320;
  graph.nodes.forEach(n=>{n.fx=(width/2-n.x)*0.004;n.fy=(height/2-n.y)*0.009;});
  for(let i=0;i<graph.nodes.length;i++)for(let j=i+1;j<graph.nodes.length;j++){
   const first=graph.nodes[i],second=graph.nodes[j];
   let dx=second.x-first.x,dy=second.y-first.y;
   const distSq=Math.max(dx*dx+dy*dy,60),dist=Math.sqrt(distSq),push=19000/distSq;
   dx/=dist;dy/=dist;first.fx-=dx*push;first.fy-=dy*push;second.fx+=dx*push;second.fy+=dy*push;
  }
  graph.edges.forEach(edge=>{
   const first=graph.byId[edge.a],second=graph.byId[edge.b];
   const dx=second.x-first.x,dy=second.y-first.y,dist=Math.sqrt(dx*dx+dy*dy)||1,pull=(dist-125)*0.05;
   first.fx+=dx/dist*pull;first.fy+=dy/dist*pull;second.fx-=dx/dist*pull;second.fy-=dy/dist*pull;
  });
  graph.nodes.forEach(n=>{
   n.x=Math.min(width-70,Math.max(70,n.x+n.fx*cooling*4));
   n.y=Math.min(height-40,Math.max(30,n.y+n.fy*cooling*4));
  });
 }
}
function renderGraph(){
 const width=960,height=620,graph=buildGraph();
 layoutGraph(graph,width,height);
 const edgeSvg=graph.edges.map(edge=>{
  const first=graph.byId[edge.a],second=graph.byId[edge.b];
  return `<line class="edge${edge.custom?' custom':''}" data-a="${esc(edge.a)}" data-b="${esc(edge.b)}" x1="${first.x.toFixed(1)}" y1="${first.y.toFixed(1)}" x2="${second.x.toFixed(1)}" y2="${second.y.toFixed(1)}">${edge.label?`<title>${esc(edge.label)}</title>`:''}</line>`;
 }).join('');
 const nodeSvg=graph.nodes.map(n=>{
  const stage=n.hue!=null?` stage" style="--h:${Number(n.hue)||0}`:'';
  let shape,labelY;
  if(n.type==='project'){shape='<circle class="shape" r="15"/>';labelY=30;}
  else if(n.type==='class'){shape='<rect class="shape" x="-13" y="-13" width="26" height="26" rx="5"/>';labelY=28;}
  else if(n.type==='paper'){shape='<rect class="shape" x="-7" y="-7" width="14" height="14" transform="rotate(45)"/>';labelY=23;}
  else{shape='<circle class="shape" r="6"/>';labelY=19;}
  const attrs=n.href?` data-href="${esc(n.href)}" tabindex="0" role="link"`:'';
  return `<g class="node ${n.type}${stage}" data-id="${esc(n.id)}"${attrs} transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})"><title>${esc(n.full||n.label)}</title>${shape}<text y="${labelY}">${esc(n.label)}</text></g>`;
 }).join('');
 $('#gsvg').innerHTML=edgeSvg+nodeSvg;
}
function highlight(nodeId){
 const svg=$('#gsvg');
 svg.querySelectorAll('.on').forEach(el=>el.classList.remove('on'));
 if(!nodeId){svg.classList.remove('dim');return;}
 svg.classList.add('dim');
 const near=new Set([nodeId]);
 svg.querySelectorAll('.edge').forEach(line=>{
  if(line.dataset.a===nodeId||line.dataset.b===nodeId){line.classList.add('on');near.add(line.dataset.a);near.add(line.dataset.b);}
 });
 svg.querySelectorAll('.node').forEach(g=>{if(near.has(g.dataset.id))g.classList.add('on');});
}
$('#gsvg').addEventListener('mouseover',event=>{const g=event.target.closest('.node');highlight(g?g.dataset.id:null);});
$('#gsvg').addEventListener('mouseleave',()=>highlight(null));
$('#gsvg').addEventListener('click',event=>{const g=event.target.closest('[data-href]');if(g)location.hash=g.dataset.href;});
$('#gsvg').addEventListener('keydown',event=>{const g=event.target.closest('[data-href]');if(g&&event.key==='Enter')location.hash=g.dataset.href;});
$('#gsvg').addEventListener('focusin',event=>{const g=event.target.closest('.node');if(g)highlight(g.dataset.id);});
$('#g-papers').addEventListener('change',renderGraph);
$('#g-people').addEventListener('change',renderGraph);

/* ---------- GitHub ---------- */
function toBase64(text){
 const bytes=new TextEncoder().encode(text);let binary='';
 bytes.forEach(byte=>{binary+=String.fromCharCode(byte);});
 return btoa(binary);
}
function fromBase64(encoded){
 const binary=atob(encoded.replace(/\s/g,''));
 return new TextDecoder().decode(Uint8Array.from(binary,ch=>ch.charCodeAt(0)));
}
async function github(method,path,body){
 const repoName=`${CONFIG.owner}/${CONFIG.repo}`;
 let response;
 try{
  response=await fetch(`https://api.github.com/repos/${repoName}${path?'/'+path:''}`,{method,
   headers:{'Authorization':`Bearer ${state.token}`,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
   body:body?JSON.stringify(body):undefined});
 }catch(networkError){
  throw new Error('GitHub could not be reached. Check your connection and try again.');
 }
 if(response.ok)return response.json();
 const messages={
  401:'GitHub rejected the token. Check that it was copied completely and has not expired.',
  403:`The token is not allowed to do this in ${repoName}. It needs the permission "Contents: Read and write" for this repository.`,
  404:`The token cannot see ${repoName}, or the file does not exist. Check that the token was created for this repository.`,
  409:'The content changed on GitHub since you opened this page. Reload the page and repeat your change.',
  422:'GitHub refused the change. If someone else saved in the meantime, reload the page and repeat your change.'};
 const error=new Error(messages[response.status]||`GitHub answered with error ${response.status}.`);
 error.status=response.status;
 throw error;
}
async function signIn(token){
 state.token=token;state.saving=true;state.error=null;renderAdmin();
 try{
  const repo=await github('GET','');
  if(repo.permissions&&repo.permissions.push===false)throw new Error(`This token cannot write to ${CONFIG.owner}/${CONFIG.repo}.`);
  const file=await github('GET',`contents/${CONFIG.dataPath}?ref=${encodeURIComponent(CONFIG.branch)}`);
  loadContent(JSON.parse(fromBase64(file.content)));
  state.sha=file.sha;state.admin=true;
 }catch(error){state.token=null;state.error=error.message;}
 state.saving=false;renderAll();
}
async function uploadIcon(projectId,file){
 const path=`icons/${projectId}.${file.extension}`;
 let existingSha=null;
 try{existingSha=(await github('GET',`contents/${path}?ref=${encodeURIComponent(CONFIG.branch)}`)).sha;}
 catch(error){if(error.status!==404)throw error;}
 const body={message:`Add icon for ${projectId}`,content:file.base64,branch:CONFIG.branch};
 if(existingSha)body.sha=existingSha;
 await github('PUT',`contents/${path}`,body);
 return path;
}
async function saveChanges(message,pendingIcon){
 state.saving=true;state.error=null;state.retryable=false;renderAll();
 try{
  if(pendingIcon)pendingIcon.project.iconFile=await uploadIcon(pendingIcon.project.id,pendingIcon.file);
  const result=await github('PUT',`contents/${CONFIG.dataPath}`,{message,content:toBase64(JSON.stringify(contentForSaving(),null,2)+'\n'),sha:state.sha,branch:CONFIG.branch});
  state.sha=result.content.sha;
 }catch(error){state.error=error.message;state.retryable=true;}
 state.saving=false;renderAll();
}

/* ---------- admin ---------- */
function renderAdmin(){
 const view=$('#v-admin');
 const repoName=`${CONFIG.owner}/${CONFIG.repo}`;
 if(!CONFIG.owner||!CONFIG.repo){view.innerHTML='<h1>Admin</h1><p>Set the repository owner and name in <code>assets/config.js</code> first.</p>';return;}
 const errorLine=state.error?`<p class="err" role="alert">${esc(state.error)}</p>`:'';
 if(!state.admin){
  view.innerHTML=`<h1>Admin</h1>
  <p>Admins edit this site with a GitHub token that can write to <b>${esc(repoName)}</b>. The token is sent only to api.github.com and stays in this tab's memory until you close or reload it. The site does not store it.</p>
  ${errorLine}
  <form class="f panel" id="token-form">
   <label>Repository<input type="text" id="tf-repo" autocomplete="username" value="${esc(repoName)}" readonly></label>
   <label>GitHub token<input type="password" id="tf-token" autocomplete="current-password" required></label>
   <div class="w"><button class="btn" type="submit">${state.saving?'Checking the token…':'Open the admin area'}</button></div>
  </form>
  <p class="m" style="margin-top:12px">The README of the repository explains how to create a token.</p>`;
  return;
 }
 const tabs=[['projects','Projects'],['papers','Papers'],['people','People'],['classes','Classes']];
 const tabBar=`<div class="tabs">${tabs.map(([id,label])=>`<button data-act="tab" data-tab="${id}" aria-pressed="${state.adminTab===id}">${label}</button>`).join('')}<button data-act="leave">Sign out</button></div>`;
 let body='';
 if(state.adminTab==='projects')body=state.editing?projectForm():projectList();
 if(state.adminTab==='papers')body=paperAdmin();
 if(state.adminTab==='people')body=peopleAdmin();
 if(state.adminTab==='classes')body=classAdmin();
 let status='<p class="status">Every save is a commit to '+esc(repoName)+'. The public site shows it about a minute later.</p>';
 if(state.saving)status='<p class="status" role="status">Saving to GitHub…</p>';
 else if(state.error)status=errorLine+(state.retryable?'<p><button class="btn ghost small" data-act="retry">Try saving again</button></p>':'');
 view.innerHTML=`<h1>Admin</h1>${status}${tabBar}<div class="panel">${body}</div>`;
}
function projectList(){
 return `<ul class="rows">${state.projects.map(p=>`<li>${iconHtml(p)}<span>${esc(p.name)} <small>${esc(cat(p.category).name)}${p.status==='public'?'':' · hidden'}</small></span><button class="btn ghost small" data-act="edit" data-id="${esc(p.id)}">Edit</button><button class="btn ghost small" data-act="remove-project" data-id="${esc(p.id)}">Remove</button></li>`).join('')}</ul><button class="btn" data-act="edit" data-id="new">Add project</button>`;
}
function projectForm(){
 const isNew=state.editing==='new';
 const p=isNew?{name:'',tagline:'',description:'',input:'',output:'',repo:'',site:'',category:state.categories[0].id,icon:'shape',status:'public',inGraph:true}:project(state.editing);
 const chosenIcon=state.draftIcon||{icon:p.icon,iconData:p.iconData||p.iconFile};
 const iconButtons=Object.keys(ICONS).map(key=>`<button type="button" data-act="pick-icon" data-icon="${key}" aria-pressed="${!chosenIcon.iconData&&chosenIcon.icon===key}" aria-label="Icon ${key}">${iconHtml({icon:key,category:p.category})}</button>`).join('');
 const uploaded=chosenIcon.iconData?`<button type="button" aria-pressed="true" aria-label="Uploaded icon">${iconHtml({iconData:chosenIcon.iconData,category:p.category})}</button>`:'';
 const others=state.projects.filter(o=>o.id!==p.id);
 const relationRows=state.draftRelations.map((r,index)=>`<div class="rel"><select id="rel-type-${index}" data-rel="${index}" data-field="type" aria-label="Relation type">${state.relationTypes.map(t=>`<option${t===r.type?' selected':''}>${esc(t)}</option>`).join('')}</select><select id="rel-to-${index}" data-rel="${index}" data-field="to" aria-label="Related project">${others.map(o=>`<option value="${esc(o.id)}"${o.id===r.to?' selected':''}>${esc(o.name)}</option>`).join('')}</select><button type="button" class="btn ghost small" data-act="del-rel" data-index="${index}">Remove</button></div>`).join('');
 return `<form class="f" id="project-form">
  <label>Name<input type="text" id="pf-name" required value="${esc(p.name)}"></label>
  <label>GitHub URL<input type="url" id="pf-repo" placeholder="https://github.com/DE-TUM/…" value="${esc(p.repo)}"></label>
  <label class="w">One-line summary<input type="text" id="pf-tagline" required value="${esc(p.tagline)}"></label>
  <label class="w">Description<textarea id="pf-description" required>${esc(p.description)}</textarea></label>
  <label>What goes in<input type="text" id="pf-input" value="${esc(p.input)}"></label>
  <label>What comes out<input type="text" id="pf-output" value="${esc(p.output)}"></label>
  <label>Project site (optional)<input type="url" id="pf-site" value="${esc(p.site)}"></label>
  <label>Visibility<select id="pf-status"><option value="public"${p.status==='public'?' selected':''}>Public</option><option value="hidden"${p.status!=='public'?' selected':''}>Hidden on the site (still readable in the public repository)</option></select></label>
  <div class="w"><label>Icon</label><div class="icons">${iconButtons}${uploaded}</div><label style="margin-top:8px">Or upload an image (at most 200 KB)<input type="file" id="pf-file" accept="image/png,image/jpeg,image/svg+xml,image/webp"></label></div>
  <fieldset><legend>Knowledge graph (optional)</legend>
   <label class="check"><input type="checkbox" id="pf-ingraph"${p.inGraph?' checked':''}> Show this project in the graph</label>
   <label>Class<select id="pf-category">${state.categories.map(c=>`<option value="${esc(c.id)}"${c.id===p.category?' selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
   <p class="hint">The class also decides where the project appears in the sidebar and on the landing page.</p>
   ${relationRows}
   ${others.length?'<div><button type="button" class="btn ghost small" data-act="add-rel">Add relation to another project</button></div>':''}
  </fieldset>
  <div class="w btns" style="margin:0"><button class="btn" type="submit">Save project</button><button class="btn ghost" type="button" data-act="cancel-edit">Cancel</button></div>
 </form>`;
}
function editedItem(kind,list){
 return state.editingItem&&state.editingItem.kind===kind?list.find(item=>item.id===state.editingItem.id)||null:null;
}
function itemButtons(kind,id){
 return `<button class="btn ghost small" data-act="edit-item" data-kind="${kind}" data-id="${esc(id)}">Edit</button><button class="btn ghost small" data-act="remove-${kind}" data-id="${esc(id)}">Remove</button>`;
}
function formButtons(editing,label){
 return `<div class="w btns"><button class="btn" type="submit">${editing?'Save '+label:'Add '+label}</button>${editing?'<button class="btn ghost" type="button" data-act="cancel-item">Cancel</button>':''}</div>`;
}
function paperAdmin(){
 const editing=editedItem('paper',state.papers);
 const authorNames=editing?editing.authors.map(id=>person(id)?.name||id).join(', '):'';
 return `<ul class="rows">${state.papers.map(paper=>`<li><span>${esc(paper.title)} <small>${esc(paper.year||'')}</small></span>${itemButtons('paper',paper.id)}</li>`).join('')}</ul>
 <h2>${editing?'Edit paper':'Add a paper'}</h2>
 <form class="f" id="paper-form">
  <label class="w">Title<input type="text" id="paf-title" required value="${esc(editing?.title||'')}"></label>
  <label class="w">Authors, separated by commas<input type="text" id="paf-authors" placeholder="Jin Ke, Maribel Acosta" value="${esc(authorNames)}"></label>
  <label>Venue<input type="text" id="paf-venue" value="${esc(editing?.venue||'')}"></label>
  <label>Year<input type="number" id="paf-year" min="2000" max="2100" value="${esc(editing?.year||'')}"></label>
  <label class="w">Link<input type="url" id="paf-url" value="${esc(editing?.url||'')}"></label>
  <fieldset><legend>Describes these projects</legend>${state.projects.map(p=>`<label class="check"><input type="checkbox" id="paf-p-${esc(p.id)}" name="paper-project" value="${esc(p.id)}"${editing&&editing.projects.includes(p.id)?' checked':''}> ${esc(p.name)}</label>`).join('')}</fieldset>
  ${formButtons(editing,'paper')}
 </form>`;
}
function peopleAdmin(){
 const editing=editedItem('person',state.people);
 return `<ul class="rows">${state.people.map(pp=>`<li><span>${esc(pp.name)}</span>${itemButtons('person',pp.id)}</li>`).join('')}</ul>
 <h2>${editing?'Edit person':'Add a person'}</h2>
 <form class="f" id="person-form"><label>Name<input type="text" id="pef-name" required value="${esc(editing?.name||'')}"></label><label>Link (optional)<input type="url" id="pef-link" value="${esc(editing?.link||'')}"></label>${formButtons(editing,'person')}</form>`;
}
function classAdmin(){
 const editing=editedItem('class',state.categories);
 return `<ul class="rows">${state.categories.map(c=>`<li class="stage" ${stageStyle(c.id)}><span class="chip">${esc(c.name)}</span><span><small>${esc(c.blurb)}${c.lifecycle?' · lifecycle step':''}</small></span>${itemButtons('class',c.id)}</li>`).join('')}</ul>
 <h2>${editing?'Edit class':'Add a class'}</h2>
 <form class="f" id="class-form">
  <label>Name<input type="text" id="cf-name" required value="${esc(editing?.name||'')}"></label>
  <label>Colour in the graph<input type="range" id="cf-hue" min="0" max="359" value="${editing?Number(editing.hue)||0:200}"></label>
  <label class="w">Short description<input type="text" id="cf-blurb" value="${esc(editing?.blurb||'')}"></label>
  <label class="check w"><input type="checkbox" id="cf-lifecycle"${editing&&editing.lifecycle?' checked':''}> A step in the life of a shape</label>
  ${formButtons(editing,'class')}
 </form>
 <p class="hint" style="margin-top:14px">A class with projects in it cannot be removed.</p>`;
}
function startEdit(id){
 state.editing=id;state.draftIcon=null;
 state.draftRelations=id==='new'?[]:state.relations.filter(r=>r.from===id).map(r=>({type:r.type,to:r.to}));
}
/* Re-render the project form without losing what was typed. */
function keepFormAndRerender(){
 const form=$('#project-form');const typed={};
 if(form)form.querySelectorAll('input[id],textarea[id],select[id]').forEach(el=>{if(el.type!=='file')typed[el.id]=el.type==='checkbox'?el.checked:el.value;});
 renderAdmin();
 Object.entries(typed).forEach(([fieldId,value])=>{const el=document.getElementById(fieldId);if(!el)return;if(el.type==='checkbox')el.checked=value;else el.value=value;});
}
document.addEventListener('click',event=>{
 const target=event.target.closest('[data-act]');
 if(!target||state.saving)return;
 const act=target.dataset.act,id=target.dataset.id;
 let message='';
 if(act!=='retry'){state.error=null;state.retryable=false;}
 if(act==='leave'){state.admin=false;state.token=null;state.sha=null;state.editing=null;state.editingItem=null;state.error=null;}
 else if(act==='edit-item')state.editingItem={kind:target.dataset.kind,id};
 else if(act==='cancel-item')state.editingItem=null;
 else if(act==='retry')message='Update site content';
 else if(act==='tab'){state.adminTab=target.dataset.tab;state.editing=null;state.editingItem=null;}
 else if(act==='edit')startEdit(id);
 else if(act==='cancel-edit')state.editing=null;
 else if(act==='pick-icon'){state.draftIcon={icon:target.dataset.icon};keepFormAndRerender();return;}
 else if(act==='add-rel'){const first=state.projects.find(o=>o.id!==state.editing);state.draftRelations.push({type:state.relationTypes[0],to:first.id});keepFormAndRerender();return;}
 else if(act==='del-rel'){state.draftRelations.splice(+target.dataset.index,1);keepFormAndRerender();return;}
 else if(act.startsWith('remove-')){
  if(act==='remove-class'&&state.projects.some(p=>p.category===id)){target.textContent='Still has projects';return;}
  if(target.dataset.armed!=='yes'){target.dataset.armed='yes';target.textContent='Click again to remove';return;}
  state.editingItem=null;
  if(act==='remove-project'){
   message=`Remove project ${project(id)?.name||id}`;
   state.projects=state.projects.filter(p=>p.id!==id);
   state.relations=state.relations.filter(r=>r.from!==id&&r.to!==id);
   state.papers.forEach(paper=>{paper.projects=paper.projects.filter(x=>x!==id);});
  }
  if(act==='remove-paper'){message='Remove a paper';state.papers=state.papers.filter(paper=>paper.id!==id);}
  if(act==='remove-person'){
   message=`Remove ${person(id)?.name||id}`;
   state.people=state.people.filter(pp=>pp.id!==id);
   state.papers.forEach(paper=>{paper.authors=paper.authors.filter(x=>x!==id);});
  }
  if(act==='remove-class'){message=`Remove class ${cat(id).name}`;state.categories=state.categories.filter(c=>c.id!==id);}
 }
 if(message)saveChanges(message);else renderAll();
});
const ICON_EXTENSIONS={'image/png':'png','image/jpeg':'jpg','image/svg+xml':'svg','image/webp':'webp'};
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.dataset.rel!=null){state.draftRelations[+el.dataset.rel][el.dataset.field]=el.value;return;}
 if(el.id==='pf-file'&&el.files[0]){
  const chosen=el.files[0],extension=ICON_EXTENSIONS[chosen.type];
  if(!extension||chosen.size>200*1024){el.value='';state.error='The icon has to be a PNG, JPEG, SVG or WebP image of at most 200 KB.';keepFormAndRerender();return;}
  const reader=new FileReader();
  reader.onload=()=>{state.draftIcon={iconData:reader.result,file:{extension,base64:String(reader.result).split(',')[1]}};keepFormAndRerender();};
  reader.readAsDataURL(chosen);
 }
});
document.addEventListener('submit',async event=>{
 event.preventDefault();
 if(state.saving)return;
 const formId=event.target.id,value=fieldId=>document.getElementById(fieldId).value.trim();
 if(formId==='token-form'){await signIn(value('tf-token'));return;}
 let message='',pendingIcon=null;
 if(formId==='project-form'){
  const isNew=state.editing==='new';
  const p=isNew?{id:slug(value('pf-name'))||'project',icon:'shape'}:project(state.editing);
  if(isNew){while(project(p.id))p.id+='-2';state.projects.push(p);}
  Object.assign(p,{name:value('pf-name'),repo:value('pf-repo'),tagline:value('pf-tagline'),description:value('pf-description'),input:value('pf-input'),output:value('pf-output'),site:value('pf-site'),status:value('pf-status'),category:value('pf-category'),inGraph:$('#pf-ingraph').checked});
  if(state.draftIcon&&state.draftIcon.file){p.iconData=state.draftIcon.iconData;pendingIcon={project:p,file:state.draftIcon.file};}
  else if(state.draftIcon&&state.draftIcon.icon){p.icon=state.draftIcon.icon;delete p.iconData;delete p.iconFile;}
  state.relations=state.relations.filter(r=>r.from!==p.id).concat(state.draftRelations.filter(r=>r.to&&r.to!==p.id).map(r=>({from:p.id,type:r.type,to:r.to})));
  state.editing=null;state.draftIcon=null;
  message=`${isNew?'Add':'Update'} project ${p.name}`;
 }
 if(formId==='paper-form'){
  const authors=value('paf-authors').split(',').map(name=>name.trim()).filter(Boolean).map(name=>{
   let found=state.people.find(pp=>pp.name.toLowerCase()===name.toLowerCase());
   if(!found){found={id:slug(name),name};state.people.push(found);}
   return found.id;
  });
  const projects=[...document.querySelectorAll('input[name="paper-project"]:checked')].map(box=>box.value);
  const fields={title:value('paf-title'),authors,venue:value('paf-venue'),year:+value('paf-year')||'',url:value('paf-url'),projects};
  const existing=editedItem('paper',state.papers);
  if(existing){Object.assign(existing,fields);message=`Update paper ${fields.title}`;}
  else{
   let paperId='paper-'+slug(fields.title).slice(0,40);
   while(state.papers.some(paper=>paper.id===paperId))paperId+='-2';
   state.papers.push(Object.assign({id:paperId},fields));
   message=`Add paper ${fields.title}`;
  }
 }
 if(formId==='person-form'){
  const name=value('pef-name'),existing=editedItem('person',state.people);
  if(state.people.some(pp=>pp!==existing&&pp.name.toLowerCase()===name.toLowerCase())){state.error=`${name} is already in the list.`;renderAdmin();return;}
  if(existing){Object.assign(existing,{name,link:value('pef-link')});message=`Update ${name}`;}
  else{
   let personId=slug(name)||'person';
   while(person(personId))personId+='-2';
   state.people.push({id:personId,name,link:value('pef-link')});
   message=`Add ${name}`;
  }
 }
 if(formId==='class-form'){
  const fields={name:value('cf-name'),blurb:value('cf-blurb'),hue:+value('cf-hue'),lifecycle:$('#cf-lifecycle').checked};
  const existing=editedItem('class',state.categories);
  if(existing){Object.assign(existing,fields);message=`Update class ${fields.name}`;}
  else{
   let id=slug(fields.name)||'class';while(state.categories.some(c=>c.id===id))id+='-2';
   state.categories.push(Object.assign({id},fields));
   message=`Add class ${fields.name}`;
  }
 }
 if(message)state.editingItem=null;
 if(message)await saveChanges(message,pendingIcon);
});

/* ---------- routing and start ---------- */
function route(){
 const hash=(location.hash||'#home').slice(1);
 const isProject=hash.startsWith('p-');
 const name=isProject?'project':(['home','papers','people','graph','admin'].includes(hash)?hash:'home');
 document.querySelectorAll('.view').forEach(section=>{section.hidden=section.id!=='v-'+name;});
 if(isProject)renderProject(hash.slice(2));
 if(name==='graph')renderGraph();
 document.querySelectorAll('[data-nav]').forEach(link=>{if(link.dataset.nav===hash)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
}
function renderAll(){
 renderSidebar();renderHome();renderPapers();renderPeople();renderAdmin();route();
 const problem=$('#loaderror');problem.hidden=!state.loadError;problem.textContent=state.loadError||'';
}
window.addEventListener('hashchange',()=>{route();window.scrollTo(0,0);});
async function start(){
 try{
  const response=await fetch(CONFIG.dataPath,{cache:'no-cache'});
  if(!response.ok)throw new Error(String(response.status));
  loadContent(await response.json());
 }catch(error){state.loadError='The project list could not be loaded. Reload the page to try again.';}
 renderAll();
}
start();