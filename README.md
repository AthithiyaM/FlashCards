# Flashcards

A small, self-contained web app for loading and studying flashcards in your browser.

## Run

Open `index.html` in a modern browser. No build tools are needed.

## Supported files

- **Anki text exports:** tab-separated `.tsv` or `.txt` files with the front and back in the first two columns and optional space-separated tags in the third column.
- **Anki deck packages:** `.apkg` files. The first two note fields are used as front and back; note tags are available for filtering. Images in the package are loaded with the cards.
- **CSV:** front and back in the first two columns; an optional third column can contain space-separated tags.
- **XLSX:** front, back, and optional tags in the first three columns.

Anki card HTML is rendered with a safe set of formatting tags. To show images, export the deck as an `.apkg`, enable **Include media**, and enable **Support older Anki versions** so the package uses a format this browser importer can read. Text exports contain media references but do not include the image files.

Example TSV (`<TAB>` represents one tab character):

```text
What is the capital of France?<TAB>Paris<TAB>Yellow Lecture1
What is 2 + 2?<TAB>4<TAB>Lecture1 SlideQuestion
```

## Study and filtering

- Select one or more tags to show cards that have **all** selected tags. Filtering keeps the imported card order.
- Use the All and Bad views to switch between the full deck and cards marked Bad.
- Prev/Next buttons and the left/right arrow keys move through cards. Click a card, press Enter/Space, or use Flip to reveal the answer.
- Shuffle changes the current view's order. Reset Order restores the imported order and clears Bad marks.
- Use **Edit card** while studying to edit the front, back, formatting, and tags. Edits are saved in this browser and restored when the same deck is imported again, if browser storage is available. Reset Order keeps edits.
- **Export TSV** downloads the full deck with edits and tags. TSV files contain image references, so keep the original Anki package for its bundled images.

Anki package support uses JSZip and sql.js from jsDelivr. Those libraries are loaded by the page when it opens.
