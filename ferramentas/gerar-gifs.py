"""Desenha as animações padrão das rolagens em gifs/*.webp: python ferramentas/gerar-gifs.py [nome ...]
São originais, feitas só com contas, para o site não depender de GIF de ninguém. Precisa de Pillow e numpy."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

LARGURA, ALTURA, QUADROS, MS = 320, 180, 26, 55
X, Y = np.meshgrid(np.arange(LARGURA) - LARGURA / 2, np.arange(ALTURA) - ALTURA / 2)
RAIO, ANGULO = np.hypot(X, Y), np.arctan2(Y, X)
FUNDO = np.array([12, 22, 19]) / 255


def cor(hexa):
    return np.array([int(hexa[i : i + 2], 16) for i in (1, 3, 5)]) / 255


def suave(a, b, v):
    v = np.clip((v - a) / (b - a), 0, 1)
    return v * v * (3 - 2 * v)


def ponto(tela, x, y, tamanho, tinta, forca):
    """Bolinha de luz somada à tela, calculada só no pedaço que ela alcança."""
    alcance = int(tamanho * 3) + 1
    x0, x1 = max(0, int(x + LARGURA / 2) - alcance), min(LARGURA, int(x + LARGURA / 2) + alcance)
    y0, y1 = max(0, int(y + ALTURA / 2) - alcance), min(ALTURA, int(y + ALTURA / 2) + alcance)
    if x0 < x1 and y0 < y1 and forca > 0.01:
        brilho = np.exp(-((X[y0:y1, x0:x1] - x) ** 2 + (Y[y0:y1, x0:x1] - y) ** 2) / (2 * tamanho**2))
        tela[y0:y1, x0:x1] += brilho[..., None] * tinta * forca


def risco(tela, x0, y0, x1, y1, espessura, tinta, forca):
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy + 1e-6), 0, 1)
    distancia = np.hypot(X - x0 - t * dx, Y - y0 - t * dy)
    tela += (np.exp(-((distancia / espessura) ** 2)) + 0.35 * np.exp(-distancia / (espessura * 4)))[..., None] * tinta * forca


def anel(tela, raio, espessura, tinta, forca, onda=0):
    tela += np.exp(-(((RAIO + onda - raio) / espessura) ** 2))[..., None] * tinta * forca


def clarao(tela, tamanho, tinta, forca):
    tela += np.exp(-((RAIO / tamanho) ** 2))[..., None] * tinta * forca


def explosao(tela, t, sorteio, tintas, quantos=70, alcance=130, gravidade=0, tamanho=3.2):
    """Fagulhas que saem do centro. O sorteio é refeito igual a cada quadro."""
    for _ in range(quantos):
        angulo, veloz, nasce, qual, vida = sorteio.uniform(0, 2 * np.pi), sorteio.uniform(0.25, 1), sorteio.uniform(0, 0.12), sorteio.integers(len(tintas)), sorteio.uniform(0.5, 1)
        p = (t - nasce) / vida
        if 0 < p < 1:
            longe = alcance * veloz * (1 - (1 - p) ** 2.4)
            ponto(tela, np.cos(angulo) * longe, np.sin(angulo) * longe * 0.75 + gravidade * p * p, tamanho * (1.3 - p), tintas[qual], (1 - p) ** 1.3)


def nuvem(t, sorteio, sobe=0, escala=26, quantas=9):
    """Fumaça: soma de ondas que se deslocam."""
    soma = np.zeros_like(X)
    for i in range(quantas):
        direcao, fase, giro = sorteio.uniform(0, 2 * np.pi), sorteio.uniform(0, 2 * np.pi), sorteio.choice([-1, 1])
        k = (1 + i * 0.45) / escala
        soma += np.sin((X * np.cos(direcao) + (Y + sobe * t) * np.sin(direcao)) * k + fase + giro * 2 * np.pi * t) / (1 + i * 0.35)
    return suave(-1.5, 3, soma)


def fogo(tela, t, s):
    fumaca = nuvem(t, s, sobe=150, escala=15)
    bola = 95 * suave(0, 0.3, t) + 18 * t
    calor = np.clip(1.25 - RAIO / (bola + 1), 0, 1) * (0.35 + fumaca) * (1 - suave(0.45, 1, t))
    tela += (calor * 1.6)[..., None] * cor('#ff5a14') + (calor**2 * 1.5)[..., None] * cor('#ffc23c') + (calor**4 * 1.2)[..., None]
    explosao(tela, t, s, [cor('#ff8c28'), cor('#ffd25a'), cor('#ff5010')], 70, 165, 20)


def frio(tela, t, s):
    abre = suave(0, 0.35, t)
    some = 1 - suave(0.62, 1, t)
    for i in range(6):
        a = i * np.pi / 3 + 0.12
        ponta = 82 * abre
        risco(tela, 0, 0, np.cos(a) * ponta, np.sin(a) * ponta, 1.9, cor('#9be1ff'), 0.9 * some)
        for onde in (0.45, 0.7):
            if abre > onde:
                x, y, galho = np.cos(a) * 82 * onde, np.sin(a) * 82 * onde, 24 * (abre - onde) / (1 - onde)
                for lado in (-0.9, 0.9):
                    risco(tela, x, y, x + np.cos(a + lado) * galho, y + np.sin(a + lado) * galho, 1.4, cor('#c8f0ff'), 0.7 * some)
    clarao(tela, 46, cor('#4aa8ff'), 0.7 * some * abre)
    explosao(tela, t, s, [cor('#d8f6ff'), cor('#7ccfff')], 60, 160, 25, 2.2)


def eletrico(tela, t, s):
    for golpe in range(3):
        inicio = golpe * 0.27
        p = (t - inicio) / 0.24
        x = s.uniform(-70, 70)
        pontos = [(x + s.uniform(-26, 26), y) for y in np.linspace(-95, 62, 9)]
        galho = [(pontos[4][0] + i * s.uniform(10, 20) * (1 if x < 0 else -1), pontos[4][1] + i * 16) for i in range(4)]
        if 0 <= p < 1:
            forca = (1 - p) * (0.55 + 0.45 * np.cos(p * 25))
            for lista, grossura in ((pontos, 2.2), (galho, 1.3)):
                for (a, b), (c, d) in zip(lista, lista[1:]):
                    risco(tela, a, b, c, d, grossura, cor('#a9d2ff'), 0.9 * forca)
            ponto(tela, pontos[-1][0], 62, 20, cor('#fff3a8'), 1.4 * forca)
            tela += 0.12 * forca * cor('#8fb8ff')


def gotas(tela, t, s, tintas, quantos=46):
    for _ in range(quantos):
        angulo, veloz, nasce, qual, grande = s.uniform(-np.pi, 0), s.uniform(60, 150), s.uniform(0, 0.25), s.integers(len(tintas)), s.uniform(2.5, 6.5)
        p = (t - nasce) / 0.72
        if 0 < p < 1:
            ponto(tela, np.cos(angulo) * veloz * p, 30 + np.sin(angulo) * veloz * p * 1.1 + 150 * p * p, grande * (1.1 - 0.5 * p), tintas[qual], 1.1 * (1 - p**3))


def acido(tela, t, s):
    poca = np.exp(-((X / (95 * suave(0, 0.4, t) + 1)) ** 2) - ((Y - 45) / 17) ** 2) * (0.6 + 0.6 * nuvem(t, s, escala=12)) * (1 - suave(0.75, 1, t))
    tela += poca[..., None] * cor('#8ddb1c')
    gotas(tela, t, s, [cor('#b6f02a'), cor('#6fc414'), cor('#e2ff70')])


def veneno(tela, t, s):
    fumaca = nuvem(t, s, sobe=70, escala=22)
    corpo = np.exp(-((X / (60 + 60 * t)) ** 2) - ((Y + 25 * t) / (38 + 28 * t)) ** 2) * fumaca * np.sin(np.pi * t) ** 0.7
    tela += (corpo * 1.5)[..., None] * cor('#3f9a35') + (corpo**2 * 1.3)[..., None] * cor('#a35bd0')
    for _ in range(18):
        x, y, nasce, grande = s.uniform(-85, 85), s.uniform(10, 60), s.uniform(0, 0.5), s.uniform(3, 8)
        p = (t - nasce) / 0.5
        if 0 < p < 1:
            tela += (np.exp(-(((np.hypot(X - x, Y - y + 85 * p) - grande) / 1.3) ** 2)) * np.sin(np.pi * p))[..., None] * cor('#a8ee7c')


def necrotico(tela, t, s):
    giro = np.sin(ANGULO * 3 + RAIO * 0.07 + t * 4 * np.pi)
    forca = np.sin(np.pi * t) ** 0.6
    corpo = suave(-0.2, 1, giro) * np.exp(-((RAIO - 48 * (1 - 0.5 * t)) / 42) ** 2) * forca
    tela += (corpo * 0.95)[..., None] * cor('#7a2bbd') + (corpo**3)[..., None] * cor('#62e08d') * 0.8
    for _ in range(50):
        a, longe, nasce = s.uniform(0, 2 * np.pi), s.uniform(80, 165), s.uniform(0, 0.45)
        p = (t - nasce) / 0.5
        if 0 < p < 1:
            r = longe * (1 - p) ** 1.4
            ponto(tela, np.cos(a + 2 * p) * r, np.sin(a + 2 * p) * r * 0.75, 2.2, cor('#7df0a4'), 0.8 * np.sin(np.pi * p))
    tela *= (1 - 0.92 * np.exp(-((RAIO / (20 + 8 * forca)) ** 2)))[..., None]


def radiante(tela, t, s):
    forca = np.sin(np.pi * t) ** 0.7
    raios = suave(0.1, 1, np.cos(ANGULO * 7 + t * 1.8)) + 0.6 * suave(0.2, 1, np.cos(ANGULO * 11 - t * 2.6))
    tela += (raios * np.exp(-RAIO / (30 + 75 * forca)) * forca)[..., None] * cor('#ffcf52')
    clarao(tela, 26 + 16 * forca, cor('#fff4c9'), 1.5 * forca)
    explosao(tela, t, s, [cor('#ffe9a0'), cor('#ffc93c')], 45, 160, -20, 2)


def psiquico(tela, t, s):
    onda = 9 * np.sin(ANGULO * 5 + t * 2 * np.pi) + 5 * np.sin(ANGULO * 9 - t * 4 * np.pi)
    for i in range(4):
        p = (t + i / 4) % 1
        anel(tela, 12 + 125 * p, 4.5, cor('#ff6ad5' if i % 2 else '#a66bff'), 0.95 * np.sin(np.pi * p), onda * (0.4 + p))
    clarao(tela, 24 + 5 * np.sin(t * 4 * np.pi), cor('#ff9ae6'), 0.95)


def energia(tela, t, s):
    carga = suave(0, 0.45, t)
    solta = suave(0.45, 1, t)
    clarao(tela, 14 + 20 * carga, cor('#bfa2ff'), 1.6 * carga * (1 - solta))
    clarao(tela, 60, cor('#5a49ff'), 0.6 * carga * (1 - solta))
    for i in range(24):
        a, longe = s.uniform(0, 2 * np.pi), s.uniform(60, 130)
        if t < 0.45:
            ponto(tela, np.cos(a) * longe * (1 - carga), np.sin(a) * longe * (1 - carga), 2.2, cor('#d9ceff'), 0.9)
    if solta > 0:
        anel(tela, 150 * solta, 9 * (1 - solta) + 2, cor('#8f7bff'), 1.3 * (1 - solta))
        anel(tela, 105 * solta, 5, cor('#d3f0ff'), 0.9 * (1 - solta))


def trovejante(tela, t, s):
    for i in range(4):
        p = (t - i * 0.15) / 0.55
        if 0 < p < 1:
            anel(tela, 165 * p, 7 * (1 - p) + 2, cor('#cfe4ff' if i % 2 else '#7fa8e8'), 1.2 * (1 - p), 3.5 * np.sin(ANGULO * 14 + t * 30))
    clarao(tela, 30, cor('#e8f2ff'), 1.5 * (1 - suave(0, 0.35, t)))
    tremor = 0.1 * (1 - suave(0, 0.7, t))
    tela += tremor * suave(0.4, 1, nuvem(t * 3, s))[..., None] * cor('#9fc1f5')


def cortante(tela, t, s):
    for inicio, sentido in ((0.0, 1), (0.34, -1)):
        p = (t - inicio) / 0.5
        if 0 < p < 1:
            curva = Y - sentido * (X * 0.42) + 0.0016 * X**2 - 10
            frente = -190 + 420 * suave(0, 0.45, p)
            alcance = suave(frente - 210, frente - 20, X * sentido) * (1 - suave(frente - 20, frente, X * sentido))
            fio = np.exp(-((curva / (1.5 + 5 * np.clip(1 - np.abs(X) / 140, 0, 1))) ** 2)) * alcance * (1 - suave(0.4, 1, p))
            tela += (fio * 1.7)[..., None] * cor('#eef6ff') + (np.exp(-np.abs(curva) / 13) * alcance * (1 - suave(0.4, 1, p)) * 0.4)[..., None] * cor('#ff4d5e')
    explosao(tela, t, s, [cor('#ff5868'), cor('#ffe3e6')], 34, 120, 45, 1.8)


def perfurante(tela, t, s):
    vai = suave(0, 0.22, t)
    some = 1 - suave(0.3, 0.75, t)
    risco(tela, -175, 0, -175 + 185 * vai, 0, 2.6, cor('#f2f7ff'), 1.1 * some)
    if t > 0.18:
        p = (t - 0.18) / 0.82
        for i in range(9):
            a = i * 2 * np.pi / 9 + 0.2
            risco(tela, 10 + np.cos(a) * 14 * p, np.sin(a) * 14 * p, 10 + np.cos(a) * (18 + 62 * suave(0, 0.35, p)), np.sin(a) * (18 + 62 * suave(0, 0.35, p)), 1.7, cor('#ffd9a0'), 0.8 * (1 - p) ** 1.6)
        ponto(tela, 10, 0, 13, cor('#ffffff'), 1.8 * (1 - suave(0, 0.5, p)))
    explosao(tela, max(0, t - 0.18), s, [cor('#ffb45e'), cor('#ff5a5a')], 30, 110, 40, 1.8)


def concussao(tela, t, s):
    dente = np.abs(((ANGULO + 0.2) * 11 / (2 * np.pi)) % 1 - 0.5) * 2  # estrela de quadrinho, de pontas retas
    pontas = 0.72 + 0.62 * dente**1.5 * (1 + 0.25 * np.sin(ANGULO * 3 + 1))
    cresce = 74 * suave(0, 0.18, t)
    some = 1 - suave(0.35, 0.8, t)
    estrela = suave(1.06, 0.92, RAIO / (cresce * pontas + 1))
    miolo = suave(1.06, 0.9, RAIO / (cresce * pontas * 0.6 + 1))
    tela += (estrela * some)[..., None] * cor('#e98a1f') + (miolo * some)[..., None] * cor('#7a6a30')
    if t > 0.1:
        anel(tela, 170 * (t - 0.1), 6, cor('#d9c7a4'), 0.8 * (1 - t))
    explosao(tela, t, s, [cor('#bfa57a'), cor('#8d7650')], 44, 150, 75, 3)


def cura(tela, t, s):
    clarao(tela, 80, cor('#2f8f5b'), 0.55 * np.sin(np.pi * t))
    for i in range(15):
        x, y, nasce, grande = s.uniform(-120, 120), s.uniform(15, 80), i / 15 * 0.55, s.uniform(5, 11)
        p = (t - nasce) / 0.45
        if 0 < p < 1:
            dx, dy = np.abs(X - x), np.abs(Y - y + 105 * p)
            cruz = np.maximum(suave(grande * 0.42, grande * 0.2, dx) * suave(grande, grande * 0.8, dy), suave(grande * 0.42, grande * 0.2, dy) * suave(grande, grande * 0.8, dx))
            tela += (cruz * np.sin(np.pi * p))[..., None] * cor('#8dffb4')
    for _ in range(34):
        x, y, nasce = s.uniform(-140, 140), s.uniform(-20, 90), s.uniform(0, 0.6)
        p = (t - nasce) / 0.4
        if 0 < p < 1:
            ponto(tela, x, y - 70 * p, 1.8, cor('#ffe9a0'), np.sin(np.pi * p))


def magia(tela, t, s):
    forca = np.sin(np.pi * t) ** 0.5
    anel(tela, 66, 1.6, cor('#c79bff'), forca)
    anel(tela, 54, 1.1, cor('#8f7bff'), forca)
    for salto, giro in ((2, 1), (2, -1)):
        cantos = [(np.cos(a) * 54, np.sin(a) * 54) for a in np.arange(5) * 2 * np.pi / 5 * salto + giro * t * 1.6 - np.pi / 2]
        for (a, b), (c, d) in zip(cantos, cantos[1:] + cantos[:1]):
            risco(tela, a, b, c, d, 0.9, cor('#e4c8ff'), 0.34 * forca)
    for i in range(12):
        a = i * np.pi / 6 - t * 2
        ponto(tela, np.cos(a) * 66, np.sin(a) * 66, 2.6, cor('#ffe9a0'), forca)
    clarao(tela, 24, cor('#a77bff'), 0.6 * forca)
    explosao(tela, t, s, [cor('#d9b3ff'), cor('#8fb4ff')], 34, 150, -45, 1.8)


ANIMACOES = {
    'acido': acido, 'concussao': concussao, 'cortante': cortante, 'cura': cura, 'eletrico': eletrico, 'energia': energia, 'fogo': fogo, 'frio': frio,
    'magia': magia, 'necrotico': necrotico, 'perfurante': perfurante, 'psiquico': psiquico, 'radiante': radiante, 'trovejante': trovejante, 'veneno': veneno,
}

if __name__ == '__main__':
    pasta = Path(__file__).parent.parent / 'gifs'
    for nome in sys.argv[1:] or ANIMACOES:
        quadros = []
        for i in range(QUADROS):
            tela = np.zeros((ALTURA, LARGURA, 3))
            ANIMACOES[nome](tela, i / QUADROS, np.random.default_rng(7))
            luz = 1 - np.exp(-1.35 * np.clip(tela, 0, None))  # o que passa do limite clareia em vez de estourar
            quadros.append(Image.fromarray((np.clip(FUNDO * (1 - luz) + luz, 0, 1) * 255).astype('uint8')))
        quadros[0].save(pasta / f'{nome}.webp', save_all=True, append_images=quadros[1:], duration=MS, loop=0, quality=78, method=4)
        print(nome, (pasta / f'{nome}.webp').stat().st_size // 1024, 'KB')
