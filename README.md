# Viva Anatomy Theatre

A 3D medical education website. Learn the body by opening it.

**Live site:** https://cyrusemma.github.io/viva-anatomy-theatre/

- **Opening film**: scroll to peel the skin, separate the muscles and follow the vessels to a beating heart.
- **Atlas**: more than 1,700 named structures to search, isolate and take apart.
- **Heart**: the cardiac cycle, the conduction system and coronary artery territories.
- **How a baby is formed**: fourteen chapters from ovary to birth, with swimming sperm, fertilisation, cell division, implantation, growth by week and a conception simulator you can run.
- **Operations**: coronary artery bypass, open appendicectomy and craniotomy for extradural clot, step by step.
- **Test yourself**: name the structure, multiple choice and oral exam questions.

Viva is a study aid. It is not a medical device or medical advice, and its teaching content has not yet been reviewed by a clinician.

## Run it on your computer

There is nothing to install or build. The site is in `docs/`. Serve that folder and open it in a browser:

```
python3 -m http.server 8000 -d docs
```

Then go to http://localhost:8000. Opening `index.html` directly from disk will not work, because browsers block modules and data files loaded that way.

## Put it online

The site is plain static files, so any static host works. With GitHub Pages: **Settings > Pages > Deploy from a branch > main > /docs**.

## Where things are

| Path | What it holds |
| --- | --- |
| `docs/index.html`, `docs/css/` | Page structure and styles |
| `docs/js/content.js` | All teaching text and questions |
| `docs/js/view-*.js` | One file for each part of the site |
| `docs/js/op-*.js` | The three operations |
| `docs/js/life*.js`, `docs/js/cells.js` | How a baby is formed: scenes, text, live panels, cells |
| `docs/js/sound.js` | Every sound, made in the browser |
| `docs/js/engine.js`, `docs/js/tissue.js`, `docs/js/kit.js` | Rendering, tissue surfaces, instruments and incisions |
| `docs/data/` | Anatomy names and notes, and the 3D models at three levels of detail |

## Speed

The site times itself on each device, starts at a level that fits, and lowers sharpness before it lets motion stutter. Add `?level=0` to `?level=5` to the address to fix the level yourself. Models are decoded in a background worker, and nothing is redrawn while the picture is still.



## Credits and licences

- Anatomy: [Z-Anatomy](https://www.z-anatomy.com), CC BY-SA 4.0, derived from BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan. Simplified, recoloured and split for this site.
- Sectioned heart, kidneys, female reproductive organs and placenta: [HuBMAP Human Reference Atlas](https://humanatlas.io), CC BY 4.0. One vessel was renamed.
- The baby at each week, the cells and the instruments were modelled for this site.
- Structure notes: Wikipedia, collected by Z-Anatomy, CC BY-SA 3.0.
- CT image: [James Heilman, MD](https://commons.wikimedia.org/wiki/File:EpiduralHematoma.jpg), CC BY-SA 4.0.
- Appendix photograph: [Hic et nunc](https://commons.wikimedia.org/wiki/File:Appendix_vermiformis.jpg), public domain.
- Lighting panorama: [Poly Haven](https://polyhaven.com), CC0.
- [three.js](https://threejs.org) and [meshoptimizer](https://github.com/zeux/meshoptimizer), MIT.

The adapted anatomy data in `docs/data/` is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
