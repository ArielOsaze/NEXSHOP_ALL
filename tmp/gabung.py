import json, os

hasil = []
for f in ['tmp/hasil-sisa12.json', 'tmp/hasil-perbaiki.json', 'tmp/hasil-mpl-lima.json']:
    if os.path.exists(f):
        d = json.load(open(f, encoding='utf-8'))
        for x in d:
            if x.get('status') == 'ok':
                # Buang yg sudah terbukti melenceng (hutan kota & anjing pelacak)
                if x['id'] in (518, 834):
                    continue
                hasil.append(x)

seen = {}
for x in hasil:
    seen[x['id']] = x
hasil = list(seen.values())

json.dump(hasil, open('tmp/hasil-gabung.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)

print(f"  digabung: {len(hasil)} berita")
for x in sorted(hasil, key=lambda y: y['id']):
    print(f"    [{x['id']}] {x['gambarBaru']}  {x['judul'][:52]}")
