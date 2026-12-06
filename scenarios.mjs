import { roleNames, oldRoleNames } from './role-names.mjs';
import { sheetScenarios } from './script-sheets.mjs?v=2';

const definitions = [
  {
    id: 'bad-moon-rising',
    title: 'Восход кровавой луны',
    aliases: ['Bad Moon Rising'],
    references: [
      { label: 'Правила и способности на русском', url: 'https://botc.1nv.is/wiki/Bad_Moon_Rising' },
      {
        label: 'Русский JSON сообщества с путешественниками',
        url: 'https://raw.githubusercontent.com/RealVidy/botc-translations/main/assets/scripts/ru_RU/bad_moon_rising.json',
      },
    ],
  },
  {
    id: 'gentle-night',
    title: 'Спокойной ночи',
    aliases: ['Gentle Night AID', 'Gentle Night'],
    rosterNote: 'Состав из JSON партии. На листе вместо Парикмахера указан Затворник.',
  },
  {
    id: 'mask-off',
    title: 'Маски сброшены',
    aliases: ['Mask Off', 'Mask Off ru', 'who? me? definitely not! ru', 'Who me? Definitely not!', 'who? me? definitely not!'],
    alternate: {id: 'who-me-definitely-not', label: 'JSON · Who Me? Definitely Not!'},
  },
  {id: 'erratanomicon', title: 'Erratanomicon', aliases: ['Erratanomicon ru']},
  {id: 'everyone-can-play', title: 'Everyone Can Play', aliases: ['Everyone Can Play ru']},
  {id: 'fall-of-rome', title: 'Fall of Rome'},
  {
    id: 'the-night-is-short',
    title: 'The Night Is Short',
    extraCharacters: [{id: 'djinn', team: 'fabled'}],
    rosterNote: 'Джинн указан на листе сценария.',
  },
  {id: 'fever-dreams', title: 'Сны при температуре 40'},
  ...sheetScenarios,
];

// Scripts that reference standard roles by ID get their display types here.
const standardTypes = {
  townsfolk: 'chef investigator librarian highpriestess chambermaid towncrier undertaker acrobat juggler soldier sage mayor virgin grandmother sailor exorcist innkeeper gambler gossip courtier professor minstrel tealady pacifist fool',
  outsider: 'butler drunk sweetheart barber goon lunatic tinker moonchild',
  minion: 'marionette poisoner spy goblin scarletwoman baron godfather devilsadvocate assassin mastermind',
  demon: 'pukka imp zombuul shabaloth po',
  fabled: 'bootlegger spiritofivory',
};
const typesByRole = new Map(Object.entries(standardTypes).flatMap(
  ([type, ids]) => ids.split(' ').map(id => [id, type]),
));

const textKey = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replaceAll('ё', 'е');
export const roleKey = value => textKey(value).replace(/[\s_'’\-]+/g, '');
export const baseRoleId = id => roleKey(textKey(id).replace(/^ru_ru_|_ru$/g, ''));
const standardIds = new Map([
  ...Object.entries(roleNames).flatMap(([id, name]) => [[id, id], [roleKey(name), id]]),
  ...Object.entries(oldRoleNames).map(([name, id]) => [roleKey(name), id]),
]);
const standardId = value => standardIds.get(baseRoleId(value));
const definitionsByName = new Map(definitions.flatMap(definition =>
  [definition.title, ...(definition.aliases ?? [])].map(name => [textKey(name), definition]),
));

export const scenarioFor = name => definitionsByName.get(textKey(name));
export const scenarioTitle = name => scenarioFor(name)?.title ?? name;

export function createRoleResolver(catalog) {
  const shared = new Map();
  for (const {lookup} of catalog.values()) {
    for (const [key, character] of lookup) {
      if (!shared.has(key)) shared.set(key, character);
    }
  }
  return (value, scenario) => {
    const key = roleKey(value);
    const base = baseRoleId(value);
    const canonical = standardId(value);
    return scenario?.lookup.get(key)
      ?? scenario?.lookup.get(base)
      ?? scenario?.lookup.get(canonical)
      ?? (canonical && {id: canonical, name: roleNames[canonical]})
      ?? shared.get(key)
      ?? shared.get(base);
  };
}

async function loadEntries(id) {
  const response = await fetch(scriptUrl(id), {signal: AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error(`Scenario unavailable: ${id}`);
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error(`Invalid scenario: ${id}`);
  return entries;
}

const scriptUrl = id => `./scripts/${id}.json?rev=2`;

export async function loadScenarioCatalog() {
  const results = await Promise.allSettled(definitions.map(async definition => {
    const entries = definition.roster
      ? Object.entries(definition.roster).flatMap(([team, ids]) =>
        ids.split(' ').map(id => ({id, team})))
      : await loadEntries(definition.id);
    const meta = entries.find(entry => entry?.id === '_meta') ?? definition.meta ?? {};
    const characters = [...entries, ...(definition.extraCharacters ?? [])].flatMap(entry => {
      const character = typeof entry === 'string' ? {id: entry, team: typesByRole.get(entry)} : entry;
      if (!character?.id || character.id === '_meta') return [];
      const base = baseRoleId(character.id);
      return [{
        ...character,
        name: definition.roleNames?.[base] ?? roleNames[base] ?? character.name?.trim() ?? character.id,
        ability: definition.abilities?.[base] ?? character.ability,
        team: character.team === 'traveler' ? 'traveller' : character.team,
      }];
    });
    const lookup = new Map();
    for (const character of characters) {
      const romanId = character.id.match(/^(.+_fall_of_rome)-[\w-]+$/)?.[1];
      for (const alias of [character.id, baseRoleId(character.id), romanId, character.name]) {
        if (alias) lookup.set(roleKey(alias), character);
      }
    }
    return [definition.id, {...definition, meta, characters, lookup}];
  }));
  return new Map(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
}

const groups = {
  townsfolk: 'Горожане', outsider: 'Изгои', minion: 'Приспешники', demon: 'Демоны',
  traveller: 'Странники', fabled: 'Сказочники', loric: 'Лорики', other: 'Другие роли',
};
const nightSteps = {
  dusk: 'Начало ночи', dawn: 'Рассвет', minioninfo: 'Информация приспешников',
  demoninfo: 'Информация демона',
};

export function renderScenarioCards(container, catalog, roleName, art, create, bindRoleDescription) {
  for (const scenario of catalog.values()) {
    const card = create('article', null, 'scenario-card');
    card.id = `script-${scenario.id}`;
    const header = create('div', null, 'scenario-header');
    const title = create('div');
    title.append(create('h3', scenario.title));
    if (scenario.meta.author) title.append(create('p', `Автор · ${scenario.meta.author}`, 'muted'));
    header.append(title);
    if (!scenario.roster) {
      const downloads = create('div', null, 'scenario-downloads');
      for (const {id, label} of [
        {id: scenario.id, label: scenario.alternate ? 'JSON · Mask Off' : 'Скачать JSON'},
        ...(scenario.alternate ? [scenario.alternate] : []),
      ]) {
        const download = create('a', label, 'button');
        download.href = scriptUrl(id);
        download.download = `${id}.json`;
        downloads.append(download);
      }
      header.append(downloads);
    }
    card.append(header);
    for (const reference of scenario.references ?? []) {
      const caption = create('p', null, 'muted');
      const link = create('a', reference.label);
      link.href = reference.url;
      caption.append(link);
      card.append(caption);
    }
    const roles = create('details', null, 'scenario-section');
    roles.append(create('summary', `Состав сценария · ${scenario.characters.length}`));
    if (scenario.rosterNote) roles.append(create('p', scenario.rosterNote, 'muted'));
    for (const [type, label] of Object.entries(groups)) {
      const characters = scenario.characters.filter(character =>
        type === (Object.hasOwn(groups, character.team) ? character.team : 'other'),
      );
      if (!characters.length) continue;
      roles.append(create('h4', label));
      const list = create('ul', null, 'scenario-roles');
      for (const character of characters) {
        const name = character.name || roleName(character.id);
        const row = create('li', null, 'scenario-role');
        const info = create('div', null, 'scenario-role-info');
        const trigger = create('button', null, 'role-text scenario-role-trigger');
        trigger.append(art(character.id, name, character), create('strong', name));
        bindRoleDescription(trigger, character.id, name, character);
        if (character.setup) info.append(create('span', 'Меняет подготовку', 'scenario-setup'));
        if (character.ability) info.append(create('p', character.ability));
        const reminders = [...(character.reminders ?? []), ...(character.remindersGlobal ?? [])];
        if (reminders.length) info.append(create('p', `Напоминания · ${reminders.join(' · ')}`, 'muted'));
        row.append(trigger);
        if (info.hasChildNodes()) row.append(info);
        list.append(row);
      }
      roles.append(list);
    }
    card.append(roles);
    for (const [key, label] of [['firstNight', 'Первая ночь'], ['otherNight', 'Последующие ночи']]) {
      if (!scenario.meta[key]?.length) continue;
      const night = create('details', null, 'scenario-section');
      const list = create('ol', null, 'scenario-night');
      for (const id of scenario.meta[key]) {
        const character = scenario.lookup.get(roleKey(id));
        const row = create('li');
        const name = character?.name || nightSteps[id] || roleName(id);
        row.append(nightSteps[id] ? create('strong', name)
          : bindRoleDescription(create('button', name, 'role-text'), id, name, character));
        if (character?.[`${key}Reminder`]) row.append(create('p', character[`${key}Reminder`]));
        list.append(row);
      }
      night.append(create('summary', label), list);
      card.append(night);
    }
    container.append(card);
  }
  if (catalog.size < definitions.length) {
    container.append(create('p', 'Не удалось загрузить часть каталога сценариев. Обновите страницу, чтобы повторить.', 'muted'));
  }
}
