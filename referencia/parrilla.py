#!/usr/bin/env python3
"""Parrilla para el cuñado - generador paramétrico de plano, lista de compra y cortes.

Uso:  python3 parrilla.py [--L 2000] [--D 1000] [--panels 2] [--gap 15] [--top 850] [--out ../out]
Genera: index.html (plano + tablas), cortes.csv, parrilla.dxf
Todas las medidas en mm.
"""
import argparse, csv, math, os, html

ap = argparse.ArgumentParser()
ap.add_argument("--L", type=float, default=2000, help="largo total (X)")
ap.add_argument("--D", type=float, default=1000, help="profundidad total (Y)")
ap.add_argument("--panels", type=int, default=2, help="cantidad de hojas de parrilla")
ap.add_argument("--rod", type=float, default=8, help="diámetro de varilla")
ap.add_argument("--gap", type=float, default=15, help="luz libre entre varillas")
ap.add_argument("--top", type=float, default=850, help="altura de la superficie de cocción al piso")
ap.add_argument("--stock", type=float, default=6000, help="largo de barra comercial")
ap.add_argument("--kerf", type=float, default=3, help="pérdida por corte")
ap.add_argument("--ach", type=float, default=300, help="ancho del sector achurera (0 = sin)")
ap.add_argument("--shelf", type=int, default=1, help="estante inferior 1/0")
ap.add_argument("--out", default="../out")
a = ap.parse_args()

KG = 0.00785  # kg/m por mm2 de sección (acero 7850 kg/m3)

# ---------- perfiles ----------
A1 = dict(name='Ángulo 1" x 1/8"', w=25.4, t=3.2)       # hojas de parrilla
A2 = dict(name='Ángulo 1 1/4" x 3/16"', w=31.75, t=4.8)  # bastidor, patas, estante
for p in (A1, A2):
    p["kgm"] = (2 * p["w"] - p["t"]) * p["t"] * KG
ROD = dict(name=f'Redondo liso Ø{a.rod:g} mm', kgm=math.pi / 4 * a.rod ** 2 * KG)

# ---------- geometría de una hoja ----------
pw = a.L / a.panels                       # ancho de hoja (X)
edge = 5                                  # holgura rod-lado
U = pw - 2 * (A1["w"] + edge)             # zona útil para varillas
ROD6 = dict(name="Redondo liso Ø6 mm", kgm=math.pi / 4 * 36 * KG)
def layout(width, d, gap):
    k_ = int((width + gap) // (d + gap))
    return k_, (width - d) / (k_ - 1)
rod_len = a.D - 10                        # 5 mm de retranqueo por lado
ach_w = a.ach if a.ach > 0 else 0
panel_rods = []
aw = n_cx = 0
for i in range(a.panels):
    last = (i == a.panels - 1) and ach_w > 0
    Um = U - (ach_w if last else 0)
    nm, pm = layout(Um, a.rod, a.gap)
    if i == 0:
        n, pitch = nm, pm
        real_gap = pitch - a.rod
    lst = [(A1["w"] + edge + a.rod / 2 + j * pm, a.rod) for j in range(nm)]
    if last:
        ach_x0 = A1["w"] + edge + Um + 10
        aw = ach_w - 10
        na, pa = layout(aw, 6, 6)
        lst += [(ach_x0 + 3 + j * pa, 6) for j in range(na)]
        n_cx = int((rod_len - 6) // 50) + 1
        cx_pitch = (rod_len - 6) / (n_cx - 1)
        cx_y = [5 + 3 + j * cx_pitch for j in range(n_cx)]
    panel_rods.append(lst)
N8 = sum(1 for l in panel_rods for _, d_ in l if d_ == a.rod)
N6 = sum(1 for l in panel_rods for _, d_ in l if d_ == 6)
side_len = round(a.D - 2 * A1["w"])       # laterales (Y) de la hoja
mid_len = round(pw - 2 * A1["w"])         # travesaño central de la hoja
bast_cross = round(a.D - 2 * A2["w"])     # travesaños del bastidor
leg_len = round(a.top - A2["w"] - A1["w"] - a.rod)
shelf_z = 250                             # estante inferior (altura al piso)

pieces = {  # perfil -> [(rótulo, largo, cantidad)]
    "rod": [("Varilla de cocción", rod_len, N8), ("Manija (doblar en U)", 400, 2 * a.panels)],
    "rod6": [("Varilla achurera", rod_len, N6), ("Travesaño achurera", round(aw), n_cx)] if ach_w else [],
    "a1": [("Hoja · frente/fondo", pw, 2 * a.panels),
           ("Hoja · laterales", side_len, 2 * a.panels),
           ("Hoja · travesaño central", mid_len, a.panels)],
    "a2": [("Bastidor · largueros", a.L, 2),
           ("Bastidor · travesaños", bast_cross, a.panels + 1),
           ("Patas", leg_len, 6)] + ([("Estante · largueros", a.L, 2),
           ("Estante · travesaños", bast_cross, a.panels + 1)] if a.shelf else []),
}
prof = {"rod": ROD, "rod6": ROD6, "a1": A1, "a2": A2}


def pack(items):
    flat = sorted([(l, lab) for lab, l, q in items for _ in range(q)], reverse=True)
    bars = []
    for l, lab in flat:
        for b in bars:
            if b["used"] + l + a.kerf <= a.stock:
                b["cuts"].append((lab, l)); b["used"] += l + a.kerf; break
        else:
            bars.append(dict(cuts=[(lab, l)], used=l + a.kerf))
    return bars


res = {}
for k, items in pieces.items():
    if not items:
        res[k] = dict(bars=[], total=0.0, kg=0.0); continue
    bars = pack(items)
    total_len = sum(l * q for _, l, q in items) / 1000
    res[k] = dict(bars=bars, total=total_len, kg=total_len * prof[k]["kgm"])
total_kg = sum(r["kg"] for r in res.values())

# ---------- CSV de cortes ----------
os.makedirs(a.out, exist_ok=True)
with open(os.path.join(a.out, "cortes.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["perfil", "barra", "pieza", "largo_mm"])
    for k in pieces:
        for i, b in enumerate(res[k]["bars"], 1):
            for lab, l in b["cuts"]:
                w.writerow([prof[k]["name"], i, lab, f"{l:g}"])

# ---------- DXF ----------
try:
    import ezdxf
    d = ezdxf.new("R2010"); d.units = 4; m = d.modelspace()
    for nm, col in (("MARCO", 7), ("VARILLAS", 3), ("BASTIDOR", 5), ("COTAS", 1)):
        d.layers.add(nm, color=col)
    def rect(x, y, w_, h_, layer):
        m.add_lwpolyline([(x, y), (x + w_, y), (x + w_, y + h_), (x, y + h_)], close=True, dxfattribs={"layer": layer})
    rect(0, 0, a.L, a.D, "BASTIDOR")
    for i in range(a.panels):
        x0 = i * pw
        rect(x0, 0, pw, a.D, "MARCO")
        rect(x0 + A1["w"], A1["w"], pw - 2 * A1["w"], a.D - 2 * A1["w"], "MARCO")
        m.add_line((x0 + A1["w"], a.D / 2), (x0 + pw - A1["w"], a.D / 2), dxfattribs={"layer": "MARCO"})
        for xr, dd in panel_rods[i]:
            m.add_line((x0 + xr, 5), (x0 + xr, 5 + rod_len), dxfattribs={"layer": "VARILLAS"})
        if ach_w and i == a.panels - 1:
            for yy in cx_y:
                m.add_line((x0 + ach_x0, yy), (x0 + ach_x0 + aw, yy), dxfattribs={"layer": "VARILLAS"})
    m.add_text(f"{a.L:g} x {a.D:g} mm", dxfattribs={"layer": "COTAS", "height": 30}).set_placement((0, -60))
    d.saveas(os.path.join(a.out, "parrilla.dxf"))
except Exception as e:  # el DXF es opcional
    print("DXF omitido:", e)

# ---------- SVG ----------
def f1(v): return f"{v:.1f}"

def dim_h(x1, x2, y, txt, up=True, s=1):
    o = -6 if up else 6
    return (f'<g class="dim"><line x1="{x1}" y1="{y}" x2="{x2}" y2="{y}"/>'
            f'<line x1="{x1}" y1="{y-4}" x2="{x1}" y2="{y+4}"/><line x1="{x2}" y1="{y-4}" x2="{x2}" y2="{y+4}"/>'
            f'<text x="{(x1+x2)/2}" y="{y+(-6 if up else 14)}" text-anchor="middle">{txt}</text></g>')

def dim_v(x, y1, y2, txt, left=True):
    tx = x - 8 if left else x + 8
    anchor = "end" if left else "start"
    return (f'<g class="dim"><line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}"/>'
            f'<line x1="{x-4}" y1="{y1}" x2="{x+4}" y2="{y1}"/><line x1="{x-4}" y1="{y2}" x2="{x+4}" y2="{y2}"/>'
            f'<text x="{tx}" y="{(y1+y2)/2+4}" text-anchor="{anchor}">{txt}</text></g>')

# 1) PLANTA (escala 0,5)
S = 0.5
ox, oy = 95, 50
W, H = a.L * S, a.D * S
svg = [f'<svg viewBox="0 0 {W+170:.0f} {H+130:.0f}" role="img" aria-label="Planta de la parrilla">']
svg.append(f'<rect class="bast" x="{ox}" y="{oy}" width="{W}" height="{H}"/>')
for i in range(a.panels):
    x0 = ox + i * pw * S
    svg.append(f'<rect class="frame" x="{x0}" y="{oy}" width="{pw*S}" height="{H}"/>')
    svg.append(f'<rect class="frame" x="{x0+A1["w"]*S}" y="{oy+A1["w"]*S}" width="{(pw-2*A1["w"])*S}" height="{(a.D-2*A1["w"])*S}"/>')
    svg.append(f'<line class="frame" x1="{x0+A1["w"]*S}" y1="{oy+H/2}" x2="{x0+(pw-A1["w"])*S}" y2="{oy+H/2}"/>')
    for xr, dd in panel_rods[i]:
        x = x0 + xr * S
        svg.append(f'<line class="{"rod" if dd == a.rod else "rod6"}" x1="{f1(x)}" y1="{oy+5*S}" x2="{f1(x)}" y2="{oy+(5+rod_len)*S}"/>')
    if ach_w and i == a.panels - 1:
        for yy in cx_y:
            svg.append(f'<line class="rod6" x1="{x0+ach_x0*S}" y1="{oy+yy*S}" x2="{x0+(ach_x0+aw)*S}" y2="{oy+yy*S}"/>')
        svg.append(dim_h(x0 + ach_x0 * S, x0 + (ach_x0 + aw) * S, oy + H + 44, f"achurera {a.ach:g}"))
for i in range(a.panels + 1):  # patas (x en 0, L/2, L)
    pass
for lx in (0, a.L / 2, a.L):
    for ly in (0, a.D):
        cx = ox + min(max(lx, A2["w"] / 2), a.L - A2["w"] / 2) * S
        cy = oy + min(max(ly, A2["w"] / 2), a.D - A2["w"] / 2) * S
        svg.append(f'<rect class="leg" x="{cx-A2["w"]*S/2}" y="{cy-A2["w"]*S/2}" width="{A2["w"]*S}" height="{A2["w"]*S}"/>')
svg.append(dim_h(ox, ox + W, oy - 14, f"{a.L:g} mm"))
svg.append(dim_h(ox, ox + pw * S, oy + H + 26, f"hoja 1 · {pw:g}"))
if a.panels > 1:
    svg.append(dim_h(ox + pw * S, ox + W, oy + H + 26, f"hoja 2 · {pw:g}") if a.panels == 2 else "")
svg.append(dim_v(ox - 14, oy, oy + H, f"{a.D:g}"))
svg.append(f'<text class="lbl" x="{ox+W/2}" y="{oy+H+60}" text-anchor="middle">Planta · varillas Ø{a.rod:g} · paso {pitch:.1f} mm (luz {real_gap:.1f} mm) · frente abajo</text>')
svg.append('</svg>')
plan_svg = "\n".join(svg)

# 2) ELEVACIÓN FRONTAL (escala 0,5)
bast_t, pan_t = A2["w"], A1["w"]
z_bast = leg_len + bast_t  # parte superior del bastidor
svg = [f'<svg viewBox="0 0 {W+170:.0f} {a.top*S+110:.0f}" role="img" aria-label="Elevación frontal">']
gy = 50 + a.top * S  # piso
def zy(z): return gy - z * S
svg.append(f'<line class="floor" x1="{ox-30}" y1="{gy}" x2="{ox+W+30}" y2="{gy}"/>')
for lx in (0, a.L / 2, a.L):
    cx = ox + min(max(lx, A2["w"] / 2), a.L - A2["w"] / 2) * S
    svg.append(f'<rect class="leg" x="{cx-A2["w"]*S/2}" y="{zy(leg_len)}" width="{A2["w"]*S}" height="{leg_len*S}"/>')
svg.append(f'<rect class="bast" x="{ox}" y="{zy(leg_len+bast_t)}" width="{W}" height="{bast_t*S}"/>')
if a.shelf: svg.append(f'<rect class="bast" x="{ox}" y="{zy(shelf_z+bast_t)}" width="{W}" height="{bast_t*S}"/>')
for i in range(a.panels):
    svg.append(f'<rect class="frame" x="{ox+i*pw*S}" y="{zy(z_bast+pan_t)}" width="{pw*S}" height="{pan_t*S}"/>')
    for xr, dd in panel_rods[i]:
        x = ox + (i * pw + xr) * S
        svg.append(f'<circle class="rodc" cx="{f1(x)}" cy="{zy(z_bast+pan_t+dd/2)}" r="{max(dd*S/2,1.2)}"/>')
svg.append(dim_v(ox + W + 24, gy - a.top * S, gy, f"{a.top:g} mm", left=False))
svg.append(dim_v(ox - 14, zy(leg_len), gy, f"patas {leg_len}"))
svg.append(f'<text class="lbl" x="{ox+W/2}" y="{gy+36}" text-anchor="middle">Elevación frontal · superficie de cocción a {a.top:g} mm {('· estante a %d mm' % shelf_z) if a.shelf else ''}</text>')
svg.append('</svg>')
front_svg = "\n".join(svg)

# 3) ELEVACIÓN LATERAL
Dw = a.D * S
svg = [f'<svg viewBox="0 0 {Dw+170:.0f} {a.top*S+110:.0f}" role="img" aria-label="Elevación lateral">']
svg.append(f'<line class="floor" x1="{ox-30}" y1="{gy}" x2="{ox+Dw+30}" y2="{gy}"/>')
for ly in (0, a.D):
    cx = ox + min(max(ly, A2["w"] / 2), a.D - A2["w"] / 2) * S
    svg.append(f'<rect class="leg" x="{cx-A2["w"]*S/2}" y="{zy(leg_len)}" width="{A2["w"]*S}" height="{leg_len*S}"/>')
svg.append(f'<rect class="bast" x="{ox}" y="{zy(leg_len+bast_t)}" width="{Dw}" height="{bast_t*S}"/>')
if a.shelf: svg.append(f'<rect class="bast" x="{ox}" y="{zy(shelf_z+bast_t)}" width="{Dw}" height="{bast_t*S}"/>')
svg.append(f'<rect class="frame" x="{ox}" y="{zy(z_bast+pan_t)}" width="{Dw}" height="{pan_t*S}"/>')
svg.append(f'<rect class="rodbar" x="{ox+5*S}" y="{zy(z_bast+pan_t+a.rod)}" width="{rod_len*S}" height="{max(a.rod*S,2)}"/>')
svg.append(dim_h(ox, ox + Dw, gy + 18, f"{a.D:g} mm", up=False))
svg.append(f'<text class="lbl" x="{ox+Dw/2}" y="{gy+46}" text-anchor="middle">Elevación lateral</text>')
svg.append('</svg>')
side_svg = "\n".join(svg)

# 4) DETALLE a escala 10:1 (cinco varillas sobre el ala del ángulo)
k = 5
svg = [f'<svg viewBox="0 0 330 150" role="img" aria-label="Detalle de varillas">']
yb = 85
x0 = 30
svg.append(f'<rect class="frame" x="{x0-10}" y="{yb+a.rod*k/2}" width="{4*pitch*k+a.rod*k+20}" height="{A1["t"]*k}"/>')
for j in range(5):
    cx = x0 + a.rod*k/2 + j * pitch * k
    svg.append(f'<circle class="rodc" cx="{cx:.1f}" cy="{yb}" r="{a.rod*k/2}"/>')
svg.append(dim_h(x0 + a.rod*k/2, x0 + a.rod*k/2 + pitch*k, yb - 36, f"paso {pitch:.1f}"))
svg.append(dim_h(x0 + a.rod*k, x0 + pitch*k, yb + 40, f"luz {real_gap:.1f}", up=False))
svg.append(f'<text class="lbl" x="{x0-10}" y="24">Detalle 5:1 · Ø{a.rod:g} mm sobre el ala del ángulo</text>')
svg.append('</svg>')
detail_svg = "\n".join(svg)


def bars_tbl(key):
    out = []
    for i, b in enumerate(res[key]["bars"], 1):
        cnt = {}
        for lab, l in b["cuts"]:
            cnt[(lab, l)] = cnt.get((lab, l), 0) + 1
        txt = " + ".join(f"{q}× {l:g} <small>({lab})</small>" for (lab, l), q in cnt.items())
        sobra = a.stock - sum(l for _, l in b["cuts"])
        out.append(f"<tr><td>{i}</td><td>{txt}</td><td class='n'>{sobra:g}</td></tr>")
    return "\n".join(out)

tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "template.html"), encoding="utf-8").read()
vals = dict(
    L=f"{a.L:g}", D=f"{a.D:g}", PANELS=a.panels, PW=f"{pw:g}", N=n, NTOT=N8, N6=N6, AW=f'{aw:.0f}', NCX=n_cx, ACH=f'{a.ach:g}', PITCH=f"{pitch:.1f}", GAP=f"{real_gap:.1f}",
    ROD=f"{a.rod:g}", RODLEN=f"{rod_len:g}", TOP=f"{a.top:g}", LEG=leg_len, SIDE=side_len, MID=mid_len, BCROSS=bast_cross,
    BARS_ROD=len(res["rod"]["bars"]), BARS_R6=len(res["rod6"]["bars"]), M_R6=f"{res['rod6']['total']:.1f}", KG_R6=f"{res['rod6']['kg']:.0f}", T_R6=bars_tbl("rod6"), BARS_A1=len(res["a1"]["bars"]), BARS_A2=len(res["a2"]["bars"]),
    M_ROD=f"{res['rod']['total']:.1f}", M_A1=f"{res['a1']['total']:.1f}", M_A2=f"{res['a2']['total']:.1f}",
    KG_ROD=f"{res['rod']['kg']:.0f}", KG_A1=f"{res['a1']['kg']:.0f}", KG_A2=f"{res['a2']['kg']:.0f}", KG_TOT=f"{total_kg:.0f}",
    KG_PANEL=f"{(res['rod']['kg'] + res['rod6']['kg'] + res['a1']['kg'])/a.panels:.0f}",
    A1=A1["name"], A2=A2["name"], RODNAME=ROD["name"], STOCK=f"{a.stock:g}",
    PLAN=plan_svg, FRONT=front_svg, SIDE_SVG=side_svg, DETAIL=detail_svg,
    T_ROD=bars_tbl("rod"), T_A1=bars_tbl("a1"), T_A2=bars_tbl("a2"),
)
for key, v in vals.items():
    tpl = tpl.replace("{{" + key + "}}", str(v))
open(os.path.join(a.out, "index.html"), "w", encoding="utf-8").write(tpl)
print(f"hojas {a.panels} x {pw:g}x{a.D:g} | varillas/hoja {n} paso {pitch:.2f} luz {real_gap:.2f} largo {rod_len:g}")
print(f"barras 6 m: redondo {len(res['rod']['bars'])}, {A1['name']} {len(res['a1']['bars'])}, {A2['name']} {len(res['a2']['bars'])}")
print(f"peso total ≈ {total_kg:.0f} kg  (varilla {res['rod']['kg']:.0f}, A1 {res['a1']['kg']:.0f}, A2 {res['a2']['kg']:.0f}) | pata {leg_len}")
