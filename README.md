# GridPulse Global

GridPulse Global explores electricity across India, South Korea, the United States, Japan, Germany, France, the United Kingdom and Brazil. It includes monthly national demand, timestamped intraday monitoring, a country comparison and an evaluated one-month forecast.

## Start on Windows

1. Extract the whole ZIP into a new folder named GridPulse-Global inside your existing outer GridPulse folder, beside the .venv folder. Keep launcher.py, the .cmd files and the gridpulse_global folder together.
2. Double-click "Start GridPulse.cmd". Your browser opens when the local server is ready. If it stays closed, open the address printed in the window. The launcher uses the first available port from 8010 to 8019. Keep the terminal open.
3. Choose India or South Korea and enter Operator, Analyst or Developer. To stop the server, press Ctrl+C in its terminal.

The launcher finds an existing virtual environment with FastAPI and Uvicorn. If you already installed GridPulse this normally uses those packages. For a fresh environment, install fastapi and uvicorn, then run "python launcher.py". The original British dashboard, model, analyst and video remain accessible via "Original GridPulse" when the launcher finds your downloaded app.py and its dependencies load. The add-on uses its own Python package and database.

## Use each workspace

- Operator opens public feeds for Gujarat and Maharashtra, the South Korean electricity market, or Great Britain. It checks the selected feed once per minute while visible. Each value shows its observation time. The Korean value is market load. The Indian state connector accepts blocks tagged "actual". Great Britain uses Elexon Initial National Demand Outturn. Monthly alerts use TWh and are individual preferences saved by this browser.
- Analyst overlays two countries on common calendar months in TWh or rebased to 100. Inspect the chronological model evaluation, compare it with the seasonal baseline, or ask the data assistant about the selected country's peak, forecast, latest publication or error.
- Developer runs public GET requests, inspects JSON, opens the interactive OpenAPI docs, or exports the country history as CSV. Entrances select different workspaces and share the same public data access.

## Data and attribution

The included archive contains 24 published months per country (192 observations). Every series links to the reporting table. World Power Monitor rounds figures in its country tables. The archive uses those displayed figures and labels the precision. Countries have different latest reporting months. Published monthly energy (TWh) and intraday power (MW) have separate screens and units.

Monthly data source: Ember, licensed under CC BY 4.0, reformatted by World Power Monitor. This project selects eight countries, packages published observations and derives forecasts and metrics.

Ember: https://ember-energy.org/data/monthly-electricity-data/
Licence: https://creativecommons.org/licenses/by/4.0/
Worldwide CSV and column definitions: https://www.worldpowermonitor.com/data/ember-monthly/
Country page links: see snapshot.json or use the dashboard's source links.
India Energy Atlas public 15-minute ledger: https://www.energymap.in/developer/endpoints/grid
India archived state peak records: https://www.energymap.in/records
Korea Power Exchange timestamped market-demand table: https://new.kpx.or.kr/powerinfoSubmain.es?mid=a10404030000
Elexon Insights API: https://bmrs.elexon.co.uk/api-documentation

Double-click "Refresh monthly data.cmd" to fetch the public dataset and import its available history. Reload the browser tab afterward. The importer validates all markets before writing and upserts by country and month in a single SQLite transaction. Repeated imports preserve one row per observation. A provider failure leaves the prior archive readable. SQLite is stored in .gridpulse-global under your user folder. Set GRIDPULSE_GLOBAL_DATA to choose a different directory. Intraday results use a separate 60-second in-process cache. Sparse, delayed or unavailable feeds are labelled in the operator view.

## Forecast and assistant

For each market, the model starts from the same month a year earlier and fits a single ridge-regularized coefficient to the latest observed year-over-year change. The coefficient is constrained to [0,1]. The model uses only dates preceding the prediction target. It reports walk-forward mean absolute error in TWh across up to the last six calendar months and the corresponding last-year baseline. The next-month estimate is an extrapolation from the last report.

The analyst answers from the selected market data using four tools. To have a local Ollama model choose the tool, start an installed Ollama model, set GRIDPULSE_OLLAMA_MODEL to its exact model name in your terminal, and start GridPulse from the same terminal. Requests go to http://127.0.0.1:11434/api/chat with a constrained tool schema. The server calculates all numbers. If the model is offline, the response labels the fallback to data tools. The saved preview runs the bundled data tools.

## Commands

Run these from the extracted upgrade folder with the environment containing FastAPI and Uvicorn.

    python launcher.py
    python launcher.py --refresh
    python -m unittest discover -s tests -v
    python -m uvicorn gridpulse_global.server:app --port 8010

GET /api/v2/about lists coverage. GET /api/v2/markets/IND returns a country report and model trials. GET /api/v2/compare?left=IND&right=KOR aligns dates. GET /api/v2/feeds/korea returns a timestamped reading when available. GET /api/v2/export/IND downloads CSV. POST /api/v2/ask accepts {"code":"IND","question":"What was peak demand?"}. GET /docs opens the API explorer.

For ASGI deployments that also serve the older GridPulse app, set GRIDPULSE_CLASSIC_ROOT to the original folder containing app.py. Keep the bundled snapshot for cold starts and use persistent storage for the imported monthly archive. Start the ASGI application with gridpulse_global.server:app.
