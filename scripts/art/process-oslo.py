"""Game-ready copies of the Oslo art (run: python3 -I scripts/art/process-oslo.py).
Roofs: art-source/landmarks-oslo/lm_osl_*.png -> public/art/landmarks/ (max 640 px, 192 colours) + manifest entries.
Key art: art-source/landmarks-oslo/keyart_oslo.png -> public/art/keyart/keyart_oslo_1280.png (16:9 crop, 1280x720) + art manifest entry."""
import glob, json, os
from PIL import Image

LM = 'public/art/landmarks'
mf_path = f'{LM}/manifest.json'
mf = json.load(open(mf_path))
total = 0
for f in sorted(glob.glob('art-source/landmarks-oslo/lm_osl_*.png')):
    key = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGB')
    s = 640 / max(im.size)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im = im.quantize(192, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out = f'{LM}/{key}.png'
    im.save(out, optimize=True)
    total += os.path.getsize(out)
    mf['landmarks'][key] = {'game': f'art/landmarks/{key}.png', 'src': f'art-source/landmarks-oslo/{key}.png', 'w': im.width, 'h': im.height, 'opaque': True}
    print(key, im.size, os.path.getsize(out) // 1024, 'KB')
mf['landmarks'] = dict(sorted(mf['landmarks'].items()))
json.dump(mf, open(mf_path, 'w'), indent=2)

ka = Image.open('art-source/landmarks-oslo/keyart_oslo.png').convert('RGB')
h = round(ka.width * 9 / 16)
top = (ka.height - h) // 2
ka = ka.crop((0, top, ka.width, top + h)).resize((1280, 720), Image.LANCZOS).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
ka.save('public/art/keyart/keyart_oslo_1280.png', optimize=True)
total += os.path.getsize('public/art/keyart/keyart_oslo_1280.png')
am_path = 'public/art/manifest.json'
am = json.load(open(am_path))
am['keyart']['oslo'] = {'src': 'art-source/landmarks-oslo/keyart_oslo.png', 'game': 'art/keyart/keyart_oslo_1280.png', 'raw': 'art-source/landmarks-oslo/keyart_oslo.png'}
json.dump(am, open(am_path, 'w'), indent=2)
print('total shipped', total // 1024, 'KB')
