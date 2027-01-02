"""Desenha as animações padrão das rolagens em gifs/*.webp: python ferramentas/gerar-gifs.py [nome ...]
São originais, feitas só com contas, para o site não depender de GIF de ninguém. Precisa de Pillow e numpy.
O traço é o mesmo da poeira (js/poeira.js) e dos efeitos (js/aura.js): contorno, sombra, cor e luz chapadas, quadro a quadro."""
import sys
from math import atan2, cos, hypot, pi, sin, tau
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

LARGURA, ALTURA, QUADROS, MS, VEZES = 320, 180, 20, 70, 3  # desenha VEZES maior e reduz, para a borda sair lisa
TRACO = 2.4

# traço, sombra, meio e luz de cada material
FOGO = ('#6b1405', '#e2420c', '#ff9a24', '#ffec95')
FUMACA = ('#1f1a1c', '#3d3537', '#5a5052', '#7d7172')
GELO = ('#215a86', '#6bb8e6', '#b9e6fb', '#ffffff')
RAIO = ('#4a2f8a', '#ffb81f', '#ffe655', '#ffffff')
ACIDO = ('#2f4d06', '#6fa80f', '#b2e329', '#f0ff9c')
VENENO = ('#173d1c', '#3b8a34', '#74c94d', '#caf59a')
ROXO = ('#1e0733', '#5b2096', '#9a4de0', '#dfb4ff')
ALMA = ('#0f4a35', '#2fa873', '#7df0b0', '#e2fff0')
OURO = ('#7d4a05', '#eda21a', '#ffd84f', '#fff8d2')
ROSA = ('#6b0f4e', '#d93aa0', '#ff82cb', '#ffe1f3')
AZUL = ('#1b2a78', '#4a63e6', '#8fa8ff', '#e8eeff')
AR = ('#2d4a78', '#86aee0', '#c6dcf7', '#ffffff')
SANGUE = ('#45060d', '#a31321', '#dd2733', '#ff9a92')
PO = ('#6d4d2c', '#a98658', '#d0b184', '#efdcb6')
ACO = ('#20262d', '#7f8d99', '#c3ced7', '#ffffff')
CURA = ('#0d5233', '#27a862', '#63e394', '#dcffe6')


def limitar(v):
    return max(0.0, min(1.0, v))


def solta(p):
    return 1 - (1 - limitar(p)) ** 3


def some(p):
    return sin(pi * limitar(p))


def volta(raio, n=40, giro=0, achata=1, cx=0, cy=0):
    """Pontos de uma curva fechada; raio é número ou função do ângulo."""
    f = raio if callable(raio) else (lambda _: raio)
    return [(cx + cos(a + giro) * f(a), cy + sin(a + giro) * f(a) * achata) for a in (i * tau / n for i in range(n))]


class Tela:
    """Quadro com o centro em (0, 0) e y para baixo."""

    def __init__(self):
        self.imagem = Image.new('RGB', (LARGURA * VEZES, ALTURA * VEZES), '#0c1613')
        self.d = ImageDraw.Draw(self.imagem)

    def px(self, pontos):
        return [((x + LARGURA / 2) * VEZES, (y + ALTURA / 2) * VEZES) for x, y in pontos]

    def forma(self, pontos, cor, traco=None, g=TRACO):
        p = self.px(pontos)
        if traco:
            self.linha([*pontos, pontos[0], pontos[1]], traco, g * 2)
        self.d.polygon(p, fill=cor)

    def linha(self, pontos, cor, g):
        p = self.px(pontos)
        self.d.line(p, fill=cor, width=max(1, round(g * VEZES)), joint='curve')
        r = g * VEZES / 2
        for x, y in (p[0], p[-1]):
            self.d.ellipse((x - r, y - r, x + r, y + r), fill=cor)

    def bola(self, x, y, r, cores):
        if r < 0.7:
            return
        traco, sombra, meio, luz = cores
        for cor, dx, dy, f, extra in ((traco, 0, 0, 1, TRACO), (sombra, 0, 0, 1, 0), (meio, -0.1, -0.16, 0.8, 0), (luz, -0.34, -0.38, 0.28, 0)):
            (a, b), q = self.px([(x + r * dx, y + r * dy)])[0], (r * f + extra) * VEZES
            self.d.ellipse((a - q, b - q, a + q, b + q), fill=cor)

    def massa(self, gomos, cores):
        """Gomos (x, y, r) pintados cor por cor, para virarem um corpo só."""
        for cor, f, dx, dy, extra in ((cores[0], 1, 0, 0, TRACO), (cores[1], 1, 0, 0, 0), (cores[2], 0.86, -0.08, -0.2, 0), (cores[3], 0.5, -0.16, -0.44, 0)):
            for i, (x, y, r) in enumerate(gomos):
                if r > 0.8:
                    self.d.polygon(self.px(volta(lambda a: (r * f + extra) * (1 + 0.08 * sin(a * 2 + i * 2.3) + 0.06 * sin(a * 3 + i)), 26, 0, 0.94, x + r * dx, y + r * dy)), fill=cor)

    def pincelada(self, pontos, g, cor, traco=None, perfil=some):
        """Traço que afina nas pontas."""
        lados = ([], [])
        for i, (x, y) in enumerate(pontos):
            (ax, ay), (bx, by) = pontos[max(0, i - 1)], pontos[min(len(pontos) - 1, i + 1)]
            dx, dy = bx - ax, by - ay
            n = g * perfil(i / (len(pontos) - 1)) / (hypot(dx, dy) or 1)
            lados[0].append((x - dy * n, y + dx * n))
            lados[1].append((x + dy * n, y - dx * n))
        self.forma(lados[0] + lados[1][::-1], cor, traco)

    def labareda(self, x, y, l, a, verga, cor, traco=None):
        """Chama de pé redondo e ponta virada pelo vento."""
        esquerda = [(x - l * (1 - p**1.7) * (1 + 0.25 * sin(p * 5)) + verga * p * p, y - a * p) for p in (i / 12 for i in range(13))]
        direita = [(x + l * (1 - p**1.2) * (1 + 0.3 * sin(p * 6)) + verga * p * p, y - a * p) for p in (i / 12 for i in range(13))]
        pe = [(x + cos(b) * l, y + sin(b) * l * 0.55) for b in (i * pi / 10 for i in range(1, 10))]
        self.forma(esquerda + direita[::-1] + pe, cor, traco)

    def gota(self, x, y, r, cores, giro=0):
        if r < 0.8:
            return
        corpo = [(sin(b) * r * (1 if cos(b) < 0 else (1 - cos(b)) ** 0.75), -cos(b) * r * (1.9 if cos(b) > 0 else 1)) for b in (i * tau / 24 for i in range(24))]
        gira = lambda p: [(x + px * cos(giro) - py * sin(giro), y + px * sin(giro) + py * cos(giro)) for px, py in p]
        self.forma(gira(corpo), cores[2], cores[0])
        self.d.polygon(self.px(gira(volta(r * 0.28, 12, 0, 1.7, -r * 0.35, r * 0.2))), fill=cores[3])

    def estrela(self, x, y, r, giro, cores, pontas=5, fundo=0.48):
        if r < 1:
            return
        for cor, f, sobe, traco in ((cores[1], 1, 0, cores[0]), (cores[2], 0.8, 0.08, None), (cores[3], 0.38, 0.12, None)):
            self.forma([(x + cos(giro - pi / 2 + i * pi / pontas) * r * f * (fundo if i % 2 else 1), y - r * sobe + sin(giro - pi / 2 + i * pi / pontas) * r * f * (fundo if i % 2 else 1)) for i in range(pontas * 2)], cor, traco)

    def anel(self, raio, g, cor, traco=None, achata=0.62, onda=0, fase=0, pontas=9):
        """Onda de choque: grossa em uns pedaços e fina em outros."""
        if raio < 2 or g < 0.4:
            return
        fora = volta(lambda a: raio + onda * sin(a * pontas + fase), 90, 0, achata)
        dentro = volta(lambda a: max(0, raio - g * (1 + 0.55 * sin(a * 3 + fase))) + onda * sin(a * pontas + fase), 90, 0, achata)
        faixas = [(fora, dentro)] if not traco else [(volta(lambda a: raio + TRACO + onda * sin(a * pontas + fase), 90, 0, achata), volta(lambda a: max(0, raio - TRACO - g * (1 + 0.55 * sin(a * 3 + fase))) + onda * sin(a * pontas + fase), 90, 0, achata)), (fora, dentro)]
        for (f, d), tinta in zip(faixas, [traco, cor] if traco else [cor]):
            for i in range(len(f)):
                k = (i + 1) % len(f)
                self.d.polygon(self.px([f[i], f[k], d[k], d[i]]), fill=tinta)


def estouro(tela, p, cores, raio, pontas=13, giro=0, achata=0.78, s=3):
    """Clarão de quadrinho, com pontas desiguais."""
    if not 0 < p < 1:
        return
    cresce, some_ = solta(p * 3), 1 - limitar((p - 0.45) / 0.55) ** 1.5
    for cor, f, traco in ((cores[1], 1, cores[0]), (cores[2], 0.76, None), (cores[3], 0.48, None)):
        q = f * cresce * some_ * raio
        if q > 3:
            tela.forma([(cos(giro + i * pi / pontas) * q * (0.56 if i % 2 else 0.85 + 0.3 * abs(sin(i * 2.7 + s))), sin(giro + i * pi / pontas) * q * achata * (0.56 if i % 2 else 0.85 + 0.3 * abs(sin(i * 2.7 + s)))) for i in range(pontas * 2)], cor, traco)


def voa(t, s, quantos, alcance, cai=0, de=0.05):
    """Posições (x, y, p, sorte, giro) de pedaços lançados do centro."""
    for _ in range(quantos):
        a, v, nasce, q, vida = s.uniform(0, tau), s.uniform(0.35, 1), de + s.uniform(0, 0.1), s.uniform(), s.uniform(0.55, 0.85)
        p = (t - nasce) / vida
        if 0 < p < 1:
            longe = alcance * v * (0.22 + 0.78 * solta(p))  # já saem de fora do miolo
            yield cos(a) * longe, sin(a) * longe * 0.6 + cai * p * p, p, q, a


def rolo(t, s, cores, raio, nasce=0.0, dura=1.0, quantos=14, sobe=14, achata=0.62):
    """Nuvem que abre do centro, se parte em tufos e some."""
    p = (t - nasce) / dura
    if not 0 < p < 1:
        return []
    return [(cos(a) * d * raio * solta(p * 1.2), sin(a) * d * raio * achata * solta(p * 1.2) - sobe * p, r * (0.35 + 0.65 * solta(p * 3)) * (1 - limitar((p - 0.35 - z * 0.2) / 0.5) ** 1.3)) for a, d, r, z in ((i * 2.4, (i + 0.5) ** 0.5 / quantos**0.5, raio * (0.2 + 0.14 * s.uniform()), s.uniform()) for i in range(quantos))]


def fogo(tela, t, s):
    tela.massa(rolo(t, s, FUMACA, 74, 0.28, 0.72, 15, 40), FUMACA)
    p = limitar(t / 0.72)
    if p < 1:
        bola = solta(p * 2.2) * (1 - limitar((p - 0.5) / 0.5) ** 1.4)
        chamas = [(cos(a) * 46 * bola, sin(a) * 30 * bola + 14, 17 * bola * s.uniform(0.8, 1.25), 58 * bola * s.uniform(0.7, 1.3), cos(a) * 20 + s.uniform(-8, 8) + 7 * sin(t * 30 + i)) for i, a in enumerate(sorted((i * tau / 15 for i in range(15)), key=sin))]
        for cor, f, h, traco in ((FOGO[1], 1, 1, FOGO[0]), (FOGO[2], 0.74, 0.72, None), (FOGO[3], 0.42, 0.42, None)):
            tela.forma(volta(44 * bola * f + 1, 30, 0, 0.72, 0, 8), cor, traco)
            for x, y, l, a, v in chamas:
                if l > 2:
                    tela.labareda(x * (0.55 + 0.45 * f), y * (0.6 + 0.4 * f), l * f, a * h, v * h, cor, traco)
            if traco:
                tela.forma(volta(44 * bola + 1, 30, 0, 0.72, 0, 8), cor)
    for x, y, q, z, a in voa(t, s, 20, 150, -12):
        tela.labareda(x, y, 5 * (1 - q) * (0.6 + z), 17 * (1 - q), cos(a) * -7, FOGO[2], FOGO[0])


def cristal(tela, x, y, a, l, c):
    """Lasca de gelo saindo de (x, y) na direção a."""
    u, n = (cos(a), sin(a)), (-sin(a), cos(a))
    em = lambda p, lado: (x + u[0] * c * p + n[0] * l * lado, y + (u[1] * c * p + n[1] * l * lado))
    tela.forma([em(0, -0.6), em(0.62, -1), em(1, 0.1), em(0.55, 1), em(0, 0.6)], GELO[1], GELO[0])
    tela.forma([em(0, -0.6), em(0.62, -1), em(1, 0.1), em(0, 0.1)], GELO[2])
    tela.linha([em(0.15, -0.4), em(0.55, -0.6)], GELO[3], l * 0.22)


def frio(tela, t, s):
    abre, quebra = solta(t / 0.3), limitar((t - 0.6) / 0.4)
    tela.massa([(x, y + 14, r) for x, y, r in rolo(t, s, AR, 82, 0.0, 0.95, 14, 4, 0.5)], ('#4b83ad', '#9fd0ee', '#d3edfb', '#ffffff'))
    lascas = sorted(((i * tau / 13 + s.uniform(-0.15, 0.15), s.uniform(0.65, 1.1), s.uniform(0.8, 1.3)) for i in range(13)), key=lambda l: sin(l[0]))
    for a, c, l in lascas:
        longe = 90 * quebra * c
        if quebra < 0.95:
            cristal(tela, cos(a) * (6 + longe), sin(a) * (4 + longe * 0.7) + 30 * quebra**2, a, 9 * l * (1 - quebra), 74 * abre * c * (1 - 0.8 * quebra))
    for x, y, q, z, _ in voa(t, s, 14, 145, 20):
        tela.estrela(x, y, (5 + 6 * z) * some(q), q, GELO, 4, 0.28)


def eletrico(tela, t, s):
    for golpe in range(3):
        p = (t - golpe * 0.3) / 0.3
        x = (-58, 52, -4)[golpe]
        pontos = [(x + s.uniform(-24, 24), y) for y in np.linspace(-104, 52, 8)]
        ramos = [[pontos[k], *((pontos[k][0] + lado * i * s.uniform(10, 17), pontos[k][1] + i * 13 + s.uniform(-6, 6)) for i in range(1, 4))] for k, lado in ((2, 1), (4, -1))]
        if 0 <= p < 1:
            fio = (1 - p) ** 0.4
            if p < 0.2:
                tela.d.rectangle((0, 0, LARGURA * VEZES, ALTURA * VEZES), fill='#2b2a5c')
            for lista, g in [(r, 5.5) for r in ramos] + [(pontos, 12)]:
                for cor, f, traco in ((RAIO[1], 1, RAIO[0]), (RAIO[2], 0.72, None), (RAIO[3], 0.34, None)):
                    tela.pincelada(lista, g * f * fio, cor, traco, lambda q: 1 - 0.75 * q)
            giro = s.uniform(0, 1)
            for cor, f, traco in ((RAIO[1], 1, RAIO[0]), (RAIO[2], 0.7, None), (RAIO[3], 0.4, None)):
                q = 32 * f * fio * (0.6 + 0.4 * solta(p * 4))
                tela.forma([(pontos[-1][0] + cos(giro + i * pi / 9) * q * (0.5 if i % 2 else 1), 54 + sin(giro + i * pi / 9) * q * 0.55 * (0.5 if i % 2 else 1)) for i in range(18)], cor, traco)
            for i in range(6):
                a = pi + (i + 0.5) * pi / 6
                tela.estrela(pontos[-1][0] + cos(a) * 62 * solta(p), 50 + sin(a) * 46 * solta(p) + 30 * p * p, 6 * (1 - p), i, RAIO, 4, 0.3)


def acido(tela, t, s):
    abre, seca = solta(t / 0.35), 1 - limitar((t - 0.72) / 0.28)
    gomos = [(cos(a) * 88 * abre * s.uniform(0.25, 1) * seca**0.4, 48 + sin(a) * 19 * abre, (13 + 9 * s.uniform()) * abre * seca) for a in (i * 2.4 for i in range(20))]
    tela.massa(gomos, ACIDO)
    for i in range(9):
        x, nasce, r = s.uniform(-78, 78), s.uniform(0.15, 0.7), s.uniform(4, 9)
        p = (t - nasce) / 0.3
        if 0 < p < 0.82:
            tela.bola(x, 44 - 30 * p, r * solta(p * 2), ACIDO)
        elif 0.82 <= p < 1.15:
            for k in range(6):
                a = k * tau / 6
                tela.linha([(x + cos(a) * r * 0.9, 20 + sin(a) * r * 0.9), (x + cos(a) * r * 1.6, 20 + sin(a) * r * 1.6)], ACIDO[3], 1.8)
    for _ in range(13):
        a, v, nasce, r = s.uniform(-pi * 0.82, -pi * 0.18), s.uniform(150, 245), s.uniform(0, 0.1), s.uniform(4, 9)
        p = (t - nasce) / 0.62
        if 0 < p < 1:
            vy = sin(a) * v + 290 * p
            y = 40 + sin(a) * v * p + 145 * p * p
            if y < 50:
                tela.gota(cos(a) * v * p * 1.1, y, r * (1.1 - 0.45 * p), ACIDO, atan2(vy, cos(a) * v) - pi / 2)


def caveira(tela, x, y, r, cores):
    tela.forma(volta(lambda a: r * (1 + 0.06 * cos(a * 2)), 30, 0, 0.94, x, y), cores[2], cores[0])
    tela.forma([(x - r * 0.52, y + r * 0.55), (x + r * 0.52, y + r * 0.55), (x + r * 0.44, y + r * 1.25), (x - r * 0.44, y + r * 1.25)], cores[2], cores[0])
    tela.forma(volta(r * 0.84, 24, 0, 0.9, x, y), cores[2])
    tela.forma(volta(r * 0.3, 14, 0, 1.3, x - r * 0.38, y - r * 0.45), cores[3])
    for lado in (-1, 1):
        tela.forma(volta(r * 0.27, 16, 0, 1.15, x + lado * r * 0.4, y + r * 0.08), cores[0])
        tela.linha([(x + lado * r * 0.17, y + r * 0.85), (x + lado * r * 0.17, y + r * 1.2)], cores[0], r * 0.09)
    tela.forma([(x, y + r * 0.3), (x - r * 0.13, y + r * 0.56), (x + r * 0.13, y + r * 0.56)], cores[0])


def veneno(tela, t, s):
    nuvem = rolo(t, s, VENENO, 84, 0, 1, 20, 12, 0.55)
    tela.massa([(x + 4 * sin(t * tau + i), y + 12, r) for i, (x, y, r) in enumerate(nuvem)], VENENO)
    p = limitar((t - 0.12) / 0.7)
    if 0 < p < 1:
        caveira(tela, 3 * sin(t * 9), 2 - 34 * solta(p), 25 * min(1, some(p) * 1.7), ('#173d1c', '#8fbf6d', '#dff5bb', '#ffffff'))
    for i in range(13):
        x, y, nasce, r = s.uniform(-100, 100), s.uniform(20, 62), s.uniform(0, 0.55), s.uniform(3, 8)
        p = (t - nasce) / 0.45
        if 0 < p < 1:
            tela.bola(x + 5 * sin(p * 7), y - 85 * p, r * min(1, some(p) * 2), VENENO)


def necrotico(tela, t, s):
    forca = some(t) ** 0.6
    for cor, f, traco in ((ROXO[1], 1, ROXO[0]), (ROXO[2], 0.62, None)):
        for i in range(5):
            giro = i * tau / 5 + t * 5
            tela.pincelada([(cos(giro + k * 0.17) * (18 + k * 5.6) * forca * 1.15, sin(giro + k * 0.17) * (18 + k * 5.6) * 0.66 * forca * 1.15) for k in range(15)], 15 * f * forca, cor, traco, lambda q: (1 - q) ** 0.8)
    tela.forma(volta(27 * forca + 1, 30, 0, 0.72), ROXO[0])
    if forca > 0.35:
        caveira(tela, 0, -6, 21 * forca, ALMA)
    for _ in range(11):
        a, longe, nasce = s.uniform(0, tau), s.uniform(85, 140), s.uniform(0, 0.45)
        p = (t - nasce) / 0.5
        if 0 < p < 1:
            r, b = longe * (1 - p) ** 1.3 + 18, a + 2 * p
            tela.gota(cos(b) * r, sin(b) * r * 0.62, 7 * some(p), ALMA, atan2(sin(b) * 0.62, cos(b)) + pi / 2)


def radiante(tela, t, s):
    forca = some(t) ** 0.6
    for cor, f, traco in ((OURO[1], 1, OURO[0]), (OURO[2], 0.8, None), (OURO[3], 0.5, None)):
        for i in range(14):
            a, c = i * tau / 14 + t * 0.9, (104 if i % 2 else 70) * forca * f
            l = 0.34 * (1 if i % 2 else 0.8) * (0.5 + 0.5 * f)
            if c > 4:
                tela.forma([(cos(a - l) * 20 * forca, sin(a - l) * 17 * forca), (cos(a) * c, sin(a) * c * 0.8), (cos(a + l) * 20 * forca, sin(a + l) * 17 * forca)], cor, traco)
    tela.bola(0, 0, 27 * forca, (OURO[0], OURO[2], OURO[3], '#ffffff'))
    for x, y, q, z, _ in voa(t, s, 16, 150, -18):
        tela.estrela(x, y, (5 + 7 * z) * some(q), 0, OURO, 4, 0.28)


def psiquico(tela, t, s):
    for i in range(3, -1, -1):
        p = (t + i / 4) % 1
        tela.anel(16 + 128 * p, 11 * some(p), (ROSA, ROXO)[i % 2][2], (ROSA, ROXO)[i % 2][0], 0.62, 8 * (0.3 + p), t * tau + i, 6)
    # olho que se abre no meio das ondas
    abre = 0.35 + 0.65 * abs(cos(t * tau)) ** 0.5
    contorno = [(-40 + 80 * k / 20, -25 * abre * sin(pi * k / 20)) for k in range(21)] + [(40 - 80 * k / 20, 25 * abre * sin(pi * k / 20)) for k in range(1, 20)]
    tela.forma(contorno, ROSA[3], ROSA[0], 3)
    r = min(17, 22 * abre)
    for cor, f in ((ROXO[1], 1), (ROXO[2], 0.76), (ROXO[0], 0.45)):
        tela.forma(volta(r * f, 24), cor)
    tela.forma(volta(r * 0.22, 12, 0, 1, -r * 0.35, -r * 0.35), '#ffffff')


def energia(tela, t, s):
    carga, p = solta(t / 0.45), (t - 0.45) / 0.55
    if p < 0:
        for i in range(12):
            a, longe = s.uniform(0, tau) + t * 2, s.uniform(75, 135)
            r = longe * (1 - carga) + 12
            tela.pincelada([(cos(a - k * 0.06) * (r + k * 5), sin(a - k * 0.06) * (r + k * 5) * 0.75) for k in range(7)], 5, AZUL[2], AZUL[0], lambda q: 1 - q)
        tela.bola(0, 0, 8 + 25 * carga + 2 * sin(t * 50), AZUL)
    else:
        tela.anel(150 * solta(p), 20 * (1 - p), AZUL[2], AZUL[0], 0.62, 3, 1, 7)
        tela.anel(98 * solta(p), 12 * (1 - p), AZUL[3], AZUL[1], 0.62, 2, 2, 5)
        estouro(tela, p * 1.15 + 0.1, AZUL, 76, 11, 0.2)
        for x, y, q, z, a in voa(p, s, 15, 150, 0, 0):
            tela.pincelada([(x - cos(a) * k * 4, y - sin(a) * k * 2.6) for k in range(6)], 4.5 * (1 - q), AZUL[3], AZUL[0], lambda v: 1 - v)


def trovejante(tela, t, s):
    for i in range(2, -1, -1):
        p = (t - i * 0.17) / 0.6
        if 0 < p < 1:
            tela.anel(155 * solta(p), 19 * (1 - p), AR[3] if i % 2 else AR[2], AR[0], 0.62, 5 * (1 - p), i * 2 + t * 9, 13)
    tela.massa([(x, y + 6, r) for x, y, r in rolo(t, s, AR, 96, 0.04, 0.9, 16, 6, 0.55)], ('#3d5b87', '#8fb0db', '#c4d8f2', '#f2f8ff'))
    estouro(tela, t / 0.55 + 0.05, ('#2d4a78', '#ffd84f', '#fff3b0', '#ffffff'), 66, 10, 0.15)


def lamina(tela, p, sentido):
    """Golpe em meia-lua que corre, engrossa no meio e some pela cauda."""
    frente, cauda = solta(p * 2.4), limitar((p - 0.25) / 0.6) ** 0.8
    if frente - cauda < 0.03:
        return
    arco = [(-150 + 300 * k / 30, 74 - 92 * k / 30 - 34 * sin(pi * k / 30)) for k in range(31)]
    arco = [(x * sentido, y) for x, y in arco]
    trecho = [arco[min(30, round(30 * (cauda + (frente - cauda) * k / 24)))] for k in range(25)]
    trecho = [q for k, q in enumerate(trecho) if not k or q != trecho[k - 1]]
    if len(trecho) > 3:
        for cor, g, traco in ((SANGUE[2], 15, SANGUE[0]), (ACO[2], 10.5, None), (ACO[3], 6, None)):
            tela.pincelada(trecho, g, cor, traco, lambda q: some(q * 0.85 + 0.08) ** 0.8)


def cortante(tela, t, s):
    for x, y, q, z, a in voa(t, s, 13, 120, 62, 0.14):
        tela.gota(x, y, (3.5 + 4.5 * z) * (1 - q * 0.6), SANGUE, atan2(sin(a) * 0.6 + q, cos(a)) + pi / 2 + pi)
    for inicio, sentido in ((0, 1), (0.36, -1)):
        if 0 < (t - inicio) / 0.58 < 1:
            lamina(tela, (t - inicio) / 0.58, sentido)
    for i, nasce in enumerate((0.16, 0.5)):
        p = (t - nasce) / 0.28
        if 0 < p < 1:
            tela.estrela(0, -6, 30 * some(p), 0.3 + i, ('#45060d', '#ffd0cb', '#ffffff', '#ffffff'), 4, 0.24)


def perfurante(tela, t, s):
    vai, volta_ = solta(t / 0.2), limitar((t - 0.62) / 0.3)
    if t > 0.16:
        p = (t - 0.16) / 0.5
        estouro(tela, p, ('#6b1405', '#ff8a24', '#ffd76a', '#ffffff'), 62, 9, 0.3)
        for x, y, q, z, a in voa(t - 0.12, s, 13, 125, 55, 0.04):
            tela.gota(x + 12, y, (3.5 + 4 * z) * (1 - q * 0.6), SANGUE, atan2(sin(a) * 0.6 + q, cos(a)) - pi / 2)
    ponta = -190 + 232 * vai - 250 * volta_**1.6
    if ponta > -165:
        tela.forma([(ponta - 190, -5), (ponta - 42, -5), (ponta - 42, 5), (ponta - 190, 5)], '#8a5a2c', '#3c230c')
        tela.forma([(ponta - 190, -5), (ponta - 42, -5), (ponta - 42, -1.5), (ponta - 190, -1.5)], '#c08a4c')
        tela.forma([(ponta, 0), (ponta - 42, -15), (ponta - 34, 0), (ponta - 42, 15)], ACO[1], ACO[0])
        tela.forma([(ponta, 0), (ponta - 42, -15), (ponta - 34, 0)], ACO[2])
        tela.linha([(ponta - 10, -2.5), (ponta - 33, -10)], ACO[3], 2)
    if t < 0.3:
        for y in (-26, 24, -42, 40):
            tela.pincelada([(-160 + 150 * vai + k * 10 - 60, y) for k in range(7)], 3 * (1 - t / 0.3), ACO[3], ACO[0], lambda q: q)


def concussao(tela, t, s):
    tremor = 5 * sin(t * 60) * (1 - limitar(t / 0.35))
    tela.massa([(x, y + 34, r) for x, y, r in rolo(t, s, PO, 108, 0.05, 0.95, 18, 6, 0.32)], PO)
    for x, y, q, z, a in voa(t, s, 13, 145, 78):
        r, g = (4 + 7 * z) * (1 - q * 0.4), q * 6 + a
        pedra = [(x + cos(g + k * tau / 6) * r * (0.8 + 0.35 * ((k * 7 + int(z * 9)) % 3) / 2), y + sin(g + k * tau / 6) * r * (0.8 + 0.3 * ((k * 5) % 3) / 2)) for k in range(6)]
        tela.forma(pedra, '#8d7d68', '#332a1f')
        tela.forma([(x + (px - x) * 0.6 - r * 0.15, y + (py - y) * 0.6 - r * 0.2) for px, py in pedra], '#bcab92')
    p = t / 0.62 + 0.06
    estouro(tela, p, ('#5c1e05', '#f0741a', '#ffc83d', '#fffbe0'), 92, 11, 0.2 + tremor * 0.01)
    if p < 0.75:
        for i in range(10):
            a = i * tau / 10 + 0.5
            d = 84 + 50 * solta(p)
            tela.pincelada([(cos(a) * (d + k * 5), sin(a) * (d + k * 5) * 0.72) for k in range(6)], 4 * (1 - p), '#fffbe0', '#5c1e05')


def cura(tela, t, s):
    giro = t * 2.2
    for lado in (0, pi):
        tela.pincelada([(cos(giro + lado + k * 0.16) * 84, 50 + sin(giro + lado + k * 0.16) * 21) for k in range(16)], 7 * some(t) ** 0.4, CURA[2], CURA[0], lambda q: q)
    for i in range(5):
        a, nasce = i * tau / 5, i * 0.07
        p = (t - nasce) / 0.68
        if 0 < p < 1:  # folhas que sobem em espiral
            x, y, b = cos(a + p * 4) * 70 * (1 - 0.3 * p), 46 - 105 * p + sin(a + p * 4) * 14, a + p * 5
            folha = [(x + (cos(b) * u - sin(b) * v) * 11 * some(p) ** 0.5, y + (sin(b) * u + cos(b) * v) * 11 * some(p) ** 0.5) for u, v in [(cos(k * tau / 20), sin(k * tau / 20) * 0.42 * (1 - 0.5 * cos(k * tau / 20))) for k in range(20)]]
            tela.forma(folha, CURA[1], CURA[0])
            tela.linha([folha[10], folha[0]], CURA[2], 1.6)
    for i in range(9):
        x, y, nasce, r = (i - 4) * 27 + s.uniform(-7, 7), s.uniform(20, 58), ((i * 4) % 9) / 9 * 0.5, s.uniform(8, 15)
        p = (t - nasce) / 0.5
        if 0 < p < 1:
            q, yy = r * min(1, some(p) * 1.8), y - 92 * p
            cruz = lambda f: [(x + px * q * f, yy + py * q * f) for px, py in ((-0.36, -1), (0.36, -1), (0.36, -0.36), (1, -0.36), (1, 0.36), (0.36, 0.36), (0.36, 1), (-0.36, 1), (-0.36, 0.36), (-1, 0.36), (-1, -0.36), (-0.36, -0.36))]
            tela.forma(cruz(1), CURA[1], CURA[0])
            tela.forma(cruz(0.78), CURA[2])
            tela.linha([(x - q * 0.62, yy - q * 0.12), (x - q * 0.2, yy - q * 0.12)], CURA[3], q * 0.16)
    for _ in range(10):
        x, y, nasce = s.uniform(-130, 130), s.uniform(-20, 80), s.uniform(0, 0.6)
        p = (t - nasce) / 0.4
        if 0 < p < 1:
            tela.estrela(x, y - 50 * p, 8 * some(p), 0, OURO, 4, 0.28)


def magia(tela, t, s):
    forca = some(t) ** 0.45
    r, giro = 72 * solta(t * 3) * (1 if t < 0.8 else 1 + (t - 0.8)), t * 1.6
    achata = 0.62
    roda = lambda a, d: (cos(a) * d, sin(a) * d * achata + 10)
    circulo = lambda d, g, cor: tela.linha([roda(i * tau / 60, d) for i in range(61)], cor, g)
    cantos = [roda(giro + i * tau / 5 * 2 - pi / 2, r * 0.82) for i in range(6)]
    for cor, extra in ((ROXO[0], 2 * TRACO), (ROXO[2], 0)):
        circulo(r, 5.5 * forca + extra, cor)
        circulo(r * 0.82, 2.6 * forca + extra, cor)
        for a, b in zip(cantos, cantos[1:]):
            tela.linha([a, b], cor, 3.4 * forca + extra)
    circulo(r, 1.6 * forca, ROXO[3])
    for i in range(8):
        a = -giro * 1.3 + i * tau / 8
        x, y = roda(a, r * 1.17)
        tela.estrela(x, y - 3, 8 * forca, a, (OURO, AZUL)[i % 2], 4, 0.34)
    for i in range(13):
        a, d, nasce = s.uniform(0, tau), s.uniform(0.2, 0.9), s.uniform(0, 0.55)
        p = (t - nasce) / 0.45
        if 0 < p < 1:
            x, y = roda(a, r * d)
            tela.estrela(x + 5 * sin(p * 8 + i), y - 85 * p, s.uniform(5, 12) * some(p), p * 2, (ROXO, OURO, ROSA)[i % 3], (4, 5, 4)[i % 3], 0.38)
    tela.bola(0, 2 - 10 * forca + 3 * sin(t * tau * 2), 17 * forca, ROXO)


ANIMACOES = {
    'acido': acido, 'concussao': concussao, 'cortante': cortante, 'cura': cura, 'eletrico': eletrico, 'energia': energia, 'fogo': fogo, 'frio': frio,
    'magia': magia, 'necrotico': necrotico, 'perfurante': perfurante, 'psiquico': psiquico, 'radiante': radiante, 'trovejante': trovejante, 'veneno': veneno,
}

if __name__ == '__main__':
    pasta = Path(__file__).parent.parent / 'gifs'
    for nome in sys.argv[1:] or ANIMACOES:
        quadros = []
        for i in range(QUADROS):
            tela = Tela()
            ANIMACOES[nome](tela, (i + 0.3) / QUADROS, np.random.default_rng(7))  # o sorteio é refeito igual a cada quadro
            quadros.append(tela.imagem.resize((LARGURA, ALTURA), Image.LANCZOS))
        quadros[0].save(pasta / f'{nome}.webp', save_all=True, append_images=quadros[1:], duration=MS, loop=0, quality=82, method=4)
        print(nome, (pasta / f'{nome}.webp').stat().st_size // 1024, 'KB')
