# Hacé tu parrilla

Configurador 3D de parrillas. Elegís medidas, varilla, achurera, patas y material; te muestra la parrilla en 3D y te calcula **qué cortes hacer y cuántas barras comprar**.

**Live:** https://lolosposaro.github.io/hace-tu-parrilla/

## Qué se puede configurar

| Panel | Opciones |
|---|---|
| Medidas | largo, fondo, altura de la rejilla sobre la brasa (8 cm fuego fuerte · 12 cm estándar · 14+ cm fuego lento), 1-3 hojas |
| Parrilla | varilla o rejilla, separación 10/15/20 mm (jig), achurera con su propio relleno y separación, abrir hojas (bisagra + cadena) |
| Material | acero dulce liso, hierro de construcción (aletado), inoxidable · Ø6/8/10/12 · ángulos de hojas y bastidor |
| Soporte | patas al piso, o 2 patas + ganchos al techo |
| Compra | barra de 6 m o 3 m (varilla y ángulo por separado), pérdida por corte, margen extra |

La pestaña **Taller** muestra la compra, los cortes barra por barra (first-fit decreasing), las piezas y la ferretería. Exporta **CSV** y **PDF** (3D + planta + cortes).

Teclado: `1-5` panel · `j/k` mover · `h/l` cambiar · `t` taller · `d` diseño · `c` CSV · `p` PDF · `r` centrar vista.

## Stack

Vite + TypeScript + Three.js, sin framework. jsPDF se carga solo al exportar.

```
src/design.ts   parámetros -> layout + lista de piezas (puro, sin DOM)
src/plan.ts     bin packing de cortes por perfil
src/scene.ts    vista 3D
src/export.ts   pestaña taller, CSV, PDF
src/main.ts     paneles, teclado, estado
referencia/     script Python original + cortes.csv (fixture de los tests)
```

## Desarrollo

```bash
npm ci
npm run dev     # http://localhost:5173/hace-tu-parrilla/
npm run lint
npm run typecheck
npm test        # vitest: el packer da exactamente lo mismo que referencia/cortes.csv
npm run build
```

## CI/CD

| Workflow | Cuándo | Qué hace |
|---|---|---|
| `ci.yml` | cada PR y push a `main` | lint (ESLint) + typecheck + tests + build. Es el check requerido **`check`**. |
| `preview.yml` | cada PR | publica un preview en `/hace-tu-parrilla/pr-preview/pr-<N>/` y lo comenta en el PR; se borra al cerrar. |
| `deploy.yml` | push a `main` | build y publica en la rama `gh-pages` (GitHub Pages). |
| `release.yml` | push a `main` | release-please: PR de release con `CHANGELOG.md`; al mergearlo crea el tag `vX.Y.Z`. |
| `dependabot.yml` + `dependabot-automerge.yml` | semanal | updates agrupados; patch/minor se mergean solos cuando pasa `check`. |

`main` está protegida: todo entra por PR con `check` en verde. Los PRs usan **auto-merge (squash)** y títulos [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `ci:`…) para el changelog.

> Valores orientativos. Verificá medidas antes de cortar y soldar.
