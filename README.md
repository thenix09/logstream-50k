# LogStream 50K

Script Wars 2026 · Task 04 · TheniX

A live log viewer built with HTML, CSS and vanilla JavaScript. No dependencies or build step.

![Streaming dashboard with row count and error chart](dashboard.png)

## Run

Run `python -m http.server 8000` in the project folder and open http://localhost:8000/ so the browser can load the search worker over HTTP. For GitHub Pages, publish the root of main with all eight files together.

## Try it

1. Watch the total climb by 25 per second. Scroll up to read history while new records arrive. Jump to latest resumes following. Pause stream stops generation itself.
2. Select ERROR. Search for `timeout` or enable .* and enter `timeout|failed`. Enter and Shift+Enter move forward and back, wrapping at either end. The count measures matching rows. Every occurrence in a visible field is highlighted.
3. Try `[` in regex mode to see validation. Switch back to literal mode to search punctuation safely.
4. Zoom out and resize while checking `document.querySelectorAll('.log-row').length` in DevTools.

![Filtered errors with regex highlights and active match](search.png)

## 01 · How does scrolling stay under 60 rows?

In [app.js](app.js), scroll and ResizeObserver events call `schedule()`, which coalesces work into one animation frame. `render()` gives the spacer a height of filtered count × 40 CSS pixels. It computes the first visible index with `Math.floor(view.scrollTop / ROW)` and starts the pool up to four rows earlier.

```js
const count=Math.min(n,CAP,Math.ceil(height/ROW)+8);
const from=Math.max(0,Math.min(first-4,n-count));
resizePool(count);
pool.style.transform='translateY('+from*ROW+'px)';
rows.forEach((el,i)=>paint(el,from+i));
```

CAP is 60. The viewport tops out at 2,200 CSS pixels, so even 55 fully visible lines fit with overscan. Only `resizePool()` creates rows. It grows or shrinks the existing pool to the capped count. `paint()` reuses each row’s five cells and skips unchanged records and highlight ranges. Positions come from absolute indices so rounding errors cannot accumulate.

## 02 · Who moved the scrollbar? How does Next Match handle filters?

`setTop()` writes the clamped offset and immediately reads the browser’s actual scrollTop into previousTop. The later scroll event sees the same value. A smaller offset means the reader moved up. An upward wheel gesture also calls `follow(false)` before the next render. With pinned false, arrivals still extend the spacer but leave the reader in place. Scrolling down to the bottom or pressing Jump to latest restores following.

`filterLogs()` rebuilds the filtered array using the same `accept()` predicate as incoming records. Plain queries use `scanLiteral()` in 5 ms slices without a worker or timeout. Regex mode uses `scan()` to send indices in that array to [search.js](search.js). A new query or filter terminates the previous worker. Only new rows need scanning between changes. Invalid patterns show an alert and a 2.5-second watchdog stops stalled searches.

`navigate()` turns following off and uses the matching filtered index, never the original line ID. For index 100 and a 400 px viewport the target is 100 × 40 − floor((400 − 40) / 2) = 3,820 px, clamped at the ends.

## Stream and memory

[generator.js](generator.js) creates 50,000 synthetic records across four levels. The scheduler advances in 40 ms steps using performance.now(). After a suspension longer than ten seconds it skips the backlog. The canvas plots 60 groups of 25 records and reports the ERROR percentage across the last 1,500 records, equivalent to 60 seconds of active streaming.

Total logs counts all generated records. Filtered logs counts retained records matching the selected level. Above 100,000 records the oldest batch of about 5,000 expires, the reading position is adjusted and search is rebuilt. Refresh starts a new session.
