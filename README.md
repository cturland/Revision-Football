# Revision Football

Revision Football is a vanilla HTML, CSS, and JavaScript browser game scaffold with an arcade-style classroom feel.

## Run Locally

Open `index.html` directly in a web browser.

No build step, server, backend, Node, framework, or external library is required.

## Files

- `index.html` contains the page structure and game interface.
- `styles.css` draws the arcade layout and CSS football pitch.
- `script.js` adds placeholder button behaviour for this first version.
- `sample-questions.csv` provides example revision questions.

## Current Version

This version loads questions from a CSV file using the browser FileReader API. Full gameplay, answer checking, movement rules, shooting rules, and scoring will be added later.

## CSV Format

Use this header:

```csv
question,answer,topic,difficulty
```

Multiple accepted answers can be separated with `|`.
