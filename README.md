# Flashcards

A small, self-contained web app for loading and studying flashcards in your browser.

## Run

Open `index.html` in a modern browser. No build tools are needed.

## Supported files

- **Anki text exports:** tab-separated `.tsv` or `.txt` files with the front and back in the first two columns and optional space-separated tags in the third column.
- **CSV:** front and back in the first two columns; an optional third column can contain space-separated tags.
- **XLSX:** front, back, and optional tags in the first three columns.

For Anki, export notes as a tab-separated text file and include the Tags field. Native `.apkg` packages are not supported.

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
