"""Alba desenhada em um Canvas do Tkinter (widget da área de trabalho e balões).

É a mesma figura do painel (alba.js): uma bússola com carinha. A ponteira aponta para o
norte quando a pessoa está no foco e entorta quando ela se distrai. Os humores são
happy, neutral, worried, tired e cheer.

As coordenadas seguem o SVG do painel (viewBox 120 x 124, corpo centrado em 60,62, raio 46)
e são escaladas para o centro e o raio pedidos.
"""
from __future__ import annotations

import math
import time

CASE_DARK = '#E45F31'
CASE = '#FF9B57'
CASE_LIGHT = '#FFC48E'
FACE = '#FBF1E3'
FACE_RIM = '#EBD6B8'
TICK = '#E2C196'
NEEDLE = '#E45F31'
NEEDLE_LIGHT = '#FF9B57'
PIVOT = '#C84F27'
INK = '#1A2625'
CHEEK = '#F7BFB0'
WHITE = '#FFFFFF'

MOODS = ('happy', 'neutral', 'worried', 'tired', 'cheer')


class AlbaFigure:
    """Desenha e anima a Alba. Chame animate() periodicamente (~16 a 25 vezes por segundo)."""

    def __init__(self, canvas, cx, cy, radius, tag='alba', extra_tags=()):
        self.c = canvas
        self.cx = float(cx)
        self.cy = float(cy)
        self.s = float(radius) / 46.0
        self.tag = tag
        self.tags = (tag,) + tuple(extra_tags)
        self.mood = 'happy'
        self.needle_target = 0.0
        self.needle = 0.0
        self.bob = 0.0
        self._t0 = time.monotonic()
        self._next_blink = self._t0 + 3.0
        self._blink_until = 0.0
        self._hop_until = 0.0
        self.animated = True
        self._draw()
        self._apply_mood()

    # ------------------------------------------------------------------
    def _p(self, x, y, dy=0.0):
        return self.cx + (x - 60.0) * self.s, self.cy + (y - 62.0) * self.s + dy

    def _pts(self, pts, dy=0.0):
        out = []
        for x, y in pts:
            out.extend(self._p(x, y, dy))
        return out

    def _oval(self, x, y, rx, ry, **kw):
        x1, y1 = self._p(x - rx, y - ry)
        x2, y2 = self._p(x + rx, y + ry)
        return self.c.create_oval(x1, y1, x2, y2, tags=self.tags, **kw)

    def _draw(self):
        c, s = self.c, self.s
        w = max(1.0, 2.4 * s)
        # Caixa da bússola (sem gradiente no Tk: base + brilho)
        self._oval(60, 18, 6, 6, fill=CASE, outline=CASE_DARK, width=max(1, s))
        self._oval(60, 18, 2.4, 2.4, fill=FACE, outline='')
        self._oval(60, 62, 46, 46, fill=CASE, outline=CASE_DARK, width=max(1, 1.4 * s))
        x1, y1 = self._p(19, 21)
        x2, y2 = self._p(101, 103)
        c.create_arc(x1, y1, x2, y2, start=95, extent=110, style='chord', fill=CASE_LIGHT, outline='', tags=self.tags)
        self._oval(60, 62, 38, 38, fill=FACE, outline=FACE_RIM, width=max(1, s))
        # Marcas
        c.create_line(*self._pts([(60, 27), (60, 31)]), fill=NEEDLE, width=max(1, 2.6 * s), capstyle='round', tags=self.tags)
        for a, b in (((95, 62), (91, 62)), ((25, 62), (29, 62)), ((60, 97), (60, 93))):
            c.create_line(*self._pts([a, b]), fill=TICK, width=max(1, 2 * s), capstyle='round', tags=self.tags)
        # Ponteira (polígonos redesenhados a cada quadro)
        self.needle_dark = c.create_polygon(0, 0, 0, 0, 0, 0, fill=NEEDLE, outline='', tags=self.tags)
        self.needle_light = c.create_polygon(0, 0, 0, 0, 0, 0, fill=NEEDLE_LIGHT, outline='', tags=self.tags)
        self.pivot = self._oval(60, 61, 3.6, 3.6, fill=PIVOT, outline='')
        # Bochechas
        self._oval(40, 79, 4.5, 2.6, fill=CHEEK, outline='')
        self._oval(80, 79, 4.5, 2.6, fill=CHEEK, outline='')
        # Olhos abertos
        self.eyes = [
            self._oval(47, 70, 4, 5, fill=INK, outline=''),
            self._oval(73, 70, 4, 5, fill=INK, outline=''),
            self._oval(48.4, 68.2, 1.4, 1.4, fill=WHITE, outline=''),
            self._oval(74.4, 68.2, 1.4, 1.4, fill=WHITE, outline=''),
        ]
        # Olhos fechados
        self.eyes_closed = [
            c.create_line(*self._pts([(43, 71), (47, 74), (51, 71)]), smooth=True, fill=INK, width=w, capstyle='round', tags=self.tags),
            c.create_line(*self._pts([(69, 71), (73, 74), (77, 71)]), smooth=True, fill=INK, width=w, capstyle='round', tags=self.tags),
        ]
        # Bocas
        self.mouths = {
            'happy': c.create_line(*self._pts([(53, 80), (60, 86), (67, 80)]), smooth=True, fill=INK, width=w, capstyle='round', tags=self.tags),
            'neutral': c.create_line(*self._pts([(55, 82), (65, 82)]), fill=INK, width=w, capstyle='round', tags=self.tags),
            'worried': c.create_line(*self._pts([(54, 84), (60, 79), (66, 84)]), smooth=True, fill=INK, width=w, capstyle='round', tags=self.tags),
            'tired': c.create_line(*self._pts([(55, 83), (60, 81), (65, 83)]), smooth=True, fill=INK, width=w, capstyle='round', tags=self.tags),
            'cheer': c.create_polygon(*self._pts([(52, 79), (56, 86), (60, 88), (64, 86), (68, 79)]), smooth=True, fill=INK, outline='', tags=self.tags),
        }
        self._place_needle()

    # ------------------------------------------------------------------
    def _place_needle(self):
        ang = math.radians(self.needle)
        px, py = 60.0, 61.0

        def rot(x, y):
            dx, dy = x - px, y - py
            return px + dx * math.cos(ang) - dy * math.sin(ang), py + dx * math.sin(ang) + dy * math.cos(ang)

        dark = [rot(60, 31), rot(65.5, 57), rot(60, 61), rot(54.5, 57)]
        light = [rot(60, 31), rot(60, 61), rot(54.5, 57)]
        self.c.coords(self.needle_dark, *self._pts(dark, self.bob))
        self.c.coords(self.needle_light, *self._pts(light, self.bob))

    def _apply_mood(self):
        tired = self.mood == 'tired'
        blinking = time.monotonic() < self._blink_until
        for item in self.eyes:
            self.c.itemconfigure(item, state='hidden' if (tired or blinking) else 'normal')
        for item in self.eyes_closed:
            self.c.itemconfigure(item, state='normal' if (tired or blinking) else 'hidden')
        for name, item in self.mouths.items():
            self.c.itemconfigure(item, state='normal' if name == self.mood else 'hidden')

    def set_state(self, mood=None, needle=None):
        if mood in MOODS and mood != self.mood:
            if mood == 'cheer' and self.mood != 'cheer':
                self._hop_until = time.monotonic() + 1.2
            self.mood = mood
            self._apply_mood()
        if needle is not None:
            self.needle_target = float(needle)

    def set_visible(self, visible):
        self.c.itemconfigure(self.tag, state='normal' if visible else 'hidden')
        if visible:
            self._apply_mood()

    def animate(self):
        """Um quadro: ponteira com mola, balanço suave, piscadas e pulinho ao comemorar."""
        now = time.monotonic()
        t = now - self._t0
        target = self.needle_target
        if self.mood == 'worried':
            target += 8.0 * math.sin(t * 4.0)
        self.needle += (target - self.needle) * 0.2

        new_bob = 0.0
        if self.animated:
            new_bob = -2.0 * self.s * (0.5 - 0.5 * math.cos(t * 1.75))
            if now < self._hop_until:
                new_bob -= 9.0 * self.s * abs(math.sin((self._hop_until - now) * math.pi * 1.7))
        if abs(new_bob - self.bob) > 0.01:
            self.c.move(self.tag, 0, new_bob - self.bob)
            self.bob = new_bob

        if self.animated and now >= self._next_blink:
            self._blink_until = now + 0.16
            self._next_blink = now + 4.5 + (t * 7.3) % 2.5
            self._apply_mood()
        elif self._blink_until and now >= self._blink_until:
            self._blink_until = 0.0
            self._apply_mood()
        self._place_needle()


def state_for(active, paused, category, idle_seconds, cheering=False):
    """Humor e ângulo da ponteira para o momento atual (mesma regra do painel)."""
    if cheering:
        return 'cheer', 0.0
    if not active:
        return 'neutral', 0.0
    if paused or float(idle_seconds or 0) >= 60:
        return 'tired', 0.0
    if category == 'distraction':
        return 'worried', -38.0
    if category in ('focus', 'study'):
        return 'happy', 0.0
    return 'neutral', 10.0
