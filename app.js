import {summarize,filterGames} from './model.mjs';
import { reminderRole, renderGrimoire, roleArt } from './grimoire.mjs?v=11';
import { baseRoleId, createRoleResolver, loadScenarioCatalog, renderScenarioCards, roleKey, scenarioFor, scenarioTitle } from './scenarios.mjs?v=4';
import { standardAbilities } from './role-abilities.mjs';

const $=id=>document.getElementById(id);
const alignments={GOOD:'Добро',EVIL:'Зло',NEUTRAL:'Нейтральная'};
const winners={GOOD_WINS:'Победа добра',EVIL_WINS:'Победа зла',NOT_RECORDED:'Результат не указан'};
let catalog = new Map();
let resolveRole = createRoleResolver(catalog);
const role = (value, scenario) => resolveRole(value, scenario)?.name ?? (value || '—');
const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!=null)el.textContent=String(text);if(className)el.className=className;return el;};
const roleDialog = $('role-dialog');
let roleDialogTrigger;
roleDialog.addEventListener('close', () => {
  if (roleDialogTrigger?.isConnected) roleDialogTrigger.focus({preventScroll: true});
  roleDialogTrigger = null;
});
function bindRoleDescription(button, id, name, character, alignment) {
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => {
    roleDialogTrigger = button;
    $('role-dialog-art').replaceChildren(roleArt(id, name, character, alignment));
    $('role-dialog-name').textContent = name;
    const defaultId = baseRoleId(character?.id ?? id);
    $('role-dialog-ability').textContent = character?.ability?.trim()
      || (Object.hasOwn(standardAbilities, defaultId) ? standardAbilities[defaultId] : 'Описание роли недоступно.');
    roleDialog.showModal();
  });
  return button;
}
function roleText(id, name, character, text = name) {
  return id ? bindRoleDescription(node('button', text, 'role-text'), id, name, character) : node('span', text);
}
function tag(text,team,element='span'){return node(element,text,`tag ${team==='GOOD'||team==='GOOD_WINS'?'good':team==='EVIL'||team==='EVIL_WINS'?'evil':'neutral'}`);}
function table(headers,rows){
  const wrap=node('div',null,'table-wrap'),t=node('table'),head=node('thead'),tr=node('tr');
  for(const h of headers){const th=node('th',h);th.scope='col';tr.append(th);}head.append(tr);t.append(head);
  const body=node('tbody');for(const values of rows){const row=node('tr');for(const value of values){const cell=node('td');cell.append(value instanceof Node ? value : node('span',value));row.append(cell);}body.append(row);}t.append(body);wrap.append(t);return wrap;
}
function profileCell(p){const cell=node('span');cell.append(node('span',p.gameNickname));cell.append(node('br'));
  cell.append(node('span',p.publicId?`Профиль: ${p.databaseName}`:'Гость · без привязки',p.publicId?'small':'guest'));return cell;}
function roleTag(id, roleName, characterFor, alignment) {
  const name = roleName(id);
  const pill = tag(name, alignment, id ? 'button' : 'span');
  pill.classList.add('role-pill');
  if (id) {
    const character = characterFor(id);
    pill.prepend(roleArt(id, name, character, alignment));
    bindRoleDescription(pill, id, name, character, alignment);
  }
  return pill;
}
function roleChain(p, roleName, characterFor){
  const chain=node('div',null,'role-chain');
  const entries=[...(p.dealtRoleLabel && p.dealtRoleLabel !== 'unknown'
      ? [{id:p.dealtRoleLabel,title:'При раздаче'}] : []),
    {id:p.finalRoleId,title:'В конце'},
    ...(p.relatedRoleId?[{id:p.relatedRoleId,title:'Связанная роль / способность'}]:[])];
  const unique=entries.filter((entry,i)=>i===0||roleKey(roleName(entry.id))!==roleKey(roleName(entries[i-1].id)));
  unique.forEach((entry,i)=>{if(i){const arrow=node('span','→','role-arrow');arrow.setAttribute('aria-hidden','true');chain.append(arrow);}const pill=roleTag(entry.id,roleName,characterFor,p.finalAlignment);pill.title=entry.title;chain.append(pill);});
  chain.setAttribute('aria-label',unique.map(e=>`${e.title}: ${roleName(e.id)}`).join(' → '));return chain;
}
function dateLabel(value){const date=new Date(value);return Number.isNaN(date.valueOf())?value:date.toLocaleDateString('ru-RU',{dateStyle:'medium'});}
function countLabel(value,one,few,many){const n=Math.abs(value)%100,last=n%10;return `${value} ${n>10&&n<20?many:last===1?one:last>1&&last<5?few:many}`;}
function gameLink(gameId) {
  const url = new URL(location.href);
  url.hash = `game-${encodeURIComponent(gameId)}`;
  return url.href;
}
function shareGame(gameId) {
  const actions = node('div', null, 'game-share');
  const button = node('button', 'Скопировать ссылку', 'button');
  button.type = 'button';
  const status = node('span', '', 'muted');
  status.setAttribute('role', 'status');
  const field = node('input');
  field.type = 'url';
  field.readOnly = true;
  field.hidden = true;
  field.setAttribute('aria-label', 'Ссылка на игру');
  button.addEventListener('click', async () => {
    const url = gameLink(gameId);
    try {
      await navigator.clipboard.writeText(url);
      field.hidden = true;
      status.textContent = 'Ссылка скопирована';
    } catch {
      field.value = url;
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = 'Скопируйте выделенную ссылку';
    }
  });
  actions.append(button, status, field);
  return actions;
}
function gameCard(game){
  const scenario = catalog.get(scenarioFor(game.script.name)?.id);
  const characterFor = id => resolveRole(id, scenario);
  const roleName = id => role(id, scenario);
  const roleLink = id => roleText(id, roleName(id), characterFor(id));
  const details=node('details',null,'game');details.id=`game-${game.gameId}`;
  const summary=node('summary'),title=node('div',null,'game-title-wrap');
  title.append(node('div',`${dateLabel(game.date)} · ${game.script.name}`,'game-title'));
  title.append(node('div',`${countLabel(game.participants.length,'игрок','игрока','игроков')} · ${countLabel(game.snapshots.length,'страница гримуара','страницы гримуара','страниц гримуара')}`,'game-subtitle'));
  const result=tag(winners[game.winner]??game.winner,game.winner);
  result.classList.add('game-result');
  summary.append(title,result);details.append(summary);
  const body=node('div',null,'game-body');body.append(shareGame(game.gameId));
  if(game.title)body.append(node('p',game.title,'notes'));body.append(node('h3','Итоговый состав'));
  const roster=table(['Место','Игрок / профиль','Роли'],game.participants.map(p=>[
    p.order+1,profileCell(p),roleChain(p,roleName,characterFor)]));roster.classList.add('roster-table');body.append(roster);
  if(game.fabled.length || game.demonBluffs.length || game.travelerCountAsExported){
    const notes = node('div', null, 'notes game-role-notes');
    notes.append(node('span', `Странников: ${game.travelerCountAsExported}`));
    for (const [label, ids] of [['Сказочники', game.fabled], ['Блефы Демона', game.demonBluffs]]) {
      const group = node('div', ids.length ? `${label}: ` : `${label}: —`);
      group.append(...ids.map(id => roleTag(id, roleName, characterFor)));
      notes.append(group);
    }
    body.append(notes);
  }
  const controls=node('div',null,'snapshot-control'),label=node('label','Гримуар'),select=node('select');select.setAttribute('aria-label',`Страница гримуара игры ${game.caseNumber}`);
  for(const page of game.snapshots){const option=node('option',`Страница ${page.index+1}`);option.value=String(page.index);select.append(option);}
  select.value=String(game.snapshots.at(-1).index);label.append(select);controls.append(label,node('p','Номера страниц — последовательность сохранённых состояний.','hint'));body.append(controls);
  const modes=node('div',null,'grim-modes');let visual=true;
  const tokensButton=node('button','Жетоны','button'),tableButton=node('button','Таблица','button');
  tokensButton.type=tableButton.type='button';modes.append(tokensButton,tableButton);controls.append(modes);
  const snapshot=node('div');body.append(snapshot);
  tokensButton.onclick=()=>{visual=true;renderSnapshot();};tableButton.onclick=()=>{visual=false;renderSnapshot();};
  function renderSnapshot(){const page=game.snapshots.find(p=>p.index===Number(select.value));
    tokensButton.setAttribute('aria-pressed',String(visual));tableButton.setAttribute('aria-pressed',String(!visual));
    if(visual){snapshot.replaceChildren(renderGrimoire(page,roleName,characterFor,bindRoleDescription));return;}
    snapshot.replaceChildren(table(['Место','Игровой ник','Роль / способность','Команда','Состояние','Голос мёртвого','Напоминания'],page.tokens.map(t=>[
    t.order+1,t.player_name,tableRole(t,roleLink),tag(alignments[t.alignment]??t.alignment,t.alignment),
    t.is_dead?'Мёртв':'Жив',t.used_ghost_vote?'Использован':'Не использован',t.reminders.map(r=>{
      const owner=reminderRole(r,roleName);
      return owner ? `${r.reminder} (${owner})` : r.reminder;
    }).join('; ')||'—'])));}
  select.addEventListener('change',renderSnapshot);renderSnapshot();
  body.append(node('p',`ID игры: ${game.gameId}`,'muted small'));details.append(body);return details;
}
function tableRole(token, roleLink) {
  const cell = node('span');
  cell.append(roleLink(token.role_id));
  if (token.related_role_id) cell.append(' → ', roleLink(token.related_role_id));
  return cell;
}
let currentData=null,currentHash=null,loading=false,explicitType=false,activeTab='games';
const tabNames = ['games', 'players', 'scripts'];
function setActiveTab(name,{focus=false}={}){
  activeTab=tabNames.includes(name)?name:'games';
  for(const tabName of tabNames){
    const selected=tabName===activeTab,tab=$(`${tabName}-tab`),panel=$(`${tabName}-panel`);
    tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;panel.hidden=!selected;
  }
  if(focus)$(`${activeTab}-tab`).focus();
}
function openGameFromLink(scroll = true) {
  const prefix = '#game-';
  if (!currentData || !location.hash.startsWith(prefix)) return;
  let gameId;
  try {
    gameId = decodeURIComponent(location.hash.slice(prefix.length));
  } catch {
    return;
  }
  const target = currentData.games.find(game => game.gameId === gameId);
  if (!target) return;
  let card = $(`game-${gameId}`);
  if (!card) {
    if (!scroll) return;
    const typeFilter = $('type-filter');
    if (typeFilter.value !== 'all') typeFilter.value = target.isTest ? 'test' : 'real';
    explicitType = true;
    $('script-filter').value = '';
    $('player-filter').value = '';
    renderPage(currentData);
    card = $(`game-${gameId}`);
  }
  if (!card) return;
  card.open = true;
  if (scroll) {
    setActiveTab('games');
    card.scrollIntoView({block: 'start'});
  }
}
for(const [index, tabName] of tabNames.entries()){
  $(`${tabName}-tab`).addEventListener('click',()=>setActiveTab(tabName));
  $(`${tabName}-tab`).addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    const next = event.key === 'Home' ? tabNames[0] : event.key === 'End' ? tabNames.at(-1)
      : tabNames[(index + step + tabNames.length) % tabNames.length];
    setActiveTab(next,{focus:true});
  });
}
function renderPage(dataset){
  const oldScript=$('script-filter').value,oldPlayer=$('player-filter').value;
  if(!explicitType)$('type-filter').value=dataset.games.some(g=>!g.isTest)?'real':'test';
  const mode=$('type-filter').value;
  const games = dataset.games.filter(g=>mode==='all' || (mode==='test')===g.isTest)
    .map(game => ({...game, script: {...game.script, name: scenarioTitle(game.script.name)}}));
  const data = {...dataset, games};
  $('test-notice').hidden=!data.games.some(g=>g.isTest);
  const stats=summarize(data);
  $('players').replaceChildren();
  $('script-filter').replaceChildren(node('option','Все сценарии'));$('script-filter').firstChild.value='';
  $('player-filter').replaceChildren(node('option','Все игроки и гости'));$('player-filter').firstChild.value='';
  for(const player of stats.players){
    const row=node('tr'),button=node('button',player.name,'profile-link');button.type='button';button.title=player.publicId;
    button.addEventListener('click',()=>{$('player-filter').value=player.publicId;renderGames();setActiveTab('games');$('games-heading').scrollIntoView({behavior:'smooth'});});
    const name=node('td');name.append(button);row.append(name);
    for(const value of [player.games,player.dead,player.ghostVotes])row.append(node('td',value));
    const roles = node('td', null, 'role-list');
    for (const [id, count] of Object.entries(player.roles)) {
      if (roles.hasChildNodes()) roles.append(', ');
      const name = role(id);
      roles.append(roleText(id, name, resolveRole(id), count > 1 ? `${name} ×${count}` : name));
    }
    if (!roles.hasChildNodes()) roles.append('—');
    row.append(roles);$('players').append(row);
    const option=node('option',player.name);option.value=player.publicId;$('player-filter').append(option);
  }
  for(const script of [...new Set(data.games.map(g=>g.script.name))]){const option=node('option',script);option.value=script;$('script-filter').append(option);}
  if([...$('script-filter').options].some(o=>o.value===oldScript))$('script-filter').value=oldScript;
  if([...$('player-filter').options].some(o=>o.value===oldPlayer))$('player-filter').value=oldPlayer;
  function renderGames(){const games=filterGames(data.games,$('script-filter').value,$('player-filter').value);
    $('game-count').textContent=`Показано ${games.length} из ${data.games.length}`;
    $('games').replaceChildren(...(games.length?games.map(gameCard):[node('p','Нет игр с выбранными фильтрами.','empty')]));}
  $('script-filter').onchange=renderGames;$('player-filter').onchange=renderGames;
  $('reset').onclick=()=>{$('script-filter').value='';$('player-filter').value='';renderGames();};
  renderGames();setActiveTab(activeTab);$('updated').textContent=`Данные от ${dateLabel(data.generatedAt)}`;
  $('status').hidden=true;$('content').hidden=false;
}
async function load(){
  if(loading)return;loading=true;
  try {
    const response=await fetch(`./data/version.json?t=${Date.now()}`,{cache:'no-store',signal:AbortSignal.timeout(15_000)});
    let version=null;
    if(response.ok){version=await response.json();if(!/^[0-9a-f]{64}$/.test(version.sha256))throw Error('Invalid version');}
    else if(response.status!==404)throw Error('Version unavailable');
    if(version && version.sha256===currentHash){$('status').hidden=true;return;}
    const json=await fetch(`./data/dataset.json?v=${version?.sha256??Date.now()}`,{cache:'no-store',signal:AbortSignal.timeout(15_000)});
    if(!json.ok)throw Error('Dataset unavailable');
    const bytes=await json.arrayBuffer();
    if(version){const digest=await crypto.subtle.digest('SHA-256',bytes);const actual=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');if(actual!==version.sha256)throw Error('Dataset changed');}
    const data=JSON.parse(new TextDecoder().decode(bytes));
    if(data.schemaVersion!==1 || !Array.isArray(data.games) || !Array.isArray(data.players))throw Error('Invalid dataset');
    await scenariosReady;
    const firstLoad = currentData === null;
    currentData=data;currentHash=version?.sha256??null;renderPage(data);
    $('content').dataset.revision=String(data.publicationRevision??0);
    $('content').dataset.sha256=currentHash??'';
    openGameFromLink(firstLoad);
  } catch {
    $('status').hidden=false;$('status').textContent=currentData?'Не удалось обновить данные. Показана предыдущая версия; повторим автоматически.':'Не удалось загрузить статистику. Повторим автоматически; можно обновить страницу.';
  } finally {loading=false;}
}
$('type-filter').addEventListener('change',()=>{explicitType=true;if(currentData)renderPage(currentData);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')load();});
window.addEventListener('focus',load);
window.addEventListener('hashchange', () => openGameFromLink());
setInterval(()=>{if(document.visibilityState==='visible')load();},60_000);
const scenariosReady = loadScenarioCatalog().then(scenarios => {
  catalog = scenarios;
  resolveRole = createRoleResolver(catalog);
  renderScenarioCards($('scenario-cards'), catalog, role, roleArt, node, bindRoleDescription);
});
load();
