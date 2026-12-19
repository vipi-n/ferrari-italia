import json
import os
import urllib.request
from pathlib import Path

ROOT = Path('/Users/vipin/Desktop/Neon/ferrari-italia/public/assets')
for sub in ['hdris', 'textures', 'models']:
    (ROOT / sub).mkdir(parents=True, exist_ok=True)

HEADERS = {'User-Agent': 'FerrariItaliaBuilder/1.0'}

def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())

def download(url: str, dest: Path):
    if dest.exists() and dest.stat().st_size > 1024:
        print(f'  [cached] {dest.relative_to(ROOT)}')
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as r:
        data = r.read()
    dest.write_bytes(data)
    print(f'  [ok] {dest.relative_to(ROOT)} ({len(data)//1024} KB)')

# 1. Real Photographed 2K HDRI Skies (Golden Hour, Riviera Noon, Positano Dusk)
HDRIS = {
    'golden.hdr': ('belfast_sunset_puresky', '2k'),
    'noon.hdr': ('kloofendal_43d_clear_puresky', '2k'),
    'dusk.hdr': ('qwantani_dusk_2_puresky', '2k'),
}

print('=== Downloading 2K HDRI Skies ===')
for out_name, (asset_id, res) in HDRIS.items():
    info = fetch_json(f'https://api.polyhaven.com/files/{asset_id}')
    url = info['hdri'][res]['hdr']['url']
    download(url, ROOT / 'hdris' / out_name)

# 2. Real Photographed 1K/2K PBR Texture Sets (JPG for fast browser loading, crisp photorealism!)
TEXTURES = {
    'asphalt': ('asphalt_02', '2k'),
    'cliff': ('cliff_side', '2k'),
    'stone': ('castle_wall_varriation', '1k'),
    'roof': ('clay_roof_tiles_02', '1k'),
    'plaster': ('painted_plaster_wall', '1k'),
}

print('=== Downloading Photographed PBR Texture Sets ===')
for folder, (asset_id, res) in TEXTURES.items():
    info = fetch_json(f'https://api.polyhaven.com/files/{asset_id}')
    tdir = ROOT / 'textures' / folder
    for map_key, out_key in [('Diffuse', 'diff.jpg'), ('nor_gl', 'nor.jpg'), ('Rough', 'rough.jpg')]:
        if map_key in info and res in info[map_key]:
            fmt = 'jpg' if 'jpg' in info[map_key][res] else list(info[map_key][res].keys())[0]
            url = info[map_key][res][fmt]['url']
            download(url, tdir / out_key)
        else:
            print(f'  [warn] missing {map_key} for {asset_id}')

# 3. Real 3D Photogrammetry GLTF Models (Rocks, Trees, Shrubs, European Street Lamp!)
MODELS = [
    ('rock_face_01', '1k'),
    ('pine_tree_01', '1k'),
    ('tree_small_02', '1k'),
    ('shrub_01', '1k'),
    ('street_lamp_01', '1k'),
]

print('=== Downloading Real 3D Photogrammetry GLTF Models ===')
for asset_id, res in MODELS:
    info = fetch_json(f'https://api.polyhaven.com/files/{asset_id}')
    gltf_root = info['gltf'][res]['gltf']
    mdir = ROOT / 'models' / asset_id
    download(gltf_root['url'], mdir / f'{asset_id}.gltf')
    for rel_path, inc in gltf_root.get('include', {}).items():
        download(inc['url'], mdir / rel_path)

print('ALL POLY HAVEN CC0 ASSETS READY!')
