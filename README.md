# Night’s Lab

A private chess trainer and match server. Node 24+, npm and a modern browser are required.

## Start

1. Install dependencies with `npm ci`.
2. Run `node server.cjs` or double-click **Start Knightlab.bat** on Windows.
3. Open http://127.0.0.1:18945/. For other devices on your tailnet, set up Tailscale Serve with `tailscale serve --bg --https=8445 http://127.0.0.1:18945` and use the HTTPS address it prints.

Keep the host running. The server binds to loopback and trusts the user identity supplied by Tailscale Serve. Direct localhost requests share one local profile. Keep the service private. Do not expose the backend directly, use Funnel, or proxy untrusted identity headers. SQLite data, login mappings and saved seat credentials are outside version control. Back up knightlab.sqlite while stopped, or use SQLite’s backup API. For a separate deployment set KNIGHT_PORT and KNIGHT_DB.

## Play

- **New game** offers untimed training with optional guidance and timed games from 1+0 to 60+30. **Blitz** preselects 3+2. The first number is minutes per side and the second is added seconds per move. Training Elo is a personal estimate, including coached games, and is not FIDE Elo.
- **Tournament** starts a three-round, four-player round robin. Play one Stockfish opponent per round. The other board is simulated from Elo. Standings use points, wins and Sonneborn–Berger. Solo clocks, the current board and tournament progress are local to your browser. Use one solo tab. The clock keeps running across reloads. A new game during a competitive round requests confirmation to resign. Hints are for training and postgame review.
- **Invite friend** creates a private room. Choose time and color and send the link to one person who can reach the same server. The first join takes the open seat. Reconnect in the same browser with the same Tailscale login. Room clocks and legal moves are enforced on the host. Friend games are unrated and archived per Tailscale login. Two seats using a single account share one archive entry. The links are not public internet links.
- **Chess TV** has curated YouTube clips, tournament links and custom video URLs. Video playback requires internet and may be restricted by the uploader or viewer region. Select the video icon by a player to see related clips or search YouTube. Float the video to watch on a narrow screen. Rankings use the six monthly FIDE top-100 lists and fall back to the dated bundled snapshot. Run `node ranks.cjs` to update the bundled snapshot.
- The in-browser Stockfish worker and English command recognizer run locally. Grant microphone access to use voice moves. Recognition loads the bundled English model on first use.

## Verification

`node rooms-test.cjs` and `node suite.cjs` run the server checks. `node suite.cjs --browser` also runs Chrome checks using Playwright with the installed Chrome channel. Set TEST_VIDEO=1 for the optional YouTube playback test. Tests use ephemeral loopback ports and in-memory SQLite. No production profiles are needed.

## Sources

- Stockfish 19 Lite single-thread WebAssembly via [stockfish.js](https://github.com/nmrugg/stockfish.js), package stockfish@19.0.2. GPL v3, see public/STOCKFISH-LICENSE.txt.
- [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause. See licenses/chessjs.txt.
- [vosk-browser](https://github.com/ccoreilly/vosk-browser) and [vosk-model-small-en-us-0.15](https://alphacephei.com/vosk/models), Apache 2.0. See licenses/Apache-2.0.txt.
- [FIDE rankings](https://ratings.fide.com/top.phtml). Videos play on YouTube, no video files are bundled.
