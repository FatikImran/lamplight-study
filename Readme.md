# Lamplight

Lamplight is a local laptop study app. Completing study tasks restores an illustrated hillside city and its tram. The initial expedition follows Fatik’s December 2026 GRE and HCI preparation.

![Lamplight showing the hillside city, study route, and recommended task](docs/expedition.png)

## Run on your laptop

Open **index.html** in a current version of Chrome, Edge, or Firefox. The app runs offline without installation, an account, or API keys.

Use the same browser profile and keep the app at the same file path to reopen your saved campaign. Progress is stored in the browser for this app. Private browsing, clearing site data, or switching browsers can affect access to it.

## Use the campaign

- **Edit** an existing task to adjust its finish line, planned day, difficulty, priority, progress units, or tram milestone status. **Add task** creates a new task and assigns a location based on difficulty.
- **Exam dates** lets you update the seeded HCI and GRE dates or add another exam.
- Pick a task from **Recommended next** or open any task on the route. Recommendations consider deadlines, planned days, priority, and saved checkpoints. Suggested task order does not prevent you from opening another task.
- Use **Save checkpoint** to record the cumulative amount done and where to pick up. **One more step** suggests a short action based on the checkpoint or task. **Mark complete** restores the task’s location.
- Open **Journal** to see your checkpoints and restored locations. The tram opens when all tasks marked as tram milestones are complete.

The initial route tracks 25 vocabulary lists and a final 250-word list, HCI study, missed vocabulary, the 84-page GRE guide, 85 error-log entries, a diagnostic mock, the 630-page Princeton book including its tests, and a final mock. HCI study and missed vocabulary start as single milestones so you can supply the syllabus or review count when you know it.

![Example journal after saving a checkpoint and restoring locations](docs/journal.png)

## Repository details

- **Name** · `lamplight-study` or `hillside-expedition`
- **Description** · An offline study planner where completed work restores a hillside city.
- **Topics** · `study-planner`, `gamification`, `gre`, `offline-first`, `vanilla-javascript`

## Develop

The app uses HTML, CSS, JavaScript, Canvas, and browser local storage. There is no build step. Run `node --check app.js` to check JavaScript syntax.
