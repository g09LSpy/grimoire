"""Builds the painted map stamps into public/art/stamps.

    pip install bpy numpy scipy pillow      (bpy is Blender as a library)
    python scripts/stamps/make.py [name ...] [--sheet picture.png] [--part 0/2]

Without names it makes all of them. The same code always gives the same stamps."""
import argparse
import json
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(__file__))
import forge
import models
from paint import paint
from PIL import Image

HOME = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(HOME, 'public', 'art', 'stamps')
RENDER, STORE = 512, 320


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument('names', nargs='*')
    ask.add_argument('--sheet')
    ask.add_argument('--out', default=OUT)
    ask.add_argument('--part', default='0/1')
    ask.add_argument('--one', action='store_true', help='only the first variant')
    a = ask.parse_args()
    os.makedirs(a.out, exist_ok=True)
    part, parts = map(int, a.part.split('/'))
    jobs = [(s, i) for s in models.STAMPS if not a.names or s['name'] in a.names for i in range(1 if a.one else s['count'])]
    made = []
    for s, i in jobs[part::parts]:
        t = time.time()
        forge.reset()
        b = forge.Build(i + sum(map(ord, s['name'])) * 100)
        b.seed = i
        s['fn'](b)
        with tempfile.TemporaryDirectory() as d:
            span, depth = forge.shoot(b, d + '/x', s['view'], RENDER)
            img = paint(d + '/x', None, RENDER, depth, span, **s['look'])
        img = img.resize((STORE, STORE), Image.LANCZOS)
        name = f"{s['name']}-{i + 1}"
        img.save(os.path.join(a.out, name + '.webp'), quality=84, alpha_quality=88, method=6)
        made.append((name, img))
        print('made', name, round(time.time() - t, 1), flush=True)
    if a.sheet:
        n = 8
        W = Image.new('RGB', (n * 200, (len(made) + n - 1) // n * 200), '#a9b07a')
        for k, (_, im) in enumerate(made):
            im = im.resize((200, 200))
            W.paste(im, (k % n * 200, k // n * 200), im)
        W.save(a.sheet)


# What earlier versions of the app draw in place of a painted stamp. They know only the engravings.
ENGRAVINGS = {
    'peak': 'plate-dry-peak', 'snowpeak': 'plate-snow-peak', 'range': 'plate-high-pass', 'ashpeak': 'crag-01',
    'volcano': 'plate-ash-cone', 'mesa': 'mesa-01', 'hills': 'bluff-01', 'dunes': 'bluff-02', 'crags': 'crag-02',
    'oak': 'plate-old-oak', 'pine': 'plate-frost-fir', 'snowpine': 'frostfire-01', 'autumn': 'maple-01',
    'blossom': 'cherry-01', 'deadtree': 'dead-01', 'palm': 'plate-fan-palm', 'jungle': 'kapok-01',
    'cypress': 'cypress-01', 'oakwood': 'plate-mixed-grove', 'pinewood': 'fir-01', 'snowwood': 'spruce-01',
    'autumnwood': 'maple-02', 'darkwood': 'cursed-01', 'cottage': 'plate-gabled-inn', 'manor': 'manor-01',
    'inn': 'inn-01', 'village': 'hall-01', 'chapel': 'chapel-01', 'temple': 'monastery-01', 'castle': 'plate-twin-citadel',
    'keep': 'keep-01', 'spire': 'plate-watch-spire', 'town': 'plate-walled-town', 'windmill': 'mill-01',
    'lighthouse': 'plate-watch-spire', 'ruin': 'keep-02', 'camp': 'camp-01', 'cave': 'arch-01', 'stones': 'runestone-01',
    'pyramid': 'mesa-02', 'farm': 'cottage-01', 'bridge': 'plate-plank-span', 'obelisk': 'runestone-02',
    'ship': 'plate-merchant-dhow', 'longship': 'longship-01', 'rowboat': 'rowboat-01', 'serpent': 'serpent-01',
    'canopy': 'plate-oak-crown', 'canopyfall': 'maple-03', 'pinetop': 'plate-spruce-crown', 'deadtop': 'dead-02',
    'bush': 'juniper-01', 'boulder': 'crag-03', 'rubble': 'crag-04', 'mushrooms': 'toadstool-01', 'crystals': 'spire-01',
    'log': 'petrified-01', 'campfire': 'camp-02', 'tent': 'camp-03', 'cart': 'warehouse-01',
    'pillar': 'idol-01', 'statue': 'idol-02', 'altar': 'altar-01', 'bones': 'danger-01', 'sarcophagus': 'sarcophagus-01',
    'brazier': 'brazier-01', 'circle': 'portal-01', 'trap': 'hazard-01', 'cage': 'jail-01', 'web': 'hazard-02',
    'stairs': 'ladder-01', 'anvil': 'smithy-01', 'hearth': 'brazier-02', 'cauldron': 'brazier-03', 'throne': 'altar-02',
}


def index():
    """The list the app reads, as a TypeScript module."""
    rows = [[s['name'], s['title'], s['group'], s['view'], s['size'], s['count'], s['tags'],
             ENGRAVINGS.get(s['name'], 'treasure-01')] for s in models.STAMPS]
    lines = ',\n'.join('  ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows)
    return f"""// Written by scripts/stamps/make.py --index. Do not edit by hand.
export type StampRow=[name:string,title:string,group:string,view:string,size:number,count:number,tags:string,engraving:string]
export const stampRows:StampRow[]=[
{lines}
]"""


if __name__ == '__main__':
    if sys.argv[1:] == ['--index']:
        with open(os.path.join(HOME, 'src', 'features', 'maps', 'stamp-index.ts'), 'w') as f:
            f.write(index() + '\n')
    else:
        main()
