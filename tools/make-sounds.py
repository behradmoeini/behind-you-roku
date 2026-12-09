# Makes the game's sound effects as small WAV files (sounds/*.wav), with the Python standard library only.
import math, random, struct, wave, os
RATE = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'sounds')
os.makedirs(OUT, exist_ok=True)
random.seed(3)

def write(name, s, gain=0.85):
    peak = max(1e-9, max(abs(x) for x in s))
    k = gain / peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x * k)) * 32767)) for x in s))
    print('sounds/%s.wav' % name)

def tone(f, dur, decay=8.0, harm=(1, .5, .25), attack=0.005, bend=0.0):
    out = []
    for i in range(int(dur * RATE)):
        t = i / RATE
        env = min(1, t / attack) * math.exp(-t * decay)
        ff = f * (1 + bend * t)
        out.append(env * sum(a * math.sin(2 * math.pi * ff * (h + 1) * t) for h, a in enumerate(harm)))
    return out

def mix(*parts):
    n = max(len(p[1]) + int(p[0] * RATE) for p in parts)
    out = [0.0] * n
    for at, s, g in parts:
        i0 = int(at * RATE)
        for i, x in enumerate(s): out[i0 + i] += x * g
    return out

# correct: a bright rising marimba pair
write('correct', mix((0, tone(784, .35, 9, (1, .3, .12)), 1), (.09, tone(1175, .5, 7, (1, .3, .1)), 1)))
# skip: a soft falling swoosh
sw = []
for i in range(int(.28 * RATE)):
    t = i / RATE; f = 700 - 1500 * t
    sw.append(math.sin(2 * math.pi * f * t) * math.exp(-t * 10) * .6 + random.uniform(-1, 1) * .25 * math.exp(-t * 14))
write('skip', sw, .6)
# tick for the last seconds
write('tick', tone(1500, .06, 60, (1, .2)), .5)
# countdown beeps and go
write('beep', tone(660, .22, 10, (1, .4, .1)), .7)
write('go', mix((0, tone(988, .5, 5, (1, .4, .2)), 1), (0, tone(1319, .5, 5, (1, .3)), .6)), .8)
# time up: a friendly buzzer (two detuned square-ish tones)
bz = []
for i in range(int(.9 * RATE)):
    t = i / RATE; env = min(1, t / .01) * (1 if t < .7 else math.exp(-(t - .7) * 20))
    bz.append(env * (math.copysign(1, math.sin(2 * math.pi * 196 * t)) * .5 + math.copysign(1, math.sin(2 * math.pi * 207 * t)) * .5) * .5)
write('buzzer', bz, .55)
# menu move and select
write('move', tone(1046, .05, 70, (1, .3)), .35)
write('select', mix((0, tone(880, .12, 25, (1, .3)), 1), (.05, tone(1320, .16, 20, (1, .3)), .8)), .55)
# fanfare for the winner
notes = [(0, 523), (.14, 659), (.28, 784), (.42, 1046), (.62, 784), (.76, 1046)]
write('fanfare', mix(*[(at, tone(f, .6 if i == len(notes) - 1 else .3, 5, (1, .5, .3, .15)), 1) for i, (at, f) in enumerate(notes)]), .8)
