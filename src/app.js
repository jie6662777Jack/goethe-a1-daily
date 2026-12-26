"use strict";
/* Tom A1 每日单词：间隔重复 + 主动回忆 + 错词当天重做3次 */
var LS_KEY = "jack-goethe-a1-v1";
var REVIEW_CAP = 40, NEW_PER_DAY = 20;
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function todayStr(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
var toastTimer=null;
function toast(m){var el=$("toast");el.textContent=m;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove("show");},2600);}

/* ---------- state ---------- */
var state;
try{ state = JSON.parse(localStorage.getItem(LS_KEY)) || null; }catch(e){ state=null; }
if(!state || typeof state!=="object") state={};
state.words = state.words || {};          /* id -> SRS state */
state.doneDays = state.doneDays || {};    /* date -> {newCount,reviewCount} */
state.streakDays = state.streakDays || [];/* dates with finished session */
state.stats = state.stats || {correct:0,total:0};
state.session = state.session || null;    /* resumable session */
if(!state.stats||typeof state.stats!=="object") state.stats={correct:0,total:0};
if(!Array.isArray(state.streakDays)) state.streakDays=[];
/* stale unfinished session from a previous day: drop the queue (word SRS
   progress is kept), today's session is rebuilt with due reviews first */
if(state.session && state.session.date && state.session.date!==todayStr()
   && !(state.session.queue && state.session.pos>=state.session.queue.length)) state.session=null;
function save(){ try{localStorage.setItem(LS_KEY,JSON.stringify(state));}catch(e){} }
function ws(id){ if(!state.words[id]) state.words[id]=srsNewState(); return state.words[id]; }
function peek(id){ return state.words[id] || null; }
function isSeen(id){ var s=peek(id); return !!(s&&s.seen); }
function isMastered(id){ var s=peek(id); return !!(s&&s.mastered); }
function streakCount(){
  var set={}; state.streakDays.forEach(function(d){set[d]=1;});
  var n=0, d=todayStr();
  if(!set[d]) d=srsAddDays(d,-1);
  while(set[d]){ n++; d=srsAddDays(d,-1); }
  return n;
}

/* ---------- audio: Youdao dictvoice primary, Google TTS fallback ---------- */
var ttsAudio=null, ttsBtn=null, ttsGen=0;
function spokenForm(text){
  var t=String(text||"").trim();
  t=t.replace(/\(sich\)\s*/g,"sich ").replace(/\((.)\)/g,"$1");
  if(t.indexOf(" / ")>=0) t=t.split(" / ")[0];
  t=t.replace(/^(der|die|das)\/(der|die|das)\s+/,"$1 ");
  t=t.replace(/-$/,"").replace(/,$/,"");
  var special={"ander":"andere","letzt":"letzte","nächst":"nächste","lieb":"liebe",
    "all":"alle","dies":"diese","welch":"welche","unser":"unsere","meist":"meiste",
    "Lieblings":"Lieblings","gern":"gerne","der, die, das":"der die das"};
  if(special[t]) t=special[t];
  return t;
}
function speak(text, btn, slow, opts){
  opts=opts||{}; text=spokenForm(text);
  if(!text) return;
  var clean=String(text).replace(/\s+/g," ").trim();
  if(clean.length<=40 && !/[.!?…]$/.test(clean)) clean+=".";
  if(!ttsAudio){ ttsAudio=new Audio(); ttsAudio.preload="auto";
    try{ttsAudio.referrerPolicy="no-referrer";ttsAudio.setAttribute("referrerpolicy","no-referrer");}catch(e){}
    try{ttsAudio.preservesPitch=true;ttsAudio.webkitPreservesPitch=true;}catch(e){}
  }
  if(ttsBtn) ttsBtn.classList.remove("playing");
  ttsBtn=btn||null; if(ttsBtn) ttsBtn.classList.add("playing");
  var youdao="https://dict.youdao.com/dictvoice?audio="+encodeURIComponent(clean)+"&le=de";
  var google1="https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=de&q="+encodeURIComponent(clean);
  var google2="https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=de&q="+encodeURIComponent(clean);
  /* Youdao returns 500 for "der/die/das + noun" phrases (verified), Google handles
     them; single words and sentences go Youdao first. Either way all 3 are tried. */
  var sources=/^(der|die|das)\s+\S+\.?$/i.test(clean)?[google1,youdao,google2]:[youdao,google1,google2];
  var i=0, gen=++ttsGen;
  function fail(){
    if(gen!==ttsGen) return;
    if(ttsBtn)ttsBtn.classList.remove("playing");
    if(opts.onFail) opts.onFail();
    if(!opts.silent) toast("发音没加载出来，点按钮再试一次");
  }
  function tryNext(){
    if(gen!==ttsGen) return;
    if(i>=sources.length){ fail(); return; }
    ttsAudio.src=sources[i++];
    ttsAudio.playbackRate = slow?0.68:0.92;
    var p=ttsAudio.play();
    if(p&&p.catch) p.catch(function(){ if(gen===ttsGen) tryNext(); });
  }
  ttsAudio.onerror=function(){ if(gen===ttsGen) tryNext(); };
  ttsAudio.onended=function(){ if(gen!==ttsGen) return; if(ttsBtn)ttsBtn.classList.remove("playing"); if(opts.onEnd)opts.onEnd(); };
  tryNext();
}
var SPK='<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
function spkBtn(text,slow){ return '<button class="spk" aria-label="听发音" onclick="event.stopPropagation();speak(this.dataset.t,this,'+(slow?"true":"false")+')" data-t="'+esc(text)+'">'+SPK+'</button>'; }
function audioBtn(label,text,slow){ return '<button class="audio-btn" onclick="speak(this.dataset.t,this,'+(slow?"true":"false")+')" data-t="'+esc(text)+'">'+SPK+esc(label)+'</button>'; }

/* ---------- word display helpers ---------- */
function baseWord(w){ return w.w.replace(/^(der|die|das)\s+/,""); }
function articleOf(w){ var m=w.w.match(/^(der|die|das)\s+/); return m?m[1]:null; }
function wordHTML(w){
  var a=articleOf(w);
  if(a) return '<span class="art-'+a+'">'+a+'</span> '+esc(baseWord(w));
  return esc(w.w);
}
function badgeHTML(w){ return w.act?'<span class="badge badge-must">必会</span>':'<span class="badge badge-read">认读</span>'; }
/* Example with the target word/form highlighted. w.form lists the exact
   token(s) as they appear in w.ex (e.g. ["bin"] for sein, ["rufe","an"]
   for anrufen) so a beginner can see where the word is in the sentence. */
function exampleHTML(w){
  var forms=(w.form&&w.form.length)?w.form.slice():[baseWord(w)];
  var parts=String(w.ex).split(/([A-Za-zÄÖÜäöüßé]+(?:-[A-Za-zÄÖÜäöüßé]+)*)/);
  var out="", fi=0;
  parts.forEach(function(p){
    if(fi<forms.length && p===forms[fi]){ out+='<mark class="ex-form">'+esc(p)+'</mark>'; fi++; }
    else out+=esc(p);
  });
  return out;
}
function formNoteHTML(w){
  var html="";
  if(w.formNote) html+='<div class="form-note">'+esc(w.formNote)+'</div>';
  if(w.conj) html+='<div class="form-note conj"><b>变位：</b>'+esc(w.conj)+'</div>';
  return html;
}
function statusBadge(id){
  var s=peek(id); if(!s||!s.seen) return "";
  if(s.mastered) return '<span class="badge badge-ok">已掌握</span>';
  if(srsIsDue(s,todayStr())) return '<span class="badge badge-due">待复习</span>';
  return '<span class="badge badge-read">学习中 · '+esc(s.due||"")+'复习</span>';
}
var CAT_ICON={"个人家庭":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z","日常动词":"M13 2 4 14h6l-1 8 9-12h-6z","住房":"M3 11 12 3l9 8 M5 10v10h14V10","食物饮料":"M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3 M6 3v18 M20 15V2a5 5 0 0 0-3 5v6h3zm0 0v7","购物金钱":"M6 7h15l-1.5 9h-12z M6 7L5 3H2 M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z","出行交通":"M5 17h14 M6 17l1.5-6h9L18 17 M7 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M17 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z","时间日期":"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2","工作学习":"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z M4 19a2 2 0 0 1 2-2h13","健康身体":"M12 21C7 16.5 3 13 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 13 17 16.5 12 21z","天气自然":"M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M4.5 4.5l1.5 1.5 M18 18l1.5 1.5 M19.5 4.5 18 6 M6 18l-1.5 1.5","办事服务":"M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M9 14h6 M9 17h6","休闲娱乐":"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M10 8l6 4-6 4z","语法小词":"M4 7h16 M4 12h10 M4 17h13","形容描述":"M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.7 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z","其他日常":"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 8h.01 M12 11v5"};
function catIcon(cat){ return '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#8F5A06" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="'+(CAT_ICON[cat]||CAT_ICON["其他日常"])+'"/></svg>'; }

/* ---------- derived lists ---------- */
function dueWords(){
  var t=todayStr();
  return WORDS.filter(function(w){return srsIsDue(peek(w.id),t);})
    .sort(function(a,b){ var sa=peek(a.id),sb=peek(b.id);
      if(sa.due!==sb.due) return sa.due<sb.due?-1:1; return b.act-a.act; });
}
function newWords(n){ return WORDS.filter(function(w){return !isSeen(w.id);}).slice(0,n); }
function counts(){
  var seen=0,mastered=0,must=0;
  WORDS.forEach(function(w){ if(isSeen(w.id))seen++; if(isMastered(w.id))mastered++; if(w.act)must++; });
  return {total:WORDS.length,seen:seen,mastered:mastered,must:must,unseen:WORDS.length-seen};
}

/* ---------- views ---------- */
var view="home";
var browse={q:"",filter:"all",letter:""};
function setTab(t){
  if(view==="story"&&t!=="story"&&typeof stopStoryAudio==="function") stopStoryAudio();
  rememberScroll();
  view=t;
  document.querySelectorAll(".tab").forEach(function(b){b.classList.toggle("active",b.dataset.tab===t);});
  render();
}
document.querySelectorAll(".tab").forEach(function(b){ b.onclick=function(){ setTab(b.dataset.tab); }; });
var scrollMemory={};
function render(keepScroll){
  if(document.body) document.body.classList.toggle("in-session",view==="session"||view==="story");
  $("streakBadge").textContent = streakCount()>0 ? ("连续学习 "+streakCount()+" 天") : "";
  if(view==="home") renderHome();
  else if(view==="words") renderWords();
  else if(view==="groups") renderGroups();
  else if(view==="stats") renderStats();
  else if(view==="session") renderSession();
  else if(view==="stories") renderStories();
  else if(view==="story") renderStory();
  window.scrollTo(0,keepScroll?(scrollMemory[view]||0):0);
}
function rememberScroll(){ scrollMemory[view]=window.scrollY||0; }
function footerHTML(){
  return '<div class="footer">词表来源：歌德学院 Goethe-Institut 官方《Goethe-Zertifikat A1: Start Deutsch 1》Wortliste（约650词，约一半需主动会用）<br>'
    +'<a href="https://www.goethe.de/pro/relaunch/prf/sv/A1_SD1_Wortliste_02.pdf" target="_blank" rel="noopener">查看官方PDF</a> · 例句与中文为本站自写<br>'
    +'联系： · 进度保存在本机浏览器，免登录</div>';
}
function renderHome(){
  var c=counts(), due=dueWords(), t=todayStr();
  var doneToday=!!state.doneDays[t];
  var nextNew=newWords(NEW_PER_DAY);
  var pct=c.total?Math.round(c.seen/c.total*100):0;
  var sess=state.session;
  var btnLabel, btnAction="startSession(false)";
  if(sess && sess.queue && sess.pos<sess.queue.length){ btnLabel="继续今天的学习（还剩 "+(sess.queue.length-sess.pos)+" 步）"; btnAction="resumeSession()"; }
  else if(due.length===0 && nextNew.length===0){ btnLabel="全部学完，明天到期词会自动回来"; btnAction="toast('今天没有到期的词，明天再来')"; }
  else if(doneToday){ btnLabel="今天已完成 · 再学一组（复习"+Math.min(due.length,REVIEW_CAP)+" + 新词"+nextNew.length+"）"; }
  else { btnLabel="开始今日学习：复习 "+Math.min(due.length,REVIEW_CAP)+" + 新词 "+nextNew.length; }
  var nextDay=0;
  for(var nd=1; nd<=META.days; nd++){
    var ndw=WORDS.filter(function(w){return w.day===nd;});
    if(ndw.some(function(w){return !isSeen(w.id);})){ nextDay=nd; break; }
  }
  var daysHTML="";
  for(var d=1; d<=META.days; d++){
    (function(d){
      var dayWords=WORDS.filter(function(w){return w.day===d;});
      var seen=dayWords.filter(function(w){return isSeen(w.id);}).length;
      var isNext=(d===nextDay);
      var cls=seen===dayWords.length&&dayWords.length?"done":(isNext?"today":(seen>0?"part":""));
      daysHTML+='<button class="day '+cls+'" onclick="openDay('+d+')"><b>第'+d+'天'+(cls==="done"?" ✓":"")+'</b><small>'+(isNext?"今天学这个 · ":"")+seen+'/'+dayWords.length+' 词</small></button>';
    })(d);
  }
  var ringC=2*Math.PI*52, ringOff=(ringC*(1-pct/100)).toFixed(1);
  $("app").innerHTML =
    '<section class="hero"><div class="hero-top">'
    +'<div class="ring" role="img" aria-label="总进度 '+pct+'%，已学 '+c.seen+' / '+c.total+' 词">'
    +'<svg viewBox="0 0 118 118"><circle class="ring-bg" cx="59" cy="59" r="52"/>'
    +'<circle class="ring-fg" cx="59" cy="59" r="52" stroke-dasharray="'+ringC.toFixed(1)+'" stroke-dashoffset="'+ringOff+'"/></svg>'
    +'<div class="ring-num"><b>'+pct+'%</b><span>已学 '+c.seen+'/'+c.total+'</span></div></div>'
    +'<div><h1>每天20个新词，'+META.days+'天学完歌德A1</h1>'
    +'<p>先回忆、再看答案；错词连对3次才放行；到期的词自动回来。</p></div></div>'
    +'<div class="bigstats"><div><b>'+Math.min(due.length,REVIEW_CAP)+'</b><span>今日待复习'+(due.length>REVIEW_CAP?'（另'+(due.length-REVIEW_CAP)+'顺延）':'')+'</span></div>'
    +'<div><b>'+c.mastered+'</b><span>已掌握</span></div>'
    +'<div><b>'+streakCount()+' 天</b><span>连续学习'+(doneToday?' · 今天已打卡':'')+'</span></div></div>'
    +'<button class="btn btn-amber" onclick="'+btnAction+'">'+esc(btnLabel)+'</button>'
    +cartoonBtnHTML(nextDay)
    +'<div class="legend"><span><i class="dot" style="background:var(--der)"></i>der 阳性</span><span><i class="dot" style="background:var(--die)"></i>die 阴性</span><span><i class="dot" style="background:var(--das)"></i>das 中性</span><span>名词连冠词一起记 · 必会词 '+c.must+' 个</span></div>'
    +'</section>'
    +'<section class="card"><h2>学习计划（每天20词）</h2><div class="days">'+daysHTML+'</div>'
    +'<p style="color:var(--muted);font-size:13px">点任意一天可以先看这天的词。正式学习请点上面的大按钮：先复习到期的，再学新词。</p></section>'
    + howHTML()
    + footerHTML();
}
function howHTML(){
  return '<section class="card"><h2>怎么学最有效（每天约10–15分钟）</h2>'
  +'<p><b>1. 先回忆，再看答案。</b>看到德语先在心里说出中文，看到中文先想德语，想不出来再看——这个“想”的动作就是记忆。</p>'
  +'<p><b>2. 错词当天重做。</b>答错的词会在今天反复出现，直到连对3次才放行；明天它还会回来复习。</p>'
  +'<p><b>3. 按到期复习，别提前刷完。</b>答对的词隔1天→3天→7天→14天→30天回来，正好赶在快忘的时候。提前刷不算数，隔天答对才算掌握。</p>'
  +'<p><b>4. 大声跟读。</b>每个新词点发音，跟读3遍；嘴巴记住的，耳朵和眼睛也记得住。</p>'
  +'<p><b>5. 名词带冠词。</b>der 蓝、die 红、das 绿，颜色帮你记住性别。</p></section>';
}
function openDay(d){
  rememberScroll();
  var dayWords=WORDS.filter(function(w){return w.day===d;});
  var html='<button class="quit" onclick="render(true)">← 返回</button>'
    +'<section class="card"><h2>第'+d+'天 · '+dayWords.length+'词</h2>'
    +'<p style="color:var(--muted);font-size:13px">先看一遍没关系，正式记的时候系统会先考你再给答案。</p></section>';
  dayWords.forEach(function(w){ html+=wordRowHTML(w); });
  $("app").innerHTML=html+footerHTML();
  window.scrollTo(0,0);
}
function wordRowHTML(w){
  return '<div class="wordrow" onclick="openWord('+w.id+')"><div class="grow">'
    +'<div class="w">'+wordHTML(w)+' '+badgeHTML(w)+' '+statusBadge(w.id)+'</div>'
    +'<div class="z">'+esc(w.zh)+' · '+esc(w.pos)+' · '+esc(w.cat)+' · 第'+w.day+'天</div></div>'
    +spkBtn(w.w)+'</div>';
}
function openWord(id){
  rememberScroll();
  var w=WORDS[id];
  $("app").innerHTML='<button class="quit" onclick="render(true)">← 返回</button>'
    +'<div style="height:12px"></div>'+teachCardHTML(w,true)
    +'<div class="row2"><button class="know" onclick="markKnown('+id+',true)">已会</button>'
    +'<button class="dont" onclick="markKnown('+id+',false)">还不会（加入复习）</button></div>'
    +footerHTML();
  window.scrollTo(0,0);
}
function markKnown(id,know){
  var s=ws(id), t=todayStr();
  if(know){
    s.known=true;
    if(!s.seen){ s.seen=true; s.box=Math.max(s.box||0,1); s.interval=1; s.due=srsAddDays(t,1); }
    /* already seen: leave the SRS schedule alone, do not pull mastered
       words back to tomorrow */
  } else {
    s.known=false; s.seen=true; s.box=1; s.interval=1; s.due=t; s.mastered=false;
  }
  save(); toast(know?"记下了，到期会回来确认一次":"好，今天/明天会重点复习它");
  openWord(id); /* stay on the detail page, badge updates in place */
}
function foldSearch(x){
  return String(x||"").toLowerCase().replace(/ä/g,"a").replace(/ö/g,"o")
    .replace(/ü/g,"u").replace(/ß/g,"ss").replace(/é/g,"e");
}
function firstLetter(w){
  var b=baseWord(w).replace(/^[^A-Za-zÄÖÜäöüß]+/,"");
  return foldSearch(b).charAt(0).toUpperCase();
}
function renderWords(){
  var filters=[["all","全部"],["must","必会"],["due","待复习"],["unknown","还不会"],["known","已会/掌握"],["unseen","没学过"]];
  var letters={}; WORDS.forEach(function(w){letters[firstLetter(w)]=1;});
  var alphaList=[""].concat(Object.keys(letters).sort());
  var html='<input class="search" id="q" type="search" placeholder="搜德语或中文，如 Wasser / 水（不用打变音）" value="'+esc(browse.q)+'" oninput="browse.q=this.value;renderWordList()">'
    +'<div class="chips" style="margin-top:12px">'+filters.map(function(f){
        return '<button class="chip'+(browse.filter===f[0]?" on":"")+'" onclick="browse.filter=\''+f[0]+'\';renderWords()">'+f[1]+'</button>';
      }).join("")+'</div>'
    +'<div class="alpha">'+alphaList.map(function(L){
        return '<button class="'+(browse.letter===L?"on":"")+'" onclick="browse.letter=\''+L+'\';renderWords()">'+(L||"全部")+'</button>';
      }).join("")+'</div>'
    +'<div id="wordList"></div>'+footerHTML();
  $("app").innerHTML=html;
  renderWordList();
}
function renderWordList(){
  var q=browse.q.trim().toLowerCase(), t=todayStr();
  var fq=foldSearch(q);
  var list=WORDS.filter(function(w){
    if(browse.letter && firstLetter(w)!==browse.letter) return false;
    if(browse.filter==="must"&&!w.act) return false;
    if(browse.filter==="due"&&!srsIsDue(peek(w.id),t)) return false;
    if(browse.filter==="unknown"){ var s=peek(w.id); if(!s||s.known!==false||!s.seen) return false; }
    if(browse.filter==="known"){ var s2=peek(w.id); if(!s2||!(s2.known||s2.mastered)) return false; }
    if(browse.filter==="unseen"&&isSeen(w.id)) return false;
    if(q && foldSearch(w.w).indexOf(fq)<0 && w.zh.indexOf(q)<0) return false;
    return true;
  });
  var sorted=list.slice().sort(function(a,b){
    return baseWord(a).replace(/^[^A-Za-zÄÖÜäöüß]+/,"")
      .localeCompare(baseWord(b).replace(/^[^A-Za-zÄÖÜäöüß]+/,""),"de");});
  $("wordList").innerHTML='<p style="color:var(--muted);font-size:13px;margin:12px 2px 2px">共 '+sorted.length+' 词（按字母顺序）</p>'
    +(sorted.length?sorted.map(wordRowHTML).join(""):'<section class="card"><p>没有符合的词，换个筛选试试。</p></section>');
}
function renderGroups(){
  var html='<section class="hero"><h1>13组词组</h1><p>数字、星期、月份、颜色这些成组记，不算在650词里。点喇叭听发音。</p></section>';
  GROUPS.forEach(function(g){
    html+='<section class="card"><h2>'+esc(g.title)+'</h2>';
    if(g.note) html+='<p style="color:var(--muted);font-size:13px;margin-top:-4px">'+esc(g.note)+'</p>';
    g.items.forEach(function(it){
      html+='<div class="group-item tappable" onclick="speak(this.dataset.t,this.querySelector(\'.spk\'))" data-t="'+esc(it[0])+'"><div class="grow"><div class="de">'+esc(it[0])+'</div><div class="zh">'+esc(it[1])+'</div></div>'
        +'<button class="slow-btn" aria-label="慢速发音" onclick="event.stopPropagation();speak(this.parentNode.dataset.t,this,true)">慢</button>'+spkBtn(it[0])+'</div>';
    });
    html+='</section>';
  });
  $("app").innerHTML=html+footerHTML();
}
function renderStats(){
  var c=counts(), t=todayStr();
  var retention=state.stats.total?Math.round(state.stats.correct/state.stats.total*100):0;
  var learning=c.seen-c.mastered;
  var due7=[], maxDue=1;
  for(var i=0;i<7;i++){
    var d=srsAddDays(t,i);
    var n=WORDS.filter(function(w){var s=peek(w.id);return s&&s.seen&&s.due&&(i===0?s.due<=d:s.due===d);}).length;
    due7.push({d:d,n:n}); if(n>maxDue)maxDue=n;
  }
  var weekDays=["日","一","二","三","四","五","六"];
  var bars=due7.map(function(x,i){
    var dt=new Date(x.d+"T12:00:00");
    var label=i===0?"今天":(i===1?"明天":"周"+weekDays[dt.getDay()]);
    return '<div><b style="color:var(--navy)">'+x.n+'</b><i style="height:'+Math.max(4,Math.round(x.n/maxDue*62))+'px"></i>'+label+'</div>';
  }).join("");
  var doneList=Object.keys(state.doneDays).sort().reverse().slice(0,14).map(function(d){
    var x=state.doneDays[d];
    return '<div class="group-item"><div class="grow"><div class="de">'+d+'</div><div class="zh">新词 '+x.newCount+' · 复习 '+x.reviewCount+'</div></div><span class="badge badge-ok">完成</span></div>';
  }).join("");
  $("app").innerHTML=
    '<section class="hero"><h1>我的进度</h1><p>掌握 = 隔天多次答对，不是一次点对。慢慢来，每天都来最重要。</p></section>'
    +'<div style="height:14px"></div><div class="stat-grid">'
    +'<div class="stat"><b>'+c.unseen+'</b><span>还没学</span></div>'
    +'<div class="stat"><b>'+learning+'</b><span>学习中</span></div>'
    +'<div class="stat"><b>'+c.mastered+'</b><span>已掌握</span></div>'
    +'<div class="stat"><b>'+streakCount()+' 天</b><span>连续学习</span></div>'
    +'<div class="stat"><b>'+(state.stats.total?retention+"%":"—")+'</b><span>回忆正确率（'+state.stats.correct+'/'+state.stats.total+'）</span></div>'
    +'<div class="stat"><b>'+dueWords().length+'</b><span>今日待复习</span></div></div>'
    +'<section class="card"><h2>未来7天到期复习</h2><div class="due7">'+bars+'</div>'
    +'<p style="color:var(--muted);font-size:13px">柱子是那天要回来的词数。每天按时复习，就不会堆积。</p></section>'
    +'<section class="card"><h2>打卡记录</h2>'+(doneList||'<p>还没有完成过一次学习，今天开始第一天。</p>')+'</section>'
    +howHTML()+footerHTML();
}


/* ---------- 单词动画舞台 ----------
   w.anim={t:模板,a:演员,b:道具,c:点缀}（data/anim.json，gen_anim.py 分配）。
   场景把意思演出来；点舞台重播；题目里不出现（防泄题，同配图规则）。 */
function stageHTML(anim,cls,label,aria){
  if(!anim||!anim.t) return "";
  return '<div class="stage st-'+esc(anim.t)+' play'+(cls?" "+cls:"")+'" role="img" aria-label="动画：'+esc(aria||"")+'" title="点一下重播动画" onclick="replayStage(this)">'
    +'<span class="st-replay" aria-hidden="true">↻</span>'
    +(label?'<span class="st-label">'+esc(label)+'</span>':"")
    +'<span class="st-actor" aria-hidden="true">'+esc(anim.a||"🧑‍🍳")+'</span>'
    +(anim.b?'<span class="st-prop" aria-hidden="true">'+esc(anim.b)+'</span>':"")
    +(anim.c?'<span class="st-extra" aria-hidden="true">'+esc(anim.c)+'</span>':"")
    +'</div>';
}
function wordStageHTML(w,cls){
  var label=(w.anim&&w.anim.t==="letter-assemble")?baseWord(w):"";
  return stageHTML(w.anim,cls,label,w.zh);
}
function replayStage(el){
  el.classList.remove("play");
  void el.offsetWidth; /* restart CSS animations */
  el.classList.add("play");
}

/* ---------- teach card ---------- */
var shadowCount={};
function shadowKey(id){ return todayStr()+":"+id; }
function teachCardHTML(w,standalone){
  var n=shadowCount[shadowKey(w.id)]||0;
  var wlen=baseWord(w).length;
  var art=articleOf(w);
  var artChip=art?'<span class="art-chip art-chip-'+art+'">'+art+' '+({der:"阳性",die:"阴性",das:"中性"}[art])+'</span>':'';
  return '<section class="flash"><div class="cat">'+catIcon(w.cat)+' '+esc(w.cat)+' · 第'+w.day+'天 '+artChip+' '+badgeHTML(w)+' '+statusBadge(w.id)+'</div>'
    +wordStageHTML(w)
    +'<div class="word'+(wlen>14?" word-long":(wlen>10?" word-mid":""))+'">'+wordHTML(w)+'</div>'
    +(w.pl?'<div class="plural">复数：'+esc(w.pl)+'</div>':'')
    +'<div class="zh">'+esc(w.zh)+'</div><div class="pos">'+esc(w.pos)+'</div>'
    +(w.hook?'<div class="hook"><b>记忆钩子：</b>'+esc(w.hook)+'</div>':'')
    +'<div class="example"><div class="de">'+exampleHTML(w)+'</div><div class="zh2">'+esc(w.exZh)+'</div>'+formNoteHTML(w)+'</div>'
    +'<div class="audio-row">'+audioBtn("听单词",w.w)+audioBtn("慢速",w.w,true)+audioBtn("听例句",w.ex)+'</div>'
    +'<div class="shadow">跟读：<b id="shadow-'+w.id+'">'+n+'</b> / 3 遍 '
    +'<button class="audio-btn" onclick="shadowTap('+w.id+',this)">'+SPK+'听一遍，跟读一遍</button></div>'
    +'</section>';
}
function shadowTap(id,btn){
  var k=shadowKey(id);
  shadowCount[k]=(shadowCount[k]||0)+1;
  var el=$("shadow-"+id); if(el) el.textContent=Math.min(3,shadowCount[k]);
  speak(WORDS[id].w,btn,true);
  if(shadowCount[k]===3) toast("跟读3遍完成，这个词嘴巴记住了");
}

/* ---------- session engine ----------
   Queue items: {id, kind:"teach"|"q", qtype, isNew, redo}
   Wrong -> re-queued later until 3 consecutive correct in this session.
   New word correct first time -> one more recall later, different type.
   SRS interval updates only on the word's first test of the day. */
var Q_TYPES=["de2zh","zh2de","listen","cloze","spell"];
function pickQType(w,seed,exclude){
  var pool=["de2zh","zh2de","listen"];
  if(clozeText(w)) pool.push("cloze");
  if(w.act) pool.push("spell");
  pool=pool.filter(function(x){return x!==exclude;});
  return pool[Math.abs(seed)%pool.length];
}
/* Cloze blanks the ACTUAL form in the sentence (bin, lerne, andere…),
   never a conjugated slot with infinitive options. Single-token forms
   only; separable two-part forms (rufe … an) are not cloze material. */
function clozeForm(w){
  if(!w.form||w.form.length!==1) return null;
  var f=w.form[0];
  if(!/^[A-Za-zÄÖÜäöüßé]+$/.test(f)) return null;
  if(w.ex.split(/[^A-Za-zÄÖÜäöüßé]+/).indexOf(f)<0) return null;
  return f;
}
function clozeText(w){
  var f=clozeForm(w);
  if(!f) return null;
  var parts=w.ex.split(/([A-Za-zÄÖÜäöüßé]+(?:-[A-Za-zÄÖÜäöüßé]+)*)/);
  var done=false;
  return parts.map(function(p){
    if(!done&&p===f){ done=true; return "＿＿＿＿"; }
    return p;
  }).join("");
}
function clozeDistractors(w){
  var target=clozeForm(w);
  var ok=function(x){
    if(x.id===w.id||ambiguousWith(w,x)) return false;
    var f=clozeForm(x);
    return f && f.toLowerCase()!==target.toLowerCase();
  };
  var pool=shuffle(WORDS.filter(function(x){return ok(x)&&x.pos===w.pos;}))
    .concat(shuffle(WORDS.filter(function(x){return ok(x)&&x.pos!==w.pos;})));
  var out=[],seen={}; seen[target.toLowerCase()]=1;
  for(var i=0;i<pool.length&&out.length<3;i++){
    var f=clozeForm(pool[i]).toLowerCase();
    if(!seen[f]){ seen[f]=1; out.push(pool[i]); }
  }
  return out;
}
function buildSession(){
  var due=dueWords().slice(0,REVIEW_CAP);
  var fresh=newWords(NEW_PER_DAY);
  var queue=[];
  /* reviews first, shuffled, mixed question types */
  shuffle(due).forEach(function(w,i){
    queue.push({id:w.id,kind:"q",qtype:pickQType(w,i*7+w.id),isNew:false,redo:false});
  });
  /* new words in theme chunks of 5: teach 5, then test those 5 interleaved */
  for(var i=0;i<fresh.length;i+=5){
    var chunk=fresh.slice(i,i+5);
    chunk.forEach(function(w){ queue.push({id:w.id,kind:"teach",isNew:true}); });
    shuffle(chunk).forEach(function(w,j){
      queue.push({id:w.id,kind:"q",qtype:pickQType(w,j*3+w.id),isNew:true,redo:false});
    });
  }
  return {date:todayStr(),queue:queue,pos:0,newIds:fresh.map(function(w){return w.id;}),
          reviewIds:due.map(function(w){return w.id;}),
          sessionStreak:{},tested:{},wrongIds:[],correctCount:0,totalCount:0,finished:false,
          goal:queue.length,doneUnits:0,answered:null};
}
function startSession(){
  if(state.session && state.session.queue && state.session.pos<state.session.queue.length
     && state.session.date===todayStr()){ resumeSession(); return; }
  var s=buildSession();
  if(s.queue.length===0){ toast("没有到期的词，新词也学完了"); return; }
  state.session=s; save();
  view="session"; render();
}
function resumeSession(){ view="session"; render(); }
function quitSession(){ save(); setTab("home"); }
function sessionGoal(s){
  if(!s.goal){ s.goal=s.queue.length; s.doneUnits=s.pos; }
  return s.goal;
}
function sessionProgressHTML(s){
  var goal=sessionGoal(s);
  var done=Math.min(s.doneUnits||0,goal);
  var pct=goal?Math.round(done/goal*100):100;
  var left=Math.max(0,s.queue.length-s.pos);
  return '<div class="session-head"><button class="quit" onclick="quitSession()" aria-label="退出并保存进度">退出</button>'
    +'<div class="bar light"><i style="width:'+pct+'%"></i></div>'
    +'<span>'+pct+'% · 还剩'+left+'步</span></div>';
}
function renderSession(){
  var s=state.session;
  if(!s||!s.queue){ setTab("home"); return; }
  if(s.pos>=s.queue.length){ finishSession(); return; }
  var item=s.queue[s.pos], w=WORDS[item.id];
  var head=sessionProgressHTML(s);
  if(item.kind==="teach"){
    $("app").innerHTML=head
      +'<p class="qprompt">新词 '+(s.newIds.indexOf(w.id)+1)+' / '+s.newIds.length+' · 先听、跟读、看钩子，待会儿考你</p><div style="height:10px"></div>'
      +teachCardHTML(w)
      +'<div class="action-bar"><button class="btn btn-amber" onclick="nextItem()">记住了，下一个</button></div>';
    speak(w.w,null,false,{silent:true});
    return;
  }
  renderQuestion(s,item,w,head);
}
var advancing=false;
function nextItem(){
  if(advancing) return; advancing=true;
  var s=state.session;
  var item=s.queue[s.pos];
  if(item&&item.kind==="teach") s.doneUnits=(s.doneUnits||0)+1;
  s.answered=null; s.pos++; save();
  renderSession();
  setTimeout(function(){advancing=false;},250);
}
function meaningSegs(zh){
  return String(zh||"").split(/[；;、/]/).map(function(x){
    return x.replace(/[（(].*?[)）]/g,"").trim();}).filter(Boolean);
}
function ambiguousWith(w,x){
  if(baseWord(x).toLowerCase()===baseWord(w).toLowerCase()) return true;
  var a=meaningSegs(w.zh), b=meaningSegs(x.zh);
  return a.some(function(m){return b.indexOf(m)>=0;});
}
function distractors(w,field){
  var ok=function(x){return x.id!==w.id&&!ambiguousWith(w,x);};
  var sameCat=WORDS.filter(function(x){return ok(x)&&x.cat===w.cat;});
  var samePos=WORDS.filter(function(x){return ok(x)&&x.pos===w.pos&&x.cat!==w.cat;});
  var rest=WORDS.filter(ok);
  var pool=shuffle(sameCat).concat(shuffle(samePos),shuffle(rest));
  var out=[],seen={}; seen[w[field]]=1;
  for(var i=0;i<pool.length&&out.length<3;i++){
    var v=pool[i][field];
    if(!seen[v]){ seen[v]=1; out.push(pool[i]); }
  }
  return out;
}
var currentOpts=[];
/* Every headword must be typeable: nouns with/without article, (sich) verbs,
   gern(e), ander-, der/die Bekannte, die Hausfrau / der Hausmann, wie viel… */
function spellPrimary(w){
  var b=baseWord(w);
  b=b.replace(/^\(sich\)\s*/,"").replace(/\((.)\)/g,"$1");
  if(b.indexOf(" / ")>=0) b=b.split(" / ")[0].replace(/^(der|die|das)\s+/,"");
  b=b.replace(/^(der|die|das)\/(der|die|das)\s+/,"");
  if(/-$/.test(b)) b=b.slice(0,-1)+(b==="Lieblings-"?"":"e");
  if(b==="der, die, das") b="der die das";
  return b;
}
function spellForms(w){
  var forms={}, base=baseWord(w);
  function add(x){ if(x) forms[normSpell(x)]=1; }
  add(base); add(w.w); add(spellPrimary(w));
  base.split(" / ").forEach(function(part){
    add(part); add(part.replace(/^(der|die|das)\s+/,""));
  });
  add(base.replace(/^\(sich\)\s*/,"sich "));
  add(base.replace(/^\(sich\)\s*/,""));
  add(base.replace(/\((.)\)/g,"$1")); add(base.replace(/\(.\)/g,""));
  if(/-$/.test(base)){ add(base.slice(0,-1)); add(base.slice(0,-1)+"e"); }
  if(base==="der, die, das"){ add("der die das"); add("der,die,das"); }
  return Object.keys(forms);
}
function spellCorrect(w,val){
  if(!val||!val.trim()) return false;
  /* Sie (您) vs sie (她/他们): case is the meaning, require it */
  if(baseWord(w)==="Sie") return val.trim()==="Sie";
  if(baseWord(w)==="sie"&&val.trim()==="Sie") return false;
  return spellForms(w).indexOf(normSpell(val))>=0;
}
var spellShift=false, spellHint=0;
function kbHTML(){
  var rows=["qwertzuiopü","asdfghjklöä"];
  var html='<div class="kb-wrap" id="kbWrap">'
    +'<button class="btn btn-amber kb-check" id="spellCheck" disabled onclick="answerSpell()">检查</button>'
    +'<div class="kb" role="group" aria-label="德语键盘">';
  rows.forEach(function(row){
    html+='<div class="kb-row">'+row.split("").map(function(k){
      var label=spellShift?k.toUpperCase():k;
      return '<button type="button" class="kb-key" aria-label="'+label+'" onpointerdown="event.preventDefault();keyTap(\''+k+'\')">'+label+'</button>';
    }).join("")+'</div>';
  });
  html+='<div class="kb-row">'
    +'<button type="button" class="kb-key kb-wide'+(spellShift?" kb-on":"")+'" aria-label="大写" onpointerdown="event.preventDefault();toggleShift()">⇧</button>'
    +"yxcvbnm".split("").map(function(k){
      var label=spellShift?k.toUpperCase():k;
      return '<button type="button" class="kb-key" aria-label="'+label+'" onpointerdown="event.preventDefault();keyTap(\''+k+'\')">'+label+'</button>';
    }).join("")
    +'<button type="button" class="kb-key" aria-label="ß" onpointerdown="event.preventDefault();keyTap(\'ß\')">ß</button>'
    +'<button type="button" class="kb-key kb-wide" aria-label="退格" onpointerdown="event.preventDefault();keyBackspace()">⌫</button></div>'
    +'<div class="kb-row"><button type="button" class="kb-key kb-wide" aria-label="连字符" onpointerdown="event.preventDefault();keyTap(\'-\')">-</button>'
    +'<button type="button" class="kb-key kb-space" aria-label="空格" onpointerdown="event.preventDefault();keyTap(\' \')">空格</button>'
    +'<button type="button" class="kb-key kb-wide" aria-label="清空" onpointerdown="event.preventDefault();keyClear()">清空</button></div>'
    +'</div></div><div class="kb-spacer"></div>';
  return html;
}
function spellSlotsHTML(w){
  var primary=spellPrimary(w), out=[];
  for(var i=0;i<primary.length;i++){
    var ch=primary[i];
    if(ch===" "||ch==="-") out.push(ch);
    else out.push(i<spellHint?ch:"_");
  }
  return out.join(" ");
}
function syncSpellUI(){
  var el=$("spellIn"); if(!el) return;
  var s=state.session, w=WORDS[s.queue[s.pos].id];
  if(articleOf(w)&&el.value) el.value=el.value.charAt(0).toUpperCase()+el.value.slice(1);
  var btn=$("spellCheck"); if(btn) btn.disabled=!el.value.trim();
  var slots=$("spellSlots"); if(slots) slots.textContent=spellSlotsHTML(w);
}
function keyTap(k){
  var el=$("spellIn"); if(!el||el.disabled) return;
  var ch=spellShift?k.toUpperCase():k;
  el.value+=ch;
  if(spellShift){ spellShift=false; refreshKb(); }
  syncSpellUI();
}
function keyBackspace(){
  var el=$("spellIn"); if(!el||el.disabled) return;
  el.value=el.value.slice(0,-1); syncSpellUI();
}
function keyClear(){
  var el=$("spellIn"); if(!el||el.disabled) return;
  el.value=""; syncSpellUI();
}
function toggleShift(){ spellShift=!spellShift; refreshKb(); }
function refreshKb(){
  var wrap=$("kbWrap"); if(!wrap) return;
  var val=$("spellIn")?$("spellIn").value:"";
  var tmp=document.createElement("div"); tmp.innerHTML=kbHTML();
  wrap.parentNode.replaceChild(tmp.firstChild,wrap);
  var el=$("spellIn"); if(el&&el.value!==val) el.value=val;
  syncSpellUI();
}
function spellHintTap(){
  var s=state.session, w=WORDS[s.queue[s.pos].id];
  var primary=spellPrimary(w);
  if(spellHint<primary.length-1) spellHint++;
  syncSpellUI();
  toast(spellHint>=primary.length-1?"就差最后一个字母了":"提示：看横线上的字母");
}
function renderQuestion(s,item,w,head){
  var type=item.qtype, html=head;
  var redoNote=item.redo?'<p class="qprompt" style="color:var(--bad);font-weight:700">错词重做：连对 '+(s.sessionStreak[w.id]||0)+' / 3 次才放行</p>':'';
  if(type==="spell"){
    spellHint=0;
    var primary=spellPrimary(w);
    spellShift=/^[A-ZÄÖÜ]/.test(primary); /* nouns / Sie start capital */
    var note=articleOf(w)?"名词首字母大写，冠词已给、不用打（打了也算对）"
      :(primary==="Sie"?"注意：Sie 的 S 要大写（您），小写 sie 是她/他们"
      :(primary.indexOf(" ")>=0?"这是两个词，中间打空格"
      :(primary.indexOf("-")>=0?"中间有连字符 -"
      :(primary.indexOf("é")>=0?"é 打 e 也算对":"用下面的键盘拼，也可以点输入框用手机键盘"))));
    html+=redoNote+'<p class="qprompt">拼写：听一听，这个意思用德语怎么写？</p>'
      +'<div class="qword">'+esc(w.zh)+'</div>'
      +'<div class="spell-tools">'
      +'<button class="audio-btn" onclick="speak(this.dataset.t,this)" data-t="'+esc(w.w)+'">'+SPK+'听发音</button>'
      +'<button class="audio-btn" onclick="speak(this.dataset.t,this,true)" data-t="'+esc(w.w)+'">慢速</button>'
      +'<button class="audio-btn" onclick="spellHintTap()">提示</button></div>'
      +'<div class="spell-box">'
      +(articleOf(w)?'<span class="spell-art art-'+articleOf(w)+'">'+articleOf(w)+'</span>':'')
      +'<input class="spell-input" id="spellIn" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="点键盘拼写" oninput="syncSpellUI()" onkeydown="if(event.key===\'Enter\')answerSpell()">'
      +'</div><div class="spell-slots" id="spellSlots">'+esc(spellSlotsHTML(w))+'</div>'
      +'<p class="spell-note">'+esc(note)+'</p>'
      +kbHTML()+'<div id="fb"></div>';
    $("app").innerHTML=html;
    syncSpellUI();
    speak(w.w,null,false,{silent:true});
    restoreAnswered(s,item,w);
    return;
  }
  var prompt="", qword="", field="zh";
  if(type==="de2zh"){ prompt="先回忆：这个词是什么意思？"; qword=wordHTML(w); field="zh"; }
  else if(type==="zh2de"){ prompt="先回忆：这个意思用德语怎么说？（注意冠词颜色）"; qword=esc(w.zh); field="w"; }
  else if(type==="listen"){ prompt="听发音，选意思（可以多听几遍）";
    qword='<span class="listen-btns"><button class="audio-btn listen-main" onclick="speak(this.dataset.t,this)" data-t="'+esc(w.w)+'">'+SPK+'播放发音</button>'
      +'<button class="audio-btn" onclick="speak(this.dataset.t,this,true)" data-t="'+esc(w.w)+'">慢速</button></span>'
      +'<span class="listen-note" id="listenNote">没听到就点「播放发音」</span>'; field="zh"; }
  else if(type==="cloze"){ prompt="填空：空格里是哪个词？"; qword=esc(clozeText(w)||w.ex); field="w";
    html+=redoNote+'<p class="qprompt">'+prompt+'</p><div class="qword" style="font-size:26px">'+qword+'</div>'
      +'<p class="qprompt">'+esc(w.exZh)+'</p>'; }
  if(type!=="cloze") html+=redoNote+'<p class="qprompt">'+prompt+'</p><div class="qword">'+qword+'</div>';
  var opts=shuffle([w].concat(type==="cloze"?clozeDistractors(w):distractors(w,field)));
  currentOpts=opts;
  html+='<div class="opts">'+opts.map(function(o,i){
    var label=field==="zh"?esc(o.zh):(type==="cloze"?esc(clozeForm(o)):wordHTML(o));
    return '<button class="opt" id="opt'+i+'" onclick="answerChoice('+i+')">'+label+'</button>';
  }).join("")+'</div><div id="fb"></div><div class="fb-spacer"></div>';
  $("app").innerHTML=html;
  if(type==="listen"){
    var b=document.querySelector(".listen-main");
    speak(w.w,b,false,{silent:true,onFail:function(){
      var n=$("listenNote"); if(n) n.textContent="自动播放没成功，点「播放发音」听";
    }});
  }
  restoreAnswered(s,item,w);
}
function normSpell(x){
  return String(x||"").trim().toLowerCase()
    .replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue")
    .replace(/ß/g,"ss").replace(/é/g,"e")
    .replace(/[(),.]/g," ").replace(/\s+/g," ").trim()
    .replace(/^(der|die|das)\s+(?=\S)/,"");
}
function answerSpell(){
  var s=state.session, item=s.queue[s.pos], w=WORDS[item.id];
  var el=$("spellIn"); if(!el||!el.value.trim()) return;
  var val=el.value, ok=spellCorrect(w,val);
  el.disabled=true;
  var kb=$("kbWrap"); if(kb) kb.style.display="none";
  var sp=document.querySelector(".kb-spacer"); if(sp) sp.style.display="none";
  grade(ok,w,item,{spellVal:val});
}
function answerChoice(i){
  var s=state.session, item=s.queue[s.pos], w=WORDS[item.id];
  var chosen=currentOpts[i], ok=chosen.id===w.id;
  currentOpts.forEach(function(o,j){
    var el=$("opt"+j); el.disabled=true;
    if(o.id===w.id) el.classList.add("correct");
    else if(j===i) el.classList.add("wrong");
  });
  grade(ok,w,item,{chosenId:chosen.id});
}
function grade(ok,w,item,detail){
  var s=state.session;
  if(s.answered&&s.answered.pos===s.pos) return; /* already graded (reload/double tap) */
  s.answered={pos:s.pos,ok:ok,chosenId:detail&&detail.chosenId,spellVal:detail&&detail.spellVal};
  s.totalCount++; state.stats.total++;
  if(ok){ s.correctCount++; state.stats.correct++; s.doneUnits=(s.doneUnits||0)+1; }
  /* SRS: only first test of the day moves the interval */
  if(!s.tested[w.id]){
    s.tested[w.id]=1;
    var st=ws(w.id);
    var res=srsApply(st,ok,todayStr());
    res.state.known=ok;
    state.words[w.id]=res.state;
  }
  if(ok){
    s.sessionStreak[w.id]=(s.sessionStreak[w.id]||0)+1;
    if(item.redo && s.sessionStreak[w.id]<3){
      insertLater(s,{id:w.id,kind:"q",qtype:pickQType(w,s.pos*5+w.id,item.qtype),isNew:item.isNew,redo:true},4);
    } else if(!item.redo && item.isNew && s.sessionStreak[w.id]<2){
      /* one more recall later in the session, different type, interleaved */
      s.goal=sessionGoal(s)+1;
      insertLater(s,{id:w.id,kind:"q",qtype:pickQType(w,s.pos*3+w.id,item.qtype),isNew:true,redo:false},6);
    }
  } else {
    s.sessionStreak[w.id]=0;
    if(s.wrongIds.indexOf(w.id)<0) s.wrongIds.push(w.id);
    insertLater(s,{id:w.id,kind:"q",qtype:pickQType(w,s.pos*7+w.id,item.qtype),isNew:item.isNew,redo:true},3);
  }
  save();
  showFeedback(ok,w,item,detail);
  if(ok) speak(w.w,null,false,{silent:true});
}
/* Spelling diff by edit-distance alignment (substitute / insert / delete /
   adjacent transposition), with a plain-Chinese explanation. The old LCS
   diff misdescribed e.g. sie->sein as "多写了 i". */
function spellAlign(yours,correct){
  var a=String(yours||""), b=String(correct||"");
  var n=a.length, m=b.length, dp=[], i, j;
  for(i=0;i<=n;i++){ dp.push(new Array(m+1).fill(0)); dp[i][0]=i; }
  for(j=0;j<=m;j++) dp[0][j]=j;
  for(i=1;i<=n;i++) for(j=1;j<=m;j++){
    var cost=a[i-1].toLowerCase()===b[j-1].toLowerCase()?0:1;
    dp[i][j]=Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost);
    if(i>1&&j>1&&a[i-1].toLowerCase()===b[j-2].toLowerCase()
       &&a[i-2].toLowerCase()===b[j-1].toLowerCase())
      dp[i][j]=Math.min(dp[i][j],dp[i-2][j-2]+1);
  }
  var ops=[]; i=n; j=m;
  while(i>0||j>0){
    if(i>0&&j>0&&a[i-1].toLowerCase()===b[j-1].toLowerCase()
       &&dp[i][j]===dp[i-1][j-1]){
      ops.unshift({t:"eq",a:a[i-1],b:b[j-1]}); i--; j--;
    } else if(i>1&&j>1&&a[i-1].toLowerCase()===b[j-2].toLowerCase()
       &&a[i-2].toLowerCase()===b[j-1].toLowerCase()
       &&a[i-2].toLowerCase()!==a[i-1].toLowerCase()
       &&dp[i][j]===dp[i-2][j-2]+1){
      ops.unshift({t:"swap",a:a.slice(i-2,i),b:b.slice(j-2,j)}); i-=2; j-=2;
    } else if(j>0&&dp[i][j]===dp[i][j-1]+1){
      ops.unshift({t:"ins",b:b[j-1]}); j--;
    } else if(i>0&&dp[i][j]===dp[i-1][j]+1){
      ops.unshift({t:"del",a:a[i-1]}); i--;
    } else if(i>0&&j>0){
      ops.unshift({t:"sub",a:a[i-1],b:b[j-1]}); i--; j--;
    } else break;
  }
  return ops;
}
function letterDiffHTML(yours,correct){
  /* correct spelling, with wrong/missing letters marked */
  return spellAlign(yours,correct).map(function(op){
    if(op.t==="eq") return esc(op.b);
    if(op.t==="del") return '<span class="diff-del">'+esc(op.a)+'</span>';
    return '<span class="diff-add">'+esc(op.b)+'</span>';
  }).join("");
}
function spellDiffNote(yours,correct){
  var parts=[];
  spellAlign(yours,correct).forEach(function(op){
    if(op.t==="swap") parts.push("「"+op.a+"」两个字母顺序写反了");
    else if(op.t==="sub"){
      if(op.a.toLowerCase()===op.b.toLowerCase())
        parts.push("「"+op.b+"」大小写不对");
      else parts.push("「"+op.b+"」写成了「"+op.a+"」");
    }
    else if(op.t==="ins") parts.push("少了「"+op.b+"」");
    else if(op.t==="del") parts.push("多写了「"+op.a+"」");
  });
  return parts.length?("错在："+parts.join("，")+"。"):"";
}
function showFeedback(ok,w,item,detail){
  var s=state.session, fb=$("fb"); if(!fb) return;
  var praise=["答对了","很好","记住了","就是它"][Math.abs(w.id+s.pos)%4];
  var head=ok?("<b>"+praise+"。</b>"):"<b>不对，正确答案：</b>";
  var diff="";
  if(!ok&&detail&&detail.spellVal!=null){
    var typed=detail.spellVal.replace(/^(der|die|das)\s+/i,"");
    diff='<div class="diff-line">你写的：<s>'+esc(detail.spellVal)+'</s><br>正确拼写：'
      +letterDiffHTML(typed,spellPrimary(w))
      +'<br><small>'+esc(spellDiffNote(typed,spellPrimary(w)))+'</small></div>';
  }
  if(!ok&&detail&&detail.chosenId!=null&&WORDS[detail.chosenId]){
    var c=WORDS[detail.chosenId];
    diff='<div class="diff-line">你选的是 '+wordHTML(c)+' = '+esc(c.zh)+'，别混了。</div>';
  }
  var redoNote="";
  if(!ok) redoNote='<div class="redo-note">这个词今天还会回来，直到连对3次。</div>';
  else if(item.redo&&(s.sessionStreak[w.id]||0)<3)
    redoNote='<div class="redo-note">错词连对 '+(s.sessionStreak[w.id]||0)+' / 3，再对 '+(3-(s.sessionStreak[w.id]||0))+' 次就放行。</div>';
  fb.innerHTML='<div class="fb-sheet '+(ok?"ok":"bad")+'" role="status">'
    +'<div class="fb-title">'+head+' '+wordHTML(w)+' = '+esc(w.zh)
    +(w.pl?'（复数 '+esc(w.pl)+'）':'')+'</div>'
    +diff+redoNote
    +wordStageHTML(w,"mini")
    +(w.hook?'<div><b>记忆钩子：</b>'+esc(w.hook)+'</div>':'')
    +'<div class="fb-ex">'+exampleHTML(w)+' '+esc(w.exZh)+formNoteHTML(w)+'</div>'
    +'<div class="fb-row">'+audioBtn("听单词",w.w)+audioBtn("听例句",w.ex)
    +'<button class="btn btn-amber fb-next" onclick="nextItem()">继续</button></div></div>';
}
function restoreAnswered(s,item,w){
  if(!s.answered||s.answered.pos!==s.pos) return;
  var a=s.answered;
  if(item.qtype==="spell"){
    var el=$("spellIn");
    if(el){ el.value=a.spellVal||""; el.disabled=true; }
    var kb=$("kbWrap"); if(kb) kb.style.display="none";
    var sp=document.querySelector(".kb-spacer"); if(sp) sp.style.display="none";
  } else {
    currentOpts.forEach(function(o,j){
      var el=$("opt"+j); if(!el) return; el.disabled=true;
      if(o.id===w.id) el.classList.add("correct");
      else if(o.id===a.chosenId) el.classList.add("wrong");
    });
  }
  showFeedback(a.ok,w,item,a);
}
function insertLater(s,item,gap){
  var at=Math.min(s.queue.length,s.pos+1+gap);
  /* avoid same word twice in a row (either side of the insertion point) */
  while(at<s.queue.length&&s.queue[at]&&s.queue[at].id===item.id) at++;
  if(at>0&&s.queue[at-1]&&s.queue[at-1].id===item.id&&at<s.queue.length) at++;
  s.queue.splice(at,0,item);
}
function finishSession(){
  var s=state.session;
  if(!s.finished){
    s.finished=true;
    var fd=todayStr(), prev=state.doneDays[fd]||{newCount:0,reviewCount:0};
    state.doneDays[fd]={newCount:prev.newCount+s.newIds.length,
                        reviewCount:prev.reviewCount+s.reviewIds.length};
    if(state.streakDays.indexOf(fd)<0) state.streakDays.push(fd);
    save();
  }
  var wrong=s.wrongIds.map(function(id){return WORDS[id];});
  var acc=s.totalCount?Math.round(s.correctCount/s.totalCount*100):100;
  var html='<section class="hero"><h1>今天完成</h1>'
    +'<p>新词 '+s.newIds.length+' 个 · 复习 '+s.reviewIds.length+' 个 · 答题正确率 '+acc+'%（'+s.correctCount+'/'+s.totalCount+'）<br>'
    +'连续学习 '+streakCount()+' 天。答对的词会按1→3→7→14→30天回来，错词明天先回来。</p></section>';
  if(wrong.length){
    html+='<section class="card"><h2>今天答错过的词（点喇叭再听一遍）</h2>'
      +wrong.map(wordRowHTML).join("")+'</section>';
  } else {
    html+='<section class="card"><h2>今天没有错词</h2><p>全部一次答对。明天到期复习见。</p></section>';
  }
  html+='<button class="btn btn-amber" onclick="state.session=null;save();setTab(\'home\')">回到首页</button>'
    +'<button class="btn btn-ghost" onclick="state.session=null;save();startSession()">再学一组（复习+20新词）</button>'
    +footerHTML();
  $("app").innerHTML=html;
  window.scrollTo(0,0);
}

/* ---------- 每天小动画（33集，data/stories.json） ----------
   可选入口，永不挡学习：首页按钮进今天这集，列表可重看往期。
   每幕：动画舞台 + 德语字幕（当天词高亮）+ 中文 + TTS 朗读后自动下一幕；
   TTS 失败则定时推进。看完列出今天20词 + 开始学习。 */
var STORY_LS="jack-a1-stories-v1";
function storyWatched(){
  try{ return JSON.parse(localStorage.getItem(STORY_LS))||{}; }catch(e){ return {}; }
}
function markStoryWatched(day){
  var m=storyWatched(); m[day]=todayStr();
  try{ localStorage.setItem(STORY_LS,JSON.stringify(m)); }catch(e){}
}
function storyOf(day){
  for(var i=0;i<STORIES.length;i++) if(STORIES[i].day===day) return STORIES[i];
  return null;
}
function cartoonBtnHTML(nextDay){
  var day=nextDay||META.days, ep=storyOf(day);
  if(!ep) return "";
  var seen=storyWatched()[day]?" · 看过了，可重看":"";
  return '<button class="cartoon-btn" onclick="openStory('+day+')">'
    +'<span class="cb-ico" aria-hidden="true">🎬</span>'
    +'<span><b>今天的小动画 · 第'+day+'集</b><small>《'+esc(ep.title)+'》'+ep.scenes.length+'幕 · 约1分钟，先看动画再学词'+seen+'</small></span>'
    +'<span class="cb-go">▶ 播放</span></button>'
    +'<button class="btn btn-ghost" style="margin-top:10px" onclick="setTab(\'stories\')">全部33集小动画（重看往期）</button>';
}
function renderStories(){
  var watched=storyWatched();
  var nextDay=0;
  for(var nd=1;nd<=META.days;nd++){
    if(WORDS.some(function(w){return w.day===nd&&!isSeen(w.id);})){ nextDay=nd; break; }
  }
  var html='<section class="hero"><h1>🎬 每天小动画</h1>'
    +'<p>33集，Tom 在 Berlin 的日常。每集把当天20个词演出来，带德语发音和中文字幕。看不看都不影响学习进度。</p></section>'
    +'<div style="height:14px"></div><div class="ep-grid">';
  STORIES.forEach(function(ep){
    html+='<button class="ep-btn'+(ep.day===nextDay?" today":"")+'" onclick="openStory('+ep.day+')">'
      +'<b>第'+ep.day+'集'+(ep.day===nextDay?" · 今天":"")+(watched[ep.day]?" ✓":"")+'</b>'
      +'<small>《'+esc(ep.title)+'》· '+ep.scenes.length+'幕</small></button>';
  });
  html+='</div>'+footerHTML();
  $("app").innerHTML=html;
}
var story=null; /* {day,idx,playing,timer,ended} */
function openStory(day){
  rememberScroll();
  story={day:day,idx:0,playing:true,timer:null,ended:false};
  view="story"; render();
}
function stopStoryAudio(){
  ttsGen++; /* invalidate pending TTS callbacks */
  if(ttsAudio){ try{ttsAudio.pause();}catch(e){} }
  if(story&&story.timer){ clearTimeout(story.timer); story.timer=null; }
}
function exitStory(){
  stopStoryAudio(); story=null; setTab("home");
}
function storySceneAnim(sc){
  var parts=String(sc.actors||"🧑‍🍳").trim().split(/\s+/);
  return {t:sc.t,a:parts[0]||"🧑‍🍳",b:parts[1]||"",c:parts[2]||""};
}
var IRREG_FORMS={"sein":["bin","bist","ist","sind","seid"],"haben":["habe","hast","hat","habt"],
 "können":["kann","kannst","könnt"],"müssen":["muss","musst","müsst"],
 "wollen":["will","willst","wollt"],"möchten":["möchte","möchtest","möchtet"],
 "dürfen":["darf","darfst","dürft"],"sollen":["soll","sollst","sollt"],
 "wissen":["weiß","weißt","wisst"],"mögen":["mag","magst","mögt"],
 "werden":["wird","wirst","werdet"],"essen":["isst"],"lesen":["liest"],
 "sprechen":["spricht"],"fahren":["fährt"],"laufen":["läuft"],"schlafen":["schläft"],
 "sehen":["sieht"],"geben":["gibt"],"nehmen":["nimmt"],"helfen":["hilft"],
 "treffen":["trifft"],"(sich) treffen":["trifft"]};
function storyCaptionHTML(sc){
  var stems=[];
  (sc.words||[]).forEach(function(hw){
    var base=hw.replace(/^(der|die|das)\s+/,"").replace(/^\(sich\)\s*/,"")
      .replace(/\((.)\)/g,"$1").replace(/-$/,"").toLowerCase();
    stems.push(base);
    (IRREG_FORMS[hw]||[]).forEach(function(f){ stems.push(f); });
    base.split(" ").forEach(function(p){ if(p.length>2) stems.push(p); });
  });
  var parts=String(sc.de).split(/([A-Za-zÄÖÜäöüßé]+(?:-[A-Za-zÄÖÜäöüßé]+)*)/);
  return parts.map(function(p){
    var low=p.toLowerCase();
    var hit=stems.some(function(st){
      return st&&low.length>=2&&(low===st||low.indexOf(st)===0&&st.length>=4
        ||st.indexOf(low)===0&&low.length>=4);
    });
    return hit?'<mark>'+esc(p)+'</mark>':esc(p);
  }).join("");
}
function renderStory(){
  var ep=story&&storyOf(story.day);
  if(!ep){ setTab("home"); return; }
  if(story.ended){ renderStoryEnd(ep); return; }
  var sc=ep.scenes[story.idx];
  var dots=ep.scenes.map(function(_,i){
    return '<i class="'+(i===story.idx?"on":(i<story.idx?"done":""))+'"></i>';
  }).join("");
  $("app").innerHTML=
    '<div class="session-head"><button class="quit" onclick="exitStory()">退出</button>'
    +'<span>🎬 第'+ep.day+'集《'+esc(ep.title)+'》· 第'+(story.idx+1)+' / '+ep.scenes.length+'幕</span></div>'
    +'<div style="height:12px"></div>'
    +stageHTML(storySceneAnim(sc),"story","",sc.zh)
    +'<div class="story-cap"><div class="story-de">'+storyCaptionHTML(sc)+'</div>'
    +'<div class="story-zh">'+esc(sc.zh)+'</div></div>'
    +'<div class="story-dots">'+dots+'</div>'
    +'<div class="story-ctrl">'
    +'<button onclick="storyGo(-1)"'+(story.idx===0?" disabled":"")+'>上一幕</button>'
    +'<button class="play-main" onclick="storyToggle()">'+(story.playing?"⏸ 暂停":"▶ 播放")+'</button>'
    +'<button onclick="storyGo(1)">'+(story.idx>=ep.scenes.length-1?"看完了":"下一幕")+'</button></div>'
    +'<div class="story-ctrl"><button onclick="storyReplayScene()">↻ 重听这一幕</button>'
    +'<button onclick="setTab(\'stories\')">全部剧集</button></div>';
  if(story.playing) storySpeakScene();
}
function storySpeakScene(){
  var ep=storyOf(story.day), sc=ep.scenes[story.idx];
  stopStoryAudio();
  var advanced=false;
  function advance(){
    if(advanced||!story||!story.playing) return; advanced=true;
    story.timer=setTimeout(function(){ storyGo(1); },700);
  }
  /* safety: never stall on a hung TTS request */
  story.timer=setTimeout(advance,11000);
  speak(sc.de,null,false,{silent:true,
    onEnd:function(){ clearTimeout(story.timer); advance(); },
    onFail:function(){ clearTimeout(story.timer);
      story.timer=setTimeout(advance,3800); }});
}
function storyGo(delta){
  if(!story) return;
  var ep=storyOf(story.day);
  stopStoryAudio();
  var next=story.idx+delta;
  if(next>=ep.scenes.length){
    story.ended=true; story.playing=false;
    markStoryWatched(ep.day);
    renderStory(); return;
  }
  story.idx=Math.max(0,next);
  renderStory();
}
function storyToggle(){
  if(!story) return;
  story.playing=!story.playing;
  if(!story.playing) stopStoryAudio();
  renderStory();
}
function storyReplayScene(){
  if(!story) return;
  story.playing=true;
  renderStory();
}
function renderStoryEnd(ep){
  var dayWords=WORDS.filter(function(w){return w.day===ep.day;});
  $("app").innerHTML=
    '<section class="hero"><h1>🎬 第'+ep.day+'集看完了</h1>'
    +'<p>《'+esc(ep.title)+'》里出现了今天的 '+dayWords.length+' 个词，字幕里标黄的就是。现在学它们，会记得更牢。</p>'
    +'<div class="story-words">'+dayWords.map(function(w){
        return '<span>'+wordHTML(w)+' '+esc(w.zh)+'</span>'; }).join("")+'</div></section>'
    +'<button class="btn btn-amber" onclick="story=null;startSession()">开始今天的学习</button>'
    +'<button class="btn btn-ghost" onclick="openStory('+ep.day+')">再看一遍这集</button>'
    +'<button class="btn btn-ghost" onclick="setTab(\'stories\')">全部剧集</button>'
    +footerHTML();
  window.scrollTo(0,0);
}

render();
