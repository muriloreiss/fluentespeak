# Gera áudios neurais (Kokoro) para as frases do Fluente 2027 e o índice data/audio.json.
# Uso:  python tools/gen-audio.py            (gera o que falta)
#       python tools/gen-audio.py --test 10  (gera só 10 para medir a velocidade)
# Requer: pip install kokoro-onnx soundfile  |  ffmpeg no PATH  |  modelos em %LOCALAPPDATA%\Fluente2027-dev\kokoro
import json, os, sys, time, shutil, subprocess, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
OUT = ROOT / 'audio'
MODELS = pathlib.Path(os.environ.get('LOCALAPPDATA', '.')) / 'Fluente2027-dev' / 'kokoro'
# Vozes por sotaque: [principal, segunda (personagens), terceira]
VOICES = {'us': ['af_heart', 'am_michael', 'af_bella'], 'gb': ['bf_emma', 'bm_george', 'bf_isabella'], 'pt': ['pf_dora']}
LANG = {'us': 'en-us', 'gb': 'en-gb', 'pt': 'pt-br'}

def fnv(s):
    # FNV-1a 32 bits sobre unidades UTF-16 (igual ao hash() do app em JavaScript)
    h = 0x811c9dc5
    b = s.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, '08x')

def load(name):
    p = DATA / name
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else []

def collect():
    """Retorna {(accent, voiceIndex): set(textos)}"""
    jobs = {}
    def add(text, idxs=(0,), accents=('us', 'gb')):
        if not text or not text.strip():
            return
        for a in accents:
            for i in idxs:
                jobs.setdefault((a, i), set()).add(text.strip())
    course = json.loads((DATA / 'course.json').read_text(encoding='utf-8'))
    for lv in course['levels']:
        for m in lv['modules']:
            mod = json.loads((DATA / 'm' / f"{m['id']}.json").read_text(encoding='utf-8'))
            for l in mod['lessons']:
                for it in l['items']:
                    add(it['en'])
                    add(it['pt'], accents=('pt',))
                if l.get('g'):
                    for ex in l['g'].get('e', []):
                        add(ex[0])
    for p in load('packs.json'):
        for it in p['items']:
            add(it['en'])
            add(it['pt'], accents=('pt',))
    for d in load('dialogs.json'):
        for n in d['nodes'].values():
            add(n['en'], idxs=(0, 1))
            for o in n['opts']:
                add(o['en'])
    for r in load('readings.json'):
        for para in r['paras']:
            for s in para:
                add(s['en'])
    for l in load('listening.json'):
        speakers = []
        for ln in l['lines']:
            if ln['s'] not in speakers:
                speakers.append(ln['s'])
        for ln in l['lines']:
            add(ln['en'], idxs=(speakers.index(ln['s']) % 3,))
    for u in load('pron.json'):
        for w in u.get('say', []):
            add(w)
        for pr in u.get('pairs', []):
            for w in pr:
                add(w)
        for s in u.get('sentences', []):
            add(s['en'])
    for e in load('errors.json'):
        add(e['right'])
    pl = load('placement.json')
    for lvl in (pl.values() if isinstance(pl, dict) else []):
        for q in lvl:
            if q.get('audio'):
                add(q['audio'])
    return jobs

def main():
    test = int(sys.argv[sys.argv.index('--test') + 1]) if '--test' in sys.argv else 0
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        sys.exit('ffmpeg não encontrado no PATH')
    from kokoro_onnx import Kokoro
    k = Kokoro(str(MODELS / 'kokoro-v1.0.onnx'), str(MODELS / 'voices-v1.0.bin'))
    jobs = collect()
    todo = []
    for (accent, idx), texts in sorted(jobs.items()):
        voice = VOICES[accent][idx % len(VOICES[accent])]
        (OUT / voice).mkdir(parents=True, exist_ok=True)
        for t in sorted(texts):
            f = OUT / voice / f'{fnv(t)}.mp3'
            if not f.exists():
                todo.append((voice, LANG[accent], t, f))
    if test:
        todo = todo[:test]
    print(f'Frases a gerar: {len(todo)}', flush=True)
    t0, audio_s = time.time(), 0.0
    for n, (voice, lang, text, f) in enumerate(todo, 1):
        try:
            samples, sr = k.create(text, voice=voice, speed=1.0, lang=lang)
        except Exception as e:
            print(f'ERRO {voice}: {text!r}: {e}', flush=True)
            continue
        audio_s += len(samples) / sr
        tmp = f.with_suffix('.tmp.mp3')
        r = subprocess.run([ffmpeg, '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', 'pipe:0',
                            '-codec:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1', str(tmp)],
                           input=samples.astype('float32').tobytes(), capture_output=True)
        if r.returncode == 0:
            tmp.replace(f)
        else:
            print('ERRO ffmpeg', r.stderr.decode(errors='ignore')[:200], flush=True)
        if n % 50 == 0 or n == len(todo):
            el = time.time() - t0
            print(f'{n}/{len(todo)}  {el/60:.1f} min  (fator {el/max(audio_s,1e-6):.2f}x)', flush=True)
    # Índice com os áudios que existem de fato
    index = {'voices': {}}
    for vdir in sorted(p for p in OUT.iterdir() if p.is_dir()):
        index['voices'][vdir.name] = sorted(p.stem for p in vdir.glob('*.mp3') if '.tmp' not in p.name)
    (DATA / 'audio.json').write_text(json.dumps(index, separators=(',', ':')), encoding='utf-8')
    total = sum(len(v) for v in index['voices'].values())
    print(f'Índice: {total} áudios em {len(index["voices"])} vozes. Pronto.', flush=True)

if __name__ == '__main__':
    main()
