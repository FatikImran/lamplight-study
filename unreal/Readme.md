# Crown Express for Windows

An isolated Unreal Engine 5.9 prototype of Lamplight Quest 3. The native build starts in a seat beside the window of an original railway carriage, with a country landscape, a table and a flashcard overlay. This first pass uses code-built geometry and an Unreal lighting setup. The carriage has no imported production art.

![Browser experience that informed the native prototype](../docs/crown-express.png)

The image above is the browser carriage. An Unreal screenshot and performance capture require the engine build to run.

## Run on this laptop

1. Install **Unreal Engine 5.9** through the Unreal Engine **Library** in Epic Games Launcher. [Epic installation guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/install-unreal-engine)
2. In Visual Studio Installer, modify your existing Visual Studio 2026 installation. Make sure **Game development with C++**, the Windows SDK, and the **MSVC v14.50 LTSC x64/x86** component are installed. Epic's 5.9 guidance calls out v14.50 for Visual Studio 2026 and excludes v14.51. [Epic compiler compatibility](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine)
3. From the Lamplight repository in PowerShell, run:

   ```powershell
   pwsh -File .\unreal\Tools\Start-CrownExpress.ps1
   ```

   An engine installed elsewhere can be selected with `-EngineRoot 'D:\Epic Games\UE_5.9'`. Add `-BuildOnly` to compile without launching the game. The first launch may compile shaders. The viewport opens at 1920 × 1080 in windowed mode.

The Unreal engine was not present during implementation, so Unreal Build Tool, rendering, and the frame-rate target have yet to be verified. The Win64 C++ recall queue and the exported deck were verified locally. The browser entry point and save data are separate.

## In the carriage

| Control | Action |
| --- | --- |
| Mouse | Look around from the seat, with bounded yaw and pitch |
| Esc | Release the mouse |
| Left click | Return to mouse look |
| R | Center the view |
| H | Tuck away or retrieve the card |
| Space | Reveal or hide the original meanings and examples |
| 1 / 2 | Again / Got it |
| Enter | Finish the review once all words are recalled |
| Q | Quit while the mouse is released |

Correct recall advances the 120 km route and moves the world past the window in a short burst. A missed card comes back after four other ratings or 15 seconds. Native progress saves by a stable word ID and resumes in the Windows build. The final arrangement opens onto Crown Station and waits for **Enter**.

## Refresh the deck

Run `node .\unreal\Tools\export-deck.mjs` after changing `vocab-deck.js`. The launcher also runs the exporter. The local JSON output contains the user’s extracted vocabulary and is ignored by Git. It retains the source headwords and pairs each meaning with its original example. If a later list repeats a headword, merge its senses in the browser data before exporting. Existing native progress for matching headwords remains available.

## Benchmark

After launch, open the developer console and run `stat unit` or `stat fps`. Check the seated view facing the windows and aisle at 1080p, including a burst of moving scenery. The initial target is a steady 30 FPS on the RTX 3050 Laptop GPU. The default config uses temporal antialiasing and standard dynamic lighting without Lumen, so a material and lighting pass can be evaluated against that baseline. For an editor-free executable, open the project in Unreal and package in **Development** mode for Windows. [Epic packaging guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project)
