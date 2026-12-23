"""Stage one: verified public snapshot, local assets and safe Korean text extraction."""
import base64
import concurrent.futures
import hashlib
import html
import json
import pathlib
import re
import urllib.request
import os
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2] / 'dist/aramhex'
CACHE = ROOT / 'cache'
CACHE.mkdir(parents=True, exist_ok=True)
AR = 'https://raw.githubusercontent.com/czgreat/aramhex-data/'
DD = 'https://ddragon.leagueoflegends.com/'
CD = 'https://raw.communitydragon.org/'
FILES = ['meta', 'heroes', 'augments', 'hero_augments', 'hero_spells', 'core_builds', 'hero_items', 'equipment_recommendation_heroes', 'hero_item_holdings', 'equipment_heroes', 'item_metadata']


def download(url, path, digest=None, refresh=False):
    if path.exists() and not refresh and (not digest or hashlib.sha256(path.read_bytes()).hexdigest() == digest):
        return
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "MayhemPocket/0.1.13"}), timeout=90) as response:
        content = response.read()
    if digest and hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f'Invalid SHA-256: {path.name}')
    if path.suffix == '.json':
        json.loads(content)
    if path.suffix == '.png' and not content.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError(f'Invalid PNG: {path.name}')
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_bytes(content)
    os.replace(temp, path)


def load(name):
    return json.loads((CACHE / (name + '.json')).read_text())


def write_json(path, data, prefix='', suffix=''):
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(prefix + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + suffix)
    os.replace(temp, path)


def main():
    download(AR + 'main/latest.json', CACHE / 'latest.json', refresh="--cached" not in sys.argv)
    latest = load('latest')
    assert latest['schema_version'] == 1 and latest['mode'] == 'normal'
    base = f'{AR}data-v{latest["seq"]}/{latest["path"]}/'
    def stats_file(name):
        filename = name + '.json'
        download(base + filename, CACHE / filename, latest['files'][filename]['sha256'])
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(stats_file, FILES))
    download(DD + 'api/versions.json', CACHE / 'versions.json', refresh="--cached" not in sys.argv)
    patch = latest['patch']
    version = next(v for v in load('versions') if v.startswith(patch + '.'))
    game = CACHE / version
    game.mkdir(exist_ok=True)
    resources = {name: f'{DD}cdn/{version}/data/ko_KR/{name}.json' for name in ['champion', 'item', 'summoner']}
    resources.update({'cherry-augments': f'{CD}{patch}/plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json', 'kiwi.bin': f'{CD}{patch}/game/maps/modespecificdata/kiwi.bin.json', 'lol.stringtable': f'{CD}{patch}/game/ko_kr/data/menu/en_us/lol.stringtable.json'})
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(lambda entry: download(entry[1], game / (entry[0] + '.json')), resources.items()))
    def resource(name):
        return json.loads((game / (name + '.json')).read_text())
    tables = {name: load(name) for name in FILES}
    if tables['meta']['patch'] != patch or tables['meta']['snapshot_at'] != latest['snapshot_at']:
        raise ValueError('Snapshot metadata mismatch')
    images = {}
    def icon(group, ident, url):
        path = f'data/images/{version}/{group}/{ident}.png'
        images[path] = url
        return path
    def dd_entry(group, ident, v):
        return {'id': int(ident), 'name': v['name'], 'iconUrl': icon(group, ident, f'{DD}cdn/{version}/img/{group}/{v["image"]["full"]}')}
    champs = {v['key']: {**dd_entry('champion', v['key'], v), 'alias': v['id']} for v in resource('champion')['data'].values()}
    items = {i: dd_entry('item', i, v) for i,v in resource('item')['data'].items()}
    spells = {v['key']: dd_entry('spell', v['key'], v) for v in resource('summoner')['data'].values()}
    kiwi = resource('kiwi.bin')
    strings = resource('lol.stringtable')['entries']
    defs = {str(v['AugmentPlatformId']):v for v in kiwi.values() if isinstance(v, dict) and v.get('__type') == 'AugmentData' and 'AugmentPlatformId' in v}
    local = {str(v['id']):v for v in resource('cherry-augments')}
    audit = {}
    augment = {}
    for i, meta in tables['augments'].items():
        definition = defs[i]
        k = definition['DescriptionTra'].lower()
        raw = strings[k]
        spell = kiwi.get(definition.get('RootSpell'), {}).get('mSpell', {})
        values = {v['name'].lower():v.get('values', []) for v in spell.get('DataValues', []) if 'name' in v}
        # Only static calculations with recognized, fully constant formula parts.
        calculations = {name.lower(): value for name, value in spell.get('mSpellCalculations', {}).items()}
        def constant_calculation(name):
            calc = calculations.get(name)
            if not calc or calc.get('__type') != 'GameCalculation' or calc.get('mMultiplier') is not None:
                return None
            parts = calc.get('mFormulaParts', [])
            if not parts:
                return None
            result = 0
            for part in parts:
                kind = part.get('__type')
                if kind == 'NumberCalculationPart' and isinstance(part.get('mNumber'), (float, int)):
                    result += part['mNumber']
                elif kind == 'NamedDataValueCalculationPart':
                    data = values.get(part.get('mDataValue', '').lower(), [])
                    if not data or len(set(data)) != 1:
                        return None
                    result += data[0]
                else:
                    return None
            return result, bool(calc.get('mDisplayAsPercent'))
        unresolved, resolved = [], []
        def variable(match):
            token = match[1]
            parts = re.fullmatch(r'([\w.]+)(?:\*(\d+))?', token)
            data = values.get(parts[1].lower(), []) if parts else []
            if data and len(set(data)) == 1 and isinstance(data[0], (int, float)):
                number = data[0] * int(parts[2] or 1)
                resolved.append(token)
                return f'{number:.7g}'
            calc = constant_calculation(parts[1].lower()) if parts and not parts[2] else None
            if calc is not None:
                number, percent = calc
                resolved.append(token)
                suffix = '%' if percent and match.string[match.end():match.end()+1] != '%' else ''
                return f'{number * (100 if percent else 1):.7g}{suffix}'
            unresolved.append(token)
            return '[수치 미확인]'
        def translation(match, depth=0):
            token = match[1].strip()
            value = strings.get(token.lower())
            if value is None or depth >= 5 or value.strip() == match[0]:
                unresolved.append(token)
                return '[용어 미확인]'
            return re.sub(r'\{\{\s*([^{}]+?)\s*\}\}', lambda m: translation(m, depth + 1), value)
        text = re.sub(r'\{\{\s*([^{}]+?)\s*\}\}', translation, raw)
        text = re.sub(r'@([^@]+)@', variable, text)
        text = re.sub(r'\{\{[^{}]*\}\}|@[^@]*@', '[값 미확인]', text)
        text = re.sub(r'%i:[^%]+%', '', text)
        text = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', '\n', text, flags=re.I)))
        path = local[i]['augmentSmallIconPath'].lower().replace('/lol-game-data/assets/', '')
        img = f'{CD}{patch}/plugins/rcp-be-lol-game-data/global/default/{path}'
        augment[i] = {'id':int(i), 'name':local[i]['nameTRA'], 'rarityName':meta['rarity'], 'rarityDisplayName':{'silver':'실버','gold':'골드','prismatic':'프리즘'}[meta['rarity']], 'description':text, 'descriptionVersion':version, 'iconUrl':icon('augment', i, img)}
        assert definition.get('AugmentTooltipTra', '').lower() in strings, f'Missing tooltip key: {i}'
        audit[i] = {'name':local[i]['nameTRA'], 'key':k, 'raw':raw, 'tooltipKey':definition.get('AugmentTooltipTra', '').lower(), 'text':text, 'resolved':resolved, 'unresolved':unresolved}
    def stats(v, denominator=None):
        return {'games':v['games'], 'winRate':v['win_rate'], 'wins':v['wins'], 'pickRate':v['games']/denominator if denominator else None, 'lowSample':v['low_sample']}
    def equipment(i, source, denom, boots):
        rows = []
        for item, v in tables[source][i].items():
            if ('Boots' in tables['item_metadata'].get(item, {}).get('types', [])) != boots:
                continue
            row = items[item]
            rows.append({**row, 'stats':stats(v, tables[denom][i]['games'])})
        return sorted(rows, key=lambda r: (-r['stats']['games'], r['id']))
    champions = []
    for i, hero in tables['heroes'].items():
        rows = []
        for rarity in ['silver', 'gold', 'prismatic']:
            ranked = sorted(((a,v) for a,v in tables['hero_augments'][i].items() if augment[a]['rarityName'] == rarity), key=lambda pair:(-pair[1]['games'], int(pair[0])))
            rank = 0
            for a,v in ranked:
                if not v['low_sample']:
                    rank += 1
                rows.append({**augment[a], 'stats':{'games':v['games'], 'rank':rank if not v['low_sample'] else None, 'lowSample':v['low_sample']}})
        builds = [{**b, 'items':[items[item] for item in b['items']]} for b in tables['core_builds'].get(i, [])]
        pairs = sorted(((key,v) for key,v in tables['hero_spells'][i].items() if not v['low_sample']), key=lambda pair:-pair[1]['games'])
        champions.append({**champs[i], 'stats':stats(hero), 'augments':rows, 'builds':builds, 'spells':[{'items':[spells[j] for j in key.split('+')], 'games':v['games']} for key,v in pairs[:2]], 'items':equipment(i,'hero_items','equipment_recommendation_heroes',False), 'boots':equipment(i,'hero_item_holdings','equipment_heroes',True)})
    # Only download icons actually referenced in the output.
    data = {'schema':1, 'version':latest, 'meta':tables['meta'], 'gameVersion':version, 'champions':champions}
    serialized = json.dumps(data)
    required = [(path,url) for path,url in images.items() if path in serialized]
    failures = []
    def asset(entry):
        path,url = entry
        try:
            download(url, ROOT / path)
        except Exception as error:
            failures.append((path, str(error)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        list(pool.map(asset, required))
    if failures:
        raise RuntimeError(f'Incomplete image cache ({len(failures)}): {failures[:5]}')
    write_json(ROOT / 'data/augment-audit.json', audit)
    write_json(ROOT / 'data/version.json', latest)
    # Store shared metadata once; avoid repeating Korean descriptions for every champion.
    data['augmentCatalog'] = augment
    data['itemCatalog'] = {i:v for i,v in items.items() if v['iconUrl'] in serialized}
    for champion in champions:
        champion['augments'] = [{'id': row['id'], 'stats': row['stats']} for row in champion['augments']]
        for key in ['items', 'boots']:
            champion[key] = [{'id': row['id'], 'stats': row['stats']} for row in champion[key]]
        for build in champion['builds']:
            build['items'] = [item['id'] for item in build['items']]
    data['iconData'] = {path: 'data:image/png;base64,' + base64.b64encode((ROOT / path).read_bytes()).decode('ascii') for path, _ in required}
    write_json(ROOT / 'data/mayhem-data.js', data, 'window.MAYHEM_DATA = ', ';\n')
    print(f'Champions {len(champions)}, builds {sum(len(c["builds"]) for c in champions)}, augments {len(audit)}, descriptions with variables {sum(bool(a["resolved"] or a["unresolved"]) for a in audit.values())}, fully resolved {sum(bool(a["resolved"]) and not a["unresolved"] for a in audit.values())}, unresolved {sum(bool(a["unresolved"]) for a in audit.values())}, icons {len(required)-len(failures)}/{len(required)}')
    print('Image failures:', failures[:15])


if __name__ == '__main__':
    main()
