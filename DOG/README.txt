RUFF Manufacturing (Industrial Maintenance Training Simulation): robot dog assembly line sim

How to open it on your computer
1. Unzip this folder anywhere (Desktop is fine). Keep index.html and the js folder together.
2. Double-click index.html. It opens in your browser.
3. No internet needed. The 3D library (three.js) is in the js folder.

Put it online with your own link: upload everything in this folder to GitHub Pages
or drag the folder onto Netlify Drop. Steps are in the "How to share RUFF Manufacturing
without Claude" guide.

Your PLC edits save in that browser for that copy. Use the PLC tab's Export .txt to keep
a copy as a text file, and Import .txt to load it somewhere else.

The tests folder has the checks I run before every update. With Node.js installed:
  node tests/plc.test.js, node tests/line.test.js, node tests/faults.test.js
The page and motion tests also need Playwright and Chrome (see the top of each file).
It's not needed to play.

three.js is by the three.js authors, MIT license, see LICENSE-three.txt.
