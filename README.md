# Hytteegg

Eggeklokke som sier fra når hvert egg skal i vannet, slik at alle blir ferdige samtidig.

- `index.html`, `style.css`, `app.js`: appen
- `plan.js`: regner ut når hvert egg skal i
- `sound.js`: lager lydsporet med høneklukk, plupp og hanegal
- `samples.js`: opptakene av høna og hanen, med kilder
- `birds/`: hønene og hanene på forsiden
- `sw.js`: gjør at appen virker uten nett. Øk versjonen i `CACHE` når filer endres.
- `tests/plan.test.js`: tester. På Mac:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc plan.js samples.js sound.js tests/plan.test.js`
