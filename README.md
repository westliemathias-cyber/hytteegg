# Hytteegg

Eggeklokke som sier fra når hvert egg skal i vannet, slik at alle blir ferdige samtidig.

- `index.html`, `style.css`, `app.js`: appen
- `plan.js`: regner ut når hvert egg skal i
- `sound.js`: lager lydsporet med høneklukk og hanegal
- `samples.js`: lydene av høna og hanen
- `quotes.js`: visdomsordene som vises når eggene er ferdige
- `birds/`: hønene og hanene på forsiden
- `sw.js`: gjør at appen virker uten nett. Når filer endres: øk `CACHE` her og `VERSION` i `app.js` til samme tall.
- `tests/plan.test.js`: tester. På Mac:
  `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc plan.js quotes.js samples.js sound.js tests/plan.test.js`
