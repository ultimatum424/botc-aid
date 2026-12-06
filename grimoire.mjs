import { baseRoleId } from './scenarios.mjs?v=4';

const iconOrigins = new Set([
  'https://botc.1nv.is',
  'https://bloodstar.clocktica.com',
  'https://www.bloodstar.xyz',
  'https://i.ibb.co',
  'https://download.dashmap.live',
  'https://script.bloodontheclocktower.com',
]);

const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
let labelId=0;
let labelContext;
function curvedLabel(name){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 150 150');svg.classList.add('token-label');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(ns,'path'),id=`role-curve-${++labelId}`;
  path.id=id;path.setAttribute('d','M 17 78 A 58 58 0 0 0 133 78');path.setAttribute('fill','none');
  const text=document.createElementNS(ns,'text'),tp=document.createElementNS(ns,'textPath');
  tp.setAttribute('href',`#${id}`);tp.setAttribute('startOffset','50%');tp.setAttribute('text-anchor','middle');
  labelContext ??= document.createElement('canvas').getContext('2d');
  const defaultSize = 18;
  if (labelContext) labelContext.font = `700 ${defaultSize}px Georgia, serif`;
  const labelWidth = labelContext?.measureText(name).width ?? defaultSize * name.length;
  text.setAttribute('font-size', String(defaultSize * Math.min(1, 150 / labelWidth)));
  tp.textContent=name;
  text.append(tp);svg.append(path,text);return svg;
}
export function roleArt(id, label, character, alignment) {
  const box=el('span','role-art'),fallback=el('span','art-fallback',String(label||'?').slice(0,2));
  const rawId = character?.artId ?? character?.id ?? id;
  const slug = baseRoleId(rawId?.replace(/^green_/, ''));
  const local = /^[a-z0-9]+$/.test(slug) && !rawId.startsWith('_') && !rawId.includes('_fall_of_rome')
    ? `./assets/roles/${slug}.webp`
    : null;
  const images = [character?.image].flat().filter(url => {
    try { return iconOrigins.has(new URL(url).origin); }
    catch { return false; }
  });
  if (images.length > 1 && ((alignment === 'EVIL' && character.team === 'townsfolk')
    || (alignment === 'GOOD' && character.team === 'minion'))) {
    [images[0], images[1]] = [images[1], images[0]];
  }
  const sources = [...images, local].filter(Boolean);
  box.append(fallback);
  if (!sources.length) return box;
  const img = el('img');
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => {
    if (sources.length) img.src = sources.shift();
    else {
      img.remove();
      fallback.hidden = false;
    }
  };
  fallback.hidden = true;
  img.src = sources.shift();
  box.append(img);
  return box;
}
export function reminderRole({role_id}, role) {
  return role_id && role_id !== 'orphan' ? role(role_id) : '';
}

export function renderGrimoire(page, role, characterFor, bindRoleDescription) {
  const art = (id, name, alignment) => roleArt(id, name, characterFor(id), alignment);
  const wrap=el('div','grimoire-view'),board=el('div','grim-board');
  const tokens=[...page.tokens].sort((a,b)=>a.order-b.order),n=tokens.length;
  board.style.setProperty('--seat-count',n);
  const center=el('div','grim-center');center.append(el('span','grim-page-number',String(page.index+1)),el('span','','Страница гримуара'));board.append(center);
  tokens.forEach((t,i)=>{
    const seat=el('article','grim-seat');const angle=-Math.PI/2+2*Math.PI*i/n;
    seat.style.setProperty('--x', `${50 + 39 * Math.cos(angle)}%`);
    seat.style.setProperty('--orbit-y', `${331 * Math.sin(angle)}px`);
    const team=t.alignment==='GOOD'?'good':t.alignment==='EVIL'?'evil':'neutral';
    const tokenFrame = el('div', 'role-token-frame');
    const label = String(role(t.role_id));
    const face = el('button', `role-token team-${team}${t.is_dead ? ' is-dead' : ''}`);
    face.setAttribute('aria-label', t.is_dead ? `${label}, мёртв` : label);
    bindRoleDescription(face, t.role_id, label, characterFor(t.role_id), t.alignment);
    face.append(art(t.role_id, label, t.alignment), curvedLabel(label));
    if (t.is_dead) {
      const shroud = el('img', 'token-shroud');
      shroud.src = './assets/tokens/shroud.png';
      shroud.alt = '';
      face.append(shroud);
    }
    tokenFrame.append(face);
    if (t.related_role_id) {
      const relatedId = t.related_role_id;
      const relatedName = role(relatedId);
      const related = el('button', 'related-token');
      related.setAttribute('aria-label', `Связанная роль: ${relatedName}`);
      bindRoleDescription(related, relatedId, relatedName, characterFor(relatedId));
      related.append(art(relatedId, relatedName));
      tokenFrame.append(related);
    }
    const name=el('div','seat-name',t.player_name||'Без имени');name.prepend(el('span','seat-order',String(t.order+1)));
    seat.append(tokenFrame,name);
    if(t.used_ghost_vote)seat.append(el('span','ghost-status','Голос использован'));
    const reminders=el('div','seat-reminders');
    for (const reminder of t.reminders || []) {
      const badge = el('button', 'reminder-badge');
      badge.type = 'button';
      const roleName = reminderRole(reminder, role);
      const fullText = roleName ? `${roleName}: ${reminder.reminder}` : reminder.reminder;
      const label = el('span', '', reminder.reminder);
      badge.title = fullText;
      badge.setAttribute('aria-label', fullText);
      badge.setAttribute('aria-expanded', 'false');
      if (roleName) badge.append(art(reminder.role_id, roleName));
      badge.append(label);
      badge.onclick = () => {
        const expanded = badge.classList.toggle('expanded');
        badge.setAttribute('aria-expanded', String(expanded));
        label.textContent = expanded ? fullText : reminder.reminder;
      };
      reminders.append(badge);
    }
    seat.append(reminders);board.append(seat);
  });
  const legend=el('p','grim-legend','Синий ободок — добро · красный — зло · саван — мёртв. Нажми на жетон, чтобы прочитать описание роли, или на напоминание, чтобы раскрыть его.');
  wrap.append(board,legend);return wrap;
}
