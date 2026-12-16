'use strict';
const $=id=>document.getElementById(id);
const activeSorts=['updated','created','title','oldest'];
const trashSorts=['deleted',...activeSorts];
const KEY='momo-memo-v1'; // Preserve v1.0's storage key.
const fresh=()=>({version:2,notes:[],folders:[],sort:'updated',trashSort:'deleted'});
let data=fresh(), activeId=null, editing=false, isNew=false, toastTimer, saveError=false;
let route='home', listView='all', homeEdit=false, noteParent='home', homeState={query:'',scroll:0}, listState={query:'',scroll:0};
try{const saved=localStorage.getItem(KEY);if(saved)data=normalize(JSON.parse(saved));}catch(e){saveError=true;}
function id(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);}
function validDate(v){const n=Number(v);return Number.isFinite(n)&&n>0&&n<8640000000000000?n:Date.now();}
function normalize(raw){
 if(!raw||!Array.isArray(raw.notes)||!Array.isArray(raw.folders))throw Error('バックアップ形式が正しくありません');
 const fs=new Set(),ns=new Set();
 const folders=raw.folders.map(f=>{if(!f||typeof f.id!=='string'||!f.id||['all','trash','unfiled','home'].includes(f.id)||fs.has(f.id)||typeof f.name!=='string'||!f.name.trim())throw Error('フォルダ形式が正しくありません');fs.add(f.id);return{id:f.id,name:f.name.trim().slice(0,80)};});
 const notes=raw.notes.map(n=>{if(!n||typeof n.id!=='string'||!n.id||ns.has(n.id)||typeof n.text!=='string')throw Error('メモ形式が正しくありません');ns.add(n.id);return{id:n.id,text:n.text,folderId:fs.has(n.folderId)?n.folderId:null,created:validDate(n.created),updated:validDate(n.updated),deletedAt:n.deletedAt?validDate(n.deletedAt):null};});
 return {version:2,folders,notes,sort:activeSorts.includes(raw.sort)?raw.sort:'updated',trashSort:trashSorts.includes(raw.trashSort)?raw.trashSort:'deleted'};
}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(data));saveError=false;return true;}catch(e){saveError=true;toast('保存できませんでした。バックアップで内容を退避してください。');return false;}}
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(cls,label,fn){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
function current(){return data.notes.find(n=>n.id===activeId);}
function title(n){return n.text.split(/\r?\n/).find(l=>l.trim())?.trim()||'無題のメモ';}
function folderName(fid){return data.folders.find(f=>f.id===fid)?.name||'フォルダなし';}
function listTitle(){return listView==='all'?'すべてのメモ':listView==='trash'?'最近削除されたメモ':listView==='unfiled'?'フォルダなし':folderName(listView);}
function icon(className){const s=el('span',className);s.setAttribute('aria-hidden','true');return s;}
function heading(text){return el('h1','bar-title',text);}
function backButton(fn){const b=button('bar-button back','',fn);b.setAttribute('aria-label','前のページへ戻る');b.append(icon('back-icon'));return b;}
function toolbar(){
 const bar=$('bar-inner');bar.replaceChildren();
 if(route==='home'){
  const settings=button('bar-button icon-only','',showSettings);settings.setAttribute('aria-label','設定・バックアップ');settings.append(el('span','menu-dots','…'));
  const edit=button('bar-button edit',homeEdit?'完了':'編集',()=>{homeEdit=!homeEdit;renderList();});
  bar.append(settings,heading('フォルダ一覧'),edit);
 }else if(route==='list'){
  let right=listView==='trash'?button('bar-button icon-only','',showTrashActions):button('bar-button','',showSort);
  if(listView==='trash'){right.setAttribute('aria-label','削除済みメモの操作');right.append(el('span','menu-dots','…'));}
  else{right=button('bar-button edit','並び替え',showSort);right.setAttribute('aria-label','並び替え');}
  bar.append(backButton(goHome),heading(listTitle()),right);
 }else{
  const n=current();
  const edit=n?.deletedAt?el('span',''):button('bar-button edit',editing?'完了':'編集',()=>editing?finishEdit():startEdit());
  bar.append(backButton(closeNote),heading(n?.deletedAt?'削除されたメモ':'メモ'),edit);
 }
}
const sortLabels={updated:'更新順',created:'作成順',title:'タイトル順',oldest:'古い順',deleted:'削除順'};
function compare(sort,a,b){return sort==='title'?title(a).localeCompare(title(b),'ja')||b.updated-a.updated:sort==='created'?b.created-a.created:sort==='oldest'?a.updated-b.updated:sort==='deleted'?b.deletedAt-a.deletedAt:b.updated-a.updated;}
function sortForView(){return listView==='trash'?data.trashSort:data.sort;}
function activeNotes(){return data.notes.filter(n=>!n.deletedAt);}
function matches(n,q){return !q||n.text.toLocaleLowerCase().includes(q);}
function noteRow(n,showFolder=false){
 const b=button('note-row','',()=>openNote(n.id));b.append(el('span','row-label',title(n)));
 if(showFolder&&n.folderId)b.append(el('span','row-folder',folderName(n.folderId)));
 if(listView==='trash'&&route==='list')b.append(el('span','row-folder',date(n.deletedAt).split(' ')[0]));
 b.append(icon('row-arrow'));return b;
}
function homeRow(label,count,action){
 const b=button('home-row','',action);b.append(el('span','row-label',label),el('span','folder-count',String(count)),icon('row-arrow'));return b;
}
function folderRow(f,notes){
 const row=el('div','folder-home-row');row.append(homeRow(f.name,notes.filter(n=>n.folderId===f.id).length,()=>openList(f.id)));
 if(homeEdit){const edit=button('folder-edit','管理',()=>manageFolder(f.id));edit.setAttribute('aria-label',f.name+'を管理');row.append(edit);}
 return row;
}
function renderHome(q){
 const active=activeNotes(),trash=data.notes.filter(n=>n.deletedAt),container=$('notes');
 const upper=el('div','home-group');
 upper.append(homeRow('すべてのメモ',active.length,()=>openList('all')),homeRow('最近削除されたメモ',trash.length,()=>openList('trash')));
 container.append(upper);
 const folders=el('div','home-group');
 for(const f of data.folders){if(!q||f.name.toLocaleLowerCase().includes(q))folders.append(folderRow(f,active));}
 const create=button('add-folder-row','',()=>folderForm());create.append(icon('plus'),document.createTextNode('フォルダを追加する'));folders.append(create);
 container.append(folders);
 if(q){
  const matching=active.filter(n=>matches(n,q)).sort((a,b)=>compare(data.sort,a,b));
  container.append(el('div','home-search-heading','メモの検索結果 '+matching.length+'件'));
  if(matching.length){const results=el('div','home-group');matching.forEach(n=>results.append(noteRow(n,true)));container.append(results);}
 }
}
function renderList(){
 const home=route==='home';
 $('list-screen').classList.toggle('home',home);
 $('list-screen').hidden=false;$('note-screen').hidden=true;$('new-note').hidden=false;
 $('trash-hint').hidden=home||listView!=='trash';
 const q=$('search').value.trim().toLocaleLowerCase();
 $('search').placeholder=home?'フォルダ・メモを検索':'メモを検索';
 $('clear-search').hidden=!$('search').value;
 $('notes').replaceChildren();$('list-empty').hidden=true;
 if(home){renderHome(q);toolbar();return;}
 if(!['all','trash','unfiled'].includes(listView)&&!data.folders.some(f=>f.id===listView))listView='all';
 const all=data.notes.filter(n=>listView==='trash'?!!n.deletedAt:!n.deletedAt&&(listView==='all'||(listView==='unfiled'?!n.folderId:n.folderId===listView)));
 const sort=sortForView();
 const list=all.filter(n=>matches(n,q)).sort((a,b)=>compare(sort,a,b));
 $('count').textContent=q?list.length+'件の検索結果':all.length+'件';
 $('sort').replaceChildren(document.createTextNode(sortLabels[sort]+' '),icon('tiny-chevron'));
 for(const n of list)$('notes').append(noteRow(n,listView==='all'));
 $('list-empty').hidden=list.length>0;$('list-empty').textContent=q?'一致するメモがありません':listView==='trash'?'削除されたメモはありません。':'メモはまだありません。';
 toolbar();
}
function recordListState(){
 const s={query:$('search').value,scroll:$('notes').scrollTop};
 if(route==='home')homeState=s;else if(route==='list')listState=s;
}
function showCurrentList(){
 activeId=null;editing=false;isNew=false;
 const state=route==='home'?homeState:listState;
 $('search').value=state.query;renderList();$('notes').scrollTop=state.scroll;
}
let finishTransition=null;
function slide(direction,change){
 if(finishTransition)finishTransition();
 const page=$('page'),stage=$('page-stage');
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduced||typeof page.animate!=='function'){change();return;}
 const clone=page.cloneNode(true);clone.classList.add('transition-ghost');clone.setAttribute('aria-hidden','true');clone.inert=true;
 const oldScrollable=[...page.querySelectorAll('.notes,.note-scroll,.note-editor')].map(x=>({top:x.scrollTop,left:x.scrollLeft}));
 for(const node of [clone,...clone.querySelectorAll('[id]')])node.removeAttribute('id');
 stage.append(clone);
 [...clone.querySelectorAll('.notes,.note-scroll,.note-editor')].forEach((x,i)=>{if(oldScrollable[i]){x.scrollTop=oldScrollable[i].top;x.scrollLeft=oldScrollable[i].left;}});
 change();
 page.classList.add('transition-active');
 const forward=direction==='forward',shift=forward?100:-100;
 if(!forward){clone.style.zIndex='4';page.style.zIndex='1';}
 const opts={duration:250,easing:'cubic-bezier(.23,.75,.22,1)',fill:'both'};
 const a=page.animate([{transform:'translate3d('+shift+'%,0,0)'},{transform:'translate3d(0,0,0)'}],opts);
 const b=clone.animate([{transform:'translate3d(0,0,0)'},{transform:'translate3d('+(-shift)+'%,0,0)'}],opts);
 let done=false;
 const finish=()=>{if(done)return;done=true;a.cancel();b.cancel();clone.remove();page.classList.remove('transition-active');page.style.zIndex='';if(finishTransition===finish)finishTransition=null;};
 finishTransition=finish;Promise.allSettled([a.finished,b.finished]).then(finish);
}
function goHome(){
 if(route==='home')return;
 recordListState();slide('back',()=>{route='home';homeEdit=false;showCurrentList();});
}
function openList(view){
 recordListState();listView=view;listState={query:'',scroll:0};
 slide('forward',()=>{route='list';homeEdit=false;showCurrentList();});
}
function openNote(nid,newNote=false){
 if(!data.notes.some(n=>n.id===nid))return;
 if(route!=='note'){recordListState();noteParent=route;}
 const change=()=>{route='note';activeId=nid;editing=false;isNew=newNote;$('list-screen').hidden=true;$('note-screen').hidden=false;$('new-note').hidden=true;
 $('note-scroll').scrollTop=0;renderNote();if(newNote)startEdit();};
 if(route==='note')change();else slide('forward',change);
}
function returnFromNote(){slide('back',()=>{route=noteParent;showCurrentList();});}
function renderNote(){
 const n=current();if(!n)return;
 $('read-body').textContent=n.text;$('read-body').hidden=editing;$('editor').hidden=!editing;$('paste').hidden=!editing;
 $('restore').hidden=!n.deletedAt;$('copy').disabled=!n.text;$('copy').style.opacity=n.text?'':'0.45';
 metadata();toolbar();
}
function date(v){const d=new Date(v);return d.getFullYear()+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function metadata(){
 const n=current();if(!n)return;
 $('metadata').replaceChildren(el('span','','作成 '+date(n.created)),el('span','','更新 '+date(n.updated)),el('span','','文字数 '+Array.from(n.text).length));
 if(n.deletedAt)$('metadata').append(el('span','','削除 '+date(n.deletedAt)));
 if(saveError)$('metadata').append(el('span','','未保存'));
}
function startEdit(){
 const n=current();if(!n||n.deletedAt)return;
 editing=true;$('editor').value=n.text;renderNote();$('editor').focus();
 $('editor').setSelectionRange(n.text.length,n.text.length);
}
function updateText(){
 const n=current();if(!n||!editing||n.deletedAt)return;
 const val=$('editor').value;if(val!==n.text){n.text=val;n.updated=Date.now();persist();}
 metadata();$('copy').disabled=!n.text;$('copy').style.opacity=n.text?'':'0.45';
}
function finishEdit(){updateText();editing=false;$('editor').blur();renderNote();$('note-scroll').scrollTop=0;}
function closeNote(){
 updateText();const n=current();
 if(isNew&&n&&!n.text.trim()){data.notes=data.notes.filter(x=>x.id!==n.id);persist();}
 $('editor').blur();returnFromNote();
}
function newNote(){
 const folderId=route==='list'&&data.folders.some(f=>f.id===listView)?listView:null;
 const n={id:id(),text:'',folderId,created:Date.now(),updated:Date.now(),deletedAt:null};
 data.notes.push(n);persist();openNote(n.id,true);
}
function closeSheet(){if($('sheet').open)$('sheet').close();}
function sheet(name,children){
 $('sheet-title').textContent=name;$('sheet-content').replaceChildren(...children);
 if(!$('sheet').open)$('sheet').showModal();
}
function sheetRow(label,fn,{active=false,danger=false,end=''}={}){
 const b=button('sheet-row'+(active?' active':'')+(danger?' danger':''),'',fn);
 b.append(el('span','',label));if(end)b.append(el('span','end',end));return b;
}
function folderForm(fid){
 const f=data.folders.find(x=>x.id===fid);
 const form=el('form',''),input=el('input','form-field');input.type='text';input.maxLength=80;input.placeholder='フォルダ名';input.setAttribute('aria-label','フォルダ名');input.required=true;if(f)input.value=f.name;
 const save=el('button','sheet-primary',f?'変更する':'作成する');save.type='submit';
 form.append(input,save,button('sheet-cancel','キャンセル',closeSheet));
 form.addEventListener('submit',e=>{e.preventDefault();const name=input.value.trim();if(!name)return;if(data.folders.some(x=>x.id!==fid&&x.name===name)){toast('同じ名前のフォルダがあります');return;}if(f)f.name=name;else data.folders.push({id:id(),name});persist();closeSheet();const top=$('notes').scrollTop;renderList();$('notes').scrollTop=f?top:$('notes').scrollHeight;toast(f?'名前を変更しました':'フォルダを作成しました');});
 sheet(f?'フォルダ名を変更':'新しいフォルダ',[form]);input.focus();
}
function manageFolder(fid){
 const f=data.folders.find(x=>x.id===fid);if(!f)return;
 const move=(dir)=>{const i=data.folders.indexOf(f),j=i+dir;if(j<0||j>=data.folders.length)return;[data.folders[i],data.folders[j]]=[data.folders[j],data.folders[i]];persist();renderList();manageFolder(fid);};
 const items=[sheetRow('名前を変更',()=>folderForm(fid))];
 if(data.folders.indexOf(f)>0)items.push(sheetRow('一つ上へ移動',()=>move(-1)));
 if(data.folders.indexOf(f)<data.folders.length-1)items.push(sheetRow('一つ下へ移動',()=>move(1)));
 items.push(sheetRow('フォルダを削除',()=>confirmAction('フォルダを削除','フォルダだけを削除し、中のメモは「フォルダなし」に残します。',()=>{data.notes.forEach(n=>{if(n.folderId===fid)n.folderId=null;});data.folders=data.folders.filter(x=>x.id!==fid);persist();closeSheet();renderList();toast('フォルダを削除しました');}),{danger:true}),button('sheet-cancel','閉じる',closeSheet));
 sheet(f.name,items);
}
function confirmAction(name,desc,fn,label='実行する'){sheet(name,[el('p','form-note',desc),button('sheet-primary danger',label,fn),button('sheet-cancel','キャンセル',closeSheet)]);}
function showSort(){
 const sorts=listView==='trash'?trashSorts:activeSorts;
 sheet('並び替え',sorts.map(v=>sheetRow(sortLabels[v],()=>{if(listView==='trash')data.trashSort=v;else data.sort=v;persist();closeSheet();renderList();},{active:sortForView()===v,end:sortForView()===v?'✓':''})));
}
function restoreNote(){
 const n=current();if(!n?.deletedAt)return;
 n.deletedAt=null;persist();closeSheet();returnFromNote();toast('メモを復元しました');
}
function deletePermanently(n){confirmAction('完全に削除','このメモを完全に削除します。復元することはできません。',()=>{data.notes=data.notes.filter(x=>x.id!==n.id);persist();closeSheet();returnFromNote();toast('完全に削除しました');},'完全に削除する');}
function showTrashActions(){
 sheet('削除済みメモの操作',[sheetRow('並び替え',showSort),sheetRow('すべて復元',()=>confirmAction('すべて復元','削除されたメモをすべて元に戻します。',()=>{data.notes.forEach(n=>n.deletedAt=null);persist();closeSheet();renderList();toast('すべて復元しました');},'復元する')),sheetRow('すべて完全に削除',()=>confirmAction('すべて完全に削除','削除済みメモをすべて完全に削除します。復元できません。',()=>{data.notes=data.notes.filter(n=>!n.deletedAt);persist();closeSheet();renderList();toast('完全に削除しました');},'完全に削除する'),{danger:true})]);
}
function showNoteMore(){
 const n=current();if(!n)return;updateText();
 const exportRow=sheetRow('テキストとして保存',()=>{download(title(n).slice(0,60).replace(/[\\/:*?"<>|]/g,'_')+'.txt',n.text,'text/plain;charset=utf-8');closeSheet();});
 if(n.deletedAt){sheet('削除済みメモの操作',[sheetRow('復元する',restoreNote),exportRow,sheetRow('完全に削除',()=>deletePermanently(n),{danger:true})]);return;}
 sheet('メモの操作',[sheetRow('フォルダに移動',showMove,{end:folderName(n.folderId)}),sheetRow('複製',()=>{const copy={...n,id:id(),created:Date.now(),updated:Date.now(),deletedAt:null};data.notes.push(copy);persist();closeSheet();$('editor').blur();openNote(copy.id);toast('複製しました');}),exportRow,sheetRow('メモを削除',()=>confirmAction('メモを削除','「最近削除されたメモ」に移動します。後から復元できます。',()=>{n.deletedAt=Date.now();persist();closeSheet();$('editor').blur();returnFromNote();toast('最近削除されたメモに移動しました');},'削除する'),{danger:true})]);
}
function showMove(){
 const n=current();if(!n||n.deletedAt)return;
 const move=fid=>{n.folderId=fid;persist();closeSheet();toast('移動しました');};
 sheet('移動先を選択',[sheetRow('フォルダなし',()=>move(null),{active:!n.folderId,end:!n.folderId?'✓':''}),...data.folders.map(f=>sheetRow(f.name,()=>move(f.id),{active:f.id===n.folderId,end:f.id===n.folderId?'✓':''}))]);
}
async function copyNote(){
 updateText();const n=current();if(!n?.text)return;
 try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(n.text);toast('全文をコピーしました');}
 catch(e){
  const ta=el('textarea','');ta.value=n.text;Object.assign(ta.style,{position:'fixed',opacity:'0',top:'0',left:'0',fontSize:'16px'});document.body.append(ta);ta.select();ta.setSelectionRange(0,ta.value.length);
  let success=false;try{success=document.execCommand('copy');}catch(e2){}ta.remove();toast(success?'全文をコピーしました':'コピーできませんでした。本文を長押しして選択してください。');
 }
}
async function pasteNote(){
 if(!editing)return;const ed=$('editor');const start=ed.selectionStart,end=ed.selectionEnd,oldId=activeId;
 try{if(!navigator.clipboard?.readText)throw Error();const text=await navigator.clipboard.readText();if(!editing||activeId!==oldId)return;if(!text){toast('クリップボードに文章がありません');return;}ed.setRangeText(text,start,end,'end');ed.focus();updateText();toast('貼り付けました');}
 catch(e){if(editing&&activeId===oldId){ed.focus();ed.setSelectionRange(start,end);toast('本文を長押しして「ペースト」を選んでください。');}}
}
function download(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=el('a','');a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function showSettings(){sheet('設定',[sheetRow('バックアップを書き出す',()=>{download('momo-memo-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(data,null,2),'application/json');closeSheet();}),sheetRow('バックアップを読み込む',()=>{$('import-file').click();}),el('p','form-note','メモはこの端末のブラウザに保存されます。削除済みメモもバックアップに含まれます。データの消去や機種変更に備え、定期的なバックアップをおすすめします。')]);}
$('import-file').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{const incoming=normalize(JSON.parse(await file.text()));confirmAction('バックアップを復元','現在のメモとフォルダを、バックアップの内容（'+incoming.notes.length+'件）で置き換えます。',()=>{const old=data;data=incoming;if(!persist()){data=old;return;}closeSheet();route='home';homeState={query:'',scroll:0};listState={query:'',scroll:0};showCurrentList();toast('復元しました');},'復元する');}catch(err){toast('正しいバックアップファイルを選んでください');}
});
$('search').addEventListener('input',renderList);
$('clear-search').addEventListener('click',()=>{$('search').value='';renderList();$('search').focus();});
$('sort').addEventListener('click',showSort);
$('new-note').addEventListener('click',newNote);
$('editor').addEventListener('input',updateText);
$('copy').addEventListener('click',copyNote);
$('paste').addEventListener('click',pasteNote);
$('restore').addEventListener('click',restoreNote);
$('note-more').addEventListener('click',showNoteMore);
$('sheet-close').addEventListener('click',closeSheet);
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet')){const r=$('sheet').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();}});
window.addEventListener('pagehide',()=>{if(editing)updateText();});
showCurrentList();if(saveError)toast('保存データを読み込めませんでした。');
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
if(window.visualViewport){
 const syncViewport=()=>{$('app').style.height=Math.round(window.visualViewport.height)+'px';};
 window.visualViewport.addEventListener('resize',syncViewport);
 syncViewport();
}
// A brief CSS loading screen appears as soon as HTML paints. Do not wait on the network indefinitely.
const dismissSplash=()=>{$('splash').classList.add('splash-gone');setTimeout(()=>$('splash')?.remove(),260);};
const fontReady=document.fonts?Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1000))]):Promise.resolve();
Promise.all([fontReady,new Promise(r=>setTimeout(r,350))]).then(dismissSplash,dismissSplash);
