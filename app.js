'use strict';
const $=id=>document.getElementById(id);
const KEY='momo-memo-v1';
const fresh=()=>({version:1,notes:[],folders:[],sort:'updated',view:'all'});
let data=fresh(), activeId=null, editing=false, isNew=false, toastTimer, saveError=false;
try{const saved=localStorage.getItem(KEY);if(saved)data=normalize(JSON.parse(saved));}catch(e){saveError=true;}
function id(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);}
function validDate(v){const n=Number(v);return Number.isFinite(n)&&n>0&&n<8640000000000000?n:Date.now();}
function normalize(raw){
 if(!raw||!Array.isArray(raw.notes)||!Array.isArray(raw.folders))throw Error('バックアップ形式が正しくありません');
 const fs=new Set(),ns=new Set();
 const folders=raw.folders.map(f=>{if(!f||typeof f.id!=='string'||!f.id||f.id==='all'||fs.has(f.id)||typeof f.name!=='string'||!f.name.trim())throw Error('フォルダ形式が正しくありません');fs.add(f.id);return{id:f.id,name:f.name.trim().slice(0,80)};});
 const notes=raw.notes.map(n=>{if(!n||typeof n.id!=='string'||!n.id||ns.has(n.id)||typeof n.text!=='string')throw Error('メモ形式が正しくありません');ns.add(n.id);return{id:n.id,text:n.text,folderId:fs.has(n.folderId)?n.folderId:null,created:validDate(n.created),updated:validDate(n.updated)};});
 return {version:1,folders,notes,sort:['updated','created','title','oldest'].includes(raw.sort)?raw.sort:'updated',view:fs.has(raw.view)||raw.view==='unfiled'?raw.view:'all'};
}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(data));saveError=false;return true;}catch(e){saveError=true;toast('保存できませんでした。バックアップで内容を退避してください。');return false;}}
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function button(cls,label,fn){const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
function current(){return data.notes.find(n=>n.id===activeId);}
function title(n){return n.text.split(/\r?\n/).find(l=>l.trim())?.trim()||'無題のメモ';}
function folderName(fid){return data.folders.find(f=>f.id===fid)?.name||'フォルダなし';}
function listTitle(){return data.view==='all'?'すべてのメモ':data.view==='unfiled'?'フォルダなし':folderName(data.view);}
function icon(className){const s=el('span',className);s.setAttribute('aria-hidden','true');return s;}
function heading(text){return el('h1','bar-title',text);}
function toolbar(){
 const bar=$('bar-inner');bar.replaceChildren();
 if(activeId===null){
  const f=button('bar-button icon-only','',showFolders);f.setAttribute('aria-label','フォルダ');f.append(icon('folder-icon'));
  const m=button('bar-button icon-only','',showSettings);m.setAttribute('aria-label','設定・バックアップ');m.append(el('span','menu-dots','…'));
  bar.append(f,heading(listTitle()),m);
 }else{
  const back=button('bar-button back','',closeNote);back.setAttribute('aria-label','一覧に戻る');back.append(icon('back-icon'));
  const edit=button('bar-button edit',editing?'完了':'編集',()=>editing?finishEdit():startEdit());
  bar.append(back,heading('メモ'),edit);
 }
}
const sortLabels={updated:'更新順',created:'作成順',title:'タイトル順',oldest:'古い順'};
function renderList(){
 if(data.view!=='all'&&data.view!=='unfiled'&&!data.folders.some(f=>f.id===data.view))data.view='all';
 const all=data.notes.filter(n=>data.view==='all'||(data.view==='unfiled'?!n.folderId:n.folderId===data.view));
 const q=$('search').value.trim().toLocaleLowerCase();
 const list=all.filter(n=>!q||n.text.toLocaleLowerCase().includes(q));
 list.sort((a,b)=>data.sort==='title'?title(a).localeCompare(title(b),'ja')||b.updated-a.updated:data.sort==='created'?b.created-a.created:data.sort==='oldest'?a.updated-b.updated:b.updated-a.updated);
 $('count').textContent=q?list.length+'件の検索結果':all.length+'件';
 $('sort').replaceChildren(document.createTextNode(sortLabels[data.sort]+' '),icon('tiny-chevron'));
 $('clear-search').hidden=!$('search').value;
 $('notes').replaceChildren();
 for(const n of list){
  const b=button('note-row','',()=>openNote(n.id));b.append(el('span','row-label',title(n)));
  if(data.view==='all'&&n.folderId)b.append(el('span','row-folder',folderName(n.folderId)));
  $('notes').append(b);
 }
 $('list-empty').hidden=list.length>0;$('list-empty').textContent=q?'一致するメモがありません':'メモはまだありません。';
 toolbar();
}
function switchList(){activeId=null;editing=false;isNew=false;$('note-screen').hidden=true;$('list-screen').hidden=false;renderList();}
function openNote(nid,newNote=false){
 if(!data.notes.some(n=>n.id===nid))return;
 activeId=nid;editing=false;isNew=newNote;$('list-screen').hidden=true;$('note-screen').hidden=false;
 $('note-scroll').scrollTop=0;renderNote();if(newNote)startEdit();
}
function renderNote(){
 const n=current();if(!n)return;
 $('read-body').textContent=n.text;$('read-body').hidden=editing;$('editor').hidden=!editing;$('paste').hidden=!editing;
 $('copy').disabled=!n.text;$('copy').style.opacity=n.text?'':'0.45';metadata();toolbar();
}
function date(v){const d=new Date(v);return d.getFullYear()+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function metadata(){
 const n=current();if(!n)return;
 $('metadata').replaceChildren(el('span','','作成 '+date(n.created)),el('span','','更新 '+date(n.updated)),el('span','','文字数 '+Array.from(n.text).length));
 if(saveError)$('metadata').append(el('span','','未保存'));
}
function startEdit(){
 const n=current();if(!n)return;
 editing=true;$('editor').value=n.text;renderNote();$('editor').focus();
 $('editor').setSelectionRange(n.text.length,n.text.length);
}
function updateText(){
 const n=current();if(!n||!editing)return;
 const val=$('editor').value;if(val!==n.text){n.text=val;n.updated=Date.now();persist();}
 metadata();$('copy').disabled=!n.text;$('copy').style.opacity=n.text?'':'0.45';
}
function finishEdit(){updateText();editing=false;$('editor').blur();renderNote();$('note-scroll').scrollTop=0;}
function closeNote(){
 updateText();const n=current();
 if(isNew&&n&&!n.text.trim()){data.notes=data.notes.filter(x=>x.id!==n.id);persist();}
 $('editor').blur();switchList();
}
function newNote(){
 const n={id:id(),text:'',folderId:data.view!=='all'&&data.view!=='unfiled'?data.view:null,created:Date.now(),updated:Date.now()};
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
function setFolder(fid){data.view=fid;persist();$('search').value='';closeSheet();$('notes').scrollTop=0;renderList();}
function showFolders(){
 const items=[
 sheetRow('すべてのメモ',()=>setFolder('all'),{active:data.view==='all',end:String(data.notes.length)}),
 sheetRow('フォルダなし',()=>setFolder('unfiled'),{active:data.view==='unfiled',end:String(data.notes.filter(n=>!n.folderId).length)})
 ];
 for(const f of data.folders){
  const row=el('div','folder-controls');const link=button('folder-line'+(data.view===f.id?' active':''),'',()=>setFolder(f.id));
  link.append(icon('folder-icon'),el('span','',f.name),el('span','check',data.view===f.id?'✓':''));
  const manage=button('small-control','管理',()=>manageFolder(f.id));manage.setAttribute('aria-label',f.name+'を管理');row.append(link,manage);items.push(row);
 }
 items.push(button('sheet-primary','＋ フォルダを作成',()=>folderForm()));
 sheet('フォルダ',items);
}
function folderForm(fid){
 const f=data.folders.find(x=>x.id===fid);
 const form=el('form',''),input=el('input','form-field');input.type='text';input.maxLength=80;input.placeholder='フォルダ名';input.setAttribute('aria-label','フォルダ名');input.required=true;if(f)input.value=f.name;
 const save=el('button','sheet-primary',f?'変更する':'作成する');save.type='submit';
 form.append(input,save,button('sheet-cancel','戻る',showFolders));
 form.addEventListener('submit',e=>{e.preventDefault();const name=input.value.trim();if(!name)return;if(data.folders.some(x=>x.id!==fid&&x.name===name)){toast('同じ名前のフォルダがあります');return;}if(f){f.name=name;persist();showFolders();renderList();}else{const next={id:id(),name};data.folders.push(next);setFolder(next.id);}});
 sheet(f?'フォルダ名を変更':'新しいフォルダ',[form]);input.focus();
}
function manageFolder(fid){
 const f=data.folders.find(x=>x.id===fid);if(!f)return;
 sheet(f.name,[sheetRow('名前を変更',()=>folderForm(fid)),sheetRow('フォルダを削除',()=>confirmAction('フォルダを削除','フォルダだけを削除し、中のメモは「フォルダなし」に残します。',()=>{data.notes.forEach(n=>{if(n.folderId===fid)n.folderId=null;});data.folders=data.folders.filter(x=>x.id!==fid);if(data.view===fid)data.view='all';persist();closeSheet();renderList();toast('フォルダを削除しました');}),{danger:true}),button('sheet-cancel','戻る',showFolders)]);
}
function confirmAction(name,desc,fn){sheet(name,[el('p','form-note',desc),button('sheet-primary danger','実行する',fn),button('sheet-cancel','キャンセル',closeSheet)]);}
function showSort(){sheet('並び替え',Object.entries(sortLabels).map(([v,label])=>sheetRow(label,()=>{data.sort=v;persist();closeSheet();renderList();},{active:data.sort===v,end:data.sort===v?'✓':''})));}
function showNoteMore(){
 const n=current();if(!n)return;updateText();
 sheet('メモの操作',[sheetRow('フォルダに移動',showMove,{end:folderName(n.folderId)}),sheetRow('複製',()=>{const copy={...n,id:id(),created:Date.now(),updated:Date.now()};data.notes.push(copy);persist();closeSheet();openNote(copy.id);toast('複製しました');}),sheetRow('テキストとして保存',()=>{download(title(n).slice(0,60).replace(/[\\/:*?"<>|]/g,'_')+'.txt',n.text,'text/plain;charset=utf-8');closeSheet();}),sheetRow('メモを削除',()=>confirmAction('メモを削除','このメモを完全に削除します。',()=>{data.notes=data.notes.filter(x=>x.id!==n.id);persist();closeSheet();switchList();toast('削除しました');}),{danger:true})]);
}
function showMove(){
 const n=current();if(!n)return;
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
 if(!editing)return;const ed=$('editor');const start=ed.selectionStart,end=ed.selectionEnd;
 try{if(!navigator.clipboard?.readText)throw Error();const text=await navigator.clipboard.readText();if(!text){toast('クリップボードに文章がありません');return;}ed.setRangeText(text,start,end,'end');ed.focus();updateText();toast('貼り付けました');}
 catch(e){ed.focus();ed.setSelectionRange(start,end);toast('本文を長押しして「ペースト」を選んでください。');}
}
function download(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=el('a','');a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function showSettings(){sheet('設定',[sheetRow('バックアップを書き出す',()=>{download('momo-memo-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(data,null,2),'application/json');closeSheet();}),sheetRow('バックアップを読み込む',()=>{$('import-file').click();}),el('p','form-note','メモはこの端末のブラウザに保存されます。データの消去や機種変更に備え、定期的なバックアップをおすすめします。')]);}
$('import-file').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{const incoming=normalize(JSON.parse(await file.text()));confirmAction('バックアップを復元','現在のメモとフォルダを、バックアップの内容（'+incoming.notes.length+'件）で置き換えます。',()=>{const old=data;data=incoming;if(!persist()){data=old;return;}closeSheet();switchList();toast('復元しました');});}catch(err){toast('正しいバックアップファイルを選んでください');}
});
$('search').addEventListener('input',renderList);
$('clear-search').addEventListener('click',()=>{$('search').value='';renderList();$('search').focus();});
$('sort').addEventListener('click',showSort);
$('new-note').addEventListener('click',newNote);
$('editor').addEventListener('input',updateText);
$('copy').addEventListener('click',copyNote);
$('paste').addEventListener('click',pasteNote);
$('note-more').addEventListener('click',showNoteMore);
$('sheet-close').addEventListener('click',closeSheet);
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet')){const r=$('sheet').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();}});
window.addEventListener('pagehide',()=>{if(editing)updateText();});
renderList();if(saveError)toast('保存データを読み込めませんでした。');
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
// Keep the editing toolbar visible on mobile browsers when the keyboard changes the viewport.
if(window.visualViewport){
 const syncViewport=()=>{$('app').style.height=Math.round(window.visualViewport.height)+'px';};
 window.visualViewport.addEventListener('resize',syncViewport);
 syncViewport();
}
