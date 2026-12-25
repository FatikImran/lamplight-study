# Lamplight

Lamplight is a local laptop study app. Completing study tasks restores an illustrated hillside city and its tram. The initial expedition follows Fatik’s December 2026 GRE and HCI preparation.

![Full-window vocabulary quest with a quote over the sky](docs/live-quest.png)

## Run on your laptop

Open **index.html** in a current version of Chrome, Edge, or Firefox. The app runs offline without installation, an account, or API keys.

Use the same browser profile and keep the app at the same file path to reopen your saved campaign. Progress is stored in the browser for this app. Private browsing, clearing site data, or switching browsers can affect access to it.

## Use the campaign

- **Edit** an existing task to adjust its finish line, planned day, difficulty, priority, progress units, or tram milestone status. **Add task** creates a new task and assigns a location based on difficulty.
- Lamplight opens with your current quest filling the window. Press **Escape** to reveal the controls and game menu, then press it again to return to the scene. **Route** lets you choose or edit goals. **City** opens the skyline and treasury.
- Ambience follows the scene, from birds and wind in the fields to running water at the bridge. Finishing lists, earning coins, and buying upgrades play distinct reward sounds. A browser may wait for your first keypress or click before playing sound. The Escape menu remembers separate **Ambience** and **Effects** volume settings. **Mute** controls ambience, and setting **Effects** to zero silences reward sounds.
- **Exam dates** lets you update the seeded HCI and GRE dates or add another exam.
- Pick a task from **Recommended next** or open any task on the route. Recommendations consider deadlines, planned days, priority, and saved checkpoints. Suggested task order does not prevent you from opening another task.
- At the top of the expedition, the live quest shows your current vocabulary list. Set a target of 1–120 minutes, press **Start**, and drag **Adjust pace** forward or back as needed. You can pause, reset, or turn ambient motion off. Your timing settings are saved per list.
- Click **Finish list** when the work is done. It saves your completion, lights a lantern in the city, and opens the next scene. The pace timer and slider control the scene and never grant completion. The last lantern represents the final 250-word list. Other tasks keep their quick completion buttons and focus sessions.
- Each area has its own activity and each list has a named project. Finished projects stay visible in the background of later scenes in the same area. The project strip marks the current build and tells you which list opens the next area.
- Open a location on the city map to see its focus scene. The GRE error log repairs workshop gears, and the Princeton book builds the observatory. Use **Finish next page** or **Finish next entry** to animate one unit, or save a cumulative checkpoint to animate several at once. Each scene restores from your saved study progress.
- The city starts to quiet after an hour without new study progress and becomes dormant after four hours. Its lights and quotes reflect time away, even while the browser is closed. Logging a new checkpoint wakes it. Notes, pace changes, and re-entering previously credited work leave the clock alone.
- Open **City** at the top to see the treasury. New progress earns coins toward each task’s budget, and finishing the task adds a bonus. Spend coins on a fountain in the lower plaza, a night market beside the tramline, or a royal balcony on the hilltop tower. **Show on skyline** highlights the matching numbered marker. Existing saved progress is credited once when you first open this version.
- Use **Adjust progress manually** and **Save checkpoint** to enter a cumulative total or record where to pick up. **One more step** suggests a short action based on the checkpoint or task. **Mark complete** restores the task’s location.
- The tram opens when all tasks marked as tram milestones are complete.

The initial route tracks 25 vocabulary lists and a final 250-word list, 24 HCI lecture slides, the missed-vocabulary flashcard deck, the 84-page GRE guide, 85 error-log entries, a diagnostic mock, the 630-page Princeton book including its tests, and a final mock.

Quest 3 is a 120 km flashcard review on the Crown Express. Try to recall the word, press **Space** to flip the card, then press **1** for **Again** or **2** for **Got it**. Misses return for another attempt and stay on the next revision pass even after a correct retry. A word leaves the revision list after clean recall over separate passes and stays available in **Review all words**. **Review past misses** keeps a history of words you have missed in Lamplight. The landscape keeps moving while you study. Only a newly recalled card reduces the distance counter.

Press **H** to tuck away the card or bring it back. Click the 3D carriage and move your mouse to look around from your seat. Press **Escape** to release the mouse and show the menu. If your browser blocks mouse capture, click and drag to look. The Crown of Recall constellation appears after the diagnostic mock in Quest 6.

The merged local deck contains 452 headwords. Screenshot meanings and examples are preserved. Supplemental senses use paraphrased definitions, original examples, and dictionary source links on the back of each card.

Choose **Route → Add task → Vocabulary revision preset** to start another Crown Express pass. Each task saves its own place while sharing your revision history. Quest 3 and revision tasks show one milestone per word in the current pass. Outside the train, the sky fades through sunset, night, and sunrise as you complete the route.

![Crown Express window view halfway to the station](docs/crown-express.png)

In the HCI quest, press **Escape** and choose any unfinished slide. The adjustable timer warms that slide’s Lecture Hall window as you study. A soft chime uses the **Effects** volume when the timer runs out, including with the menu closed. **Finish slide** lights the window permanently and records the slide, even if you study out of order. Each slide remembers its own pace and planned minutes.

The HCI revision Star Atlas and the 84-page GRE guide both support **Start all**. It runs unfinished timers in order using each step’s saved duration. In the GRE guide, the submersible scans seven sectors of the Sunken Chart. Select any unfinished page with **Escape**, adjust its timer, and choose **Finish page** to light its beacon permanently. Timer expiry advances the dive without awarding page completion.

![Building the list 12 stone arch with the completed timber footbridge upstream](docs/bridge-quest.png)

![City treasury and the purchased Moonwell Fountain in the skyline](docs/city-treasury.png)

![Vocabulary focus session with two fully lit chapters](docs/vocabulary-session.png)

![Example journal after saving a checkpoint and restoring locations](docs/journal.png)

## Repository details

- **Name** · `lamplight-study` or `hillside-expedition`
- **Description** · An offline study planner where completed work restores a hillside city.
- **Topics** · `study-planner`, `gamification`, `gre`, `offline-first`, `vanilla-javascript`

## Develop

The app uses HTML, CSS, JavaScript, Canvas, and browser local storage. There is no build step. Run `node --check app.js` and `node --check quest.js` to check JavaScript syntax.
