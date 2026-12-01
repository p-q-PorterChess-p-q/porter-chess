# Porter Chess

Chess with one new piece. The **porter** waits on a stand beside the board, comes in like a queen or a knight, never captures, and can swap places with any of its own pieces, king included.

Play a friend, play the built-in engine, or solve the daily puzzle.

## Rules in short

- Each side has two porters, on stands left of the a-file and right of the h-file on its back rank. Stands are not real squares.
- Bringing a porter in is a move. It enters like a queen (along the back rank or diagonally) or a knight, onto an empty square.
- On the board it moves like a queen or a knight, to empty squares only. It never captures, never checks, never defends.
- Instead of moving, it can swap with any friendly king, queen, rook, bishop or knight. Not pawns, not the other porter, not enemy pieces.
- A king swap is legal only if the porter's square is not attacked. It can get the king out of check.
- Swapping the king or a rook loses that castling right.
- Porters can be captured, including by the king. A swap does not reset the 50-move count. Threefold repetition is a draw.

Notation: `T` is the porter, `T@a3` enters on a3, `Tc4⇄Qd1` swaps.

## What's in the repo

| Path | What it does |
| --- | --- |
| `index.html` | The whole site: Play, Daily puzzle and Rules views |
| `js/core.js` | Rules: move generation, legality, notation |
| `js/search.js` | Engine: alpha-beta search with quiescence |
| `js/worker.js` | Runs the engine off the main thread |
| `js/board.js`, `js/app.js` | Board drawing and the two views |
| `puzzles.json` | Puzzle list, one per day |
| `tools/genpuzzles.js` | Puzzle generator (engine self-play plus verification) |
| `.github/workflows/daily-puzzle.yml` | Nightly job that adds new puzzles |

## Put it online with GitHub Pages

1. Create a new public repository on GitHub, for example `porter-chess`.
2. Upload every file in this folder, keeping the folder structure (including the hidden `.github` folder).
3. In the repository, open **Settings → Pages**, set **Source** to *Deploy from a branch*, pick `main` and `/ (root)`, and save.
4. In **Settings → Actions → General**, under *Workflow permissions*, choose **Read and write permissions** so the puzzle job can commit.
5. After a minute the site is live at `https://<your-username>.github.io/porter-chess/`.

## How daily puzzles work

The site shows the puzzle dated today and lets players browse earlier ones. Future-dated puzzles stay hidden until their day.

Every night the GitHub Action checks how many days of puzzles are queued. If fewer than seven, it runs the generator, which plays engine games, looks for positions with exactly one winning move, and keeps only:

- **Mate in 1** where the mating move is a porter move or swap
- **Mate in 2** with a unique first move, where a porter takes part in the line
- **Win material** where the only winning move is a porter move, entry or swap, by a clear margin

To add puzzles by hand, run `node tools/genpuzzles.js --count 5 --minutes 20` and commit `puzzles.json`. You can also start the job from the **Actions** tab with *Run workflow*.
