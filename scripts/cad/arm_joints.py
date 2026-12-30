"""Editable solid CAD (build123d, open source) of the redesigned left-arm joint parts.

Run it with the build123d MCP server (execute_file), which provides show().
Same numbers as src/model/arm.js and brackets.js: change both together.
Drawn in each part's own model frame (mm, +Y up), then turned to Z up for CAD programs.
"""
from math import cos, sin, tau
from build123d import *

C, W = 0.3, 2.4            # clearance, minimum wall
PILOT = 1.35               # M3 cuts its own thread
M2 = (2.4, 5.6, 2.0)       # hole, counterbore dia, counterbore depth
M3 = (3.4, 7.6, 2.8)
BEARING = {"624": (4, 13, 5), "625": (5, 16, 5), "6704": (20, 27, 4)}


def box(x0, x1, y0, y1, z0, z1):
    return Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * Box(x1 - x0, y1 - y0, z1 - z0)


def rod(a, b, r):
    a, b = Vector(*a), Vector(*b)
    d = b - a
    return Plane(origin=a, z_dir=d) * Cylinder(r, d.length, align=(Align.CENTER, Align.CENTER, Align.MIN))


def screw(size, at, d, length):
    """Clearance hole plus counterbore, as screwCut() in csg.js."""
    hole, head, depth = size
    at, d = Vector(*at), Vector(*d)
    p = lambda t: tuple(at + d * t)
    return rod(p(-8), p(depth), head / 2) + rod(p(-8), p(length), hole / 2)


def pocket(origin, axis, body, bearing=None):
    side = 4.8
    back = BEARING[bearing][2] + 1.2 if bearing else W + 0.2
    rear = -32 - C - back
    g = box(-35 - W - C, 10.2 + W + C, -12.35 - side, 12.35 + side, rear, -6)
    g -= box(-35 - C, 10.2 + C, -12.35 - C, 12.35 + C, -32 - C, 2)
    g -= box(-45, -34, -10, 10, -30, -2)
    for x in (-27, 3):
        for s in (-1, 1):
            g -= screw(M2, (x, s * (12.35 + side), -16), (0, -s, 0), side + 0.6)
    if bearing:
        bore, od, w = BEARING[bearing]
        g -= rod((0, 0, rear - 1), (0, 0, rear + w), (od + 0.1) / 2)
        g -= rod((0, 0, rear - 2), (0, 0, rear + 14), bore / 2 + 0.6)
    return Plane(origin=origin, x_dir=-Vector(*body), z_dir=axis) * g


def ring_face(a, b, y, n=3, count=48):
    pts = []
    for i in range(count):
        c, s = cos(tau * i / count), sin(tau * i / count)
        r = (abs(c / a) ** n + abs(s / b) ** n) ** (-1 / n)
        pts.append((r * c, y, r * s))
    return Face(Wire([Spline(*pts, periodic=True)]))


def spigot(g, y0, y1, rx, rz, ys):
    plug = extrude(ring_face(rx, rz, y0), y1 - y0, dir=(0, 1, 0))
    plug -= extrude(ring_face(rx - 3, rz - 3, y0 - 2), y1 - y0 + 4, dir=(0, 1, 0))
    for s in (-1, 1):
        plug -= rod((s * (rx - 5), ys, 0), (s * (rx + 1), ys, 0), PILOT)
    return g + plug


def j1_bracket():
    g = pocket((-40, 0, 0), (1, 0, 0), (0, -1, 0)) + box(-33.4, -26.5, -23, 23, -23, 23)
    g += box(-48, -33, -22.8, 12.8, 16.2, 22.8) + box(-48, -33, -22.8, 12.8, -22.8, -16.2)
    g -= rod((-34.5, 0, 0), (-31.6, 0, 0), 10.4)
    g -= rod((-31.7, 0, 0), (-30.4, 0, 0), 10.4)
    g -= rod((-30.5, 0, 0), (-25, 0, 0), 13.55)
    for y in (-19, 19):
        for z in (-19, 19):
            g -= rod((-33, y, z), (-25, y, z), 2.1)
    return g


def shoulder():
    g = pocket((0, 0, 14.5), (0, 0, 1), (0, 1, 0), "625") + rod((-24, 0, 0), (-16, 0, 0), 11)
    g += box(-6, 6, 34, 89, -33, -22) + rod((-33.8, 0, 0), (-23, 0, 0), 10)
    g -= rod((-36, 0, 0), (-30.5, 0, 0), 4.5)
    for y, z in ((7, 0), (-7, 0), (0, 7), (0, -7)):
        g -= screw(M3, (-20, y, z), (-1, 0, 0), 16)
    for y in (54, 68, 82):
        g -= rod((-10, y, -29.5), (10, y, -29.5), 1.4)
    return g


def j2t_bracket():
    g = pocket((0, -114, 0), (0, -1, 0), (0, 0, -1))
    for s in (-1, 1):
        a, b = sorted((s * 16.8, s * 29.5))
        g += box(a, b, -117.05, -104, -6, 6) + rod((s * 26, -117.8, 0), (s * 26, -117, 0), 2.4)
        g -= rod((s * 26, -119, 0), (s * 26, -105.8, 0), PILOT)
    return spigot(g, -83.17, -67, 18.63, 18.63, -73)


def j3_bracket():
    return spigot(pocket((16, -230, 0), (1, 0, 0), (0, 1, 0), "624"), -194.07, -180, 15.07, 15.43, -186)


for name, make in (("j1_bracket", j1_bracket), ("shoulder", shoulder), ("j2t_bracket", j2t_bracket), ("j3_bracket", j3_bracket)):
    part = Rot(90, 0, 0) * make()
    solids = part.solids()
    print(name, "solids", len(solids), "volume", round(part.volume, 1), "valid", part.is_valid)
    show(solids[0] if len(solids) == 1 else part, name)
