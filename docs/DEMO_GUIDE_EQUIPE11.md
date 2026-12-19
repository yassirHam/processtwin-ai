# ProcessTwin AI | Team 11 | 15-minute defense

The slides take **9 minutes**. Four live demonstrations take **6 minutes**, including every switch. Each speaker has **2:15 on slides and 1:30 in the app**. Keep one timer running. The [speaker script](ProcessTwin_AI_Equipe11_15min.md) uses the same clock.

| Clock | Speaker | Action |
|---|---|---|
| 00:00–02:15 | Yassir | Slides 1–14, from the purchase request through Medallion |
| 02:15–03:45 | Yassir | Demo 1 · Pipeline |
| 03:45–04:55 | Jalal | Slides 15–18, process mining |
| 04:55–06:25 | Jalal | Demo 2 · Process map |
| 06:25–07:33 | Amine | Slides 19–22, prediction |
| 07:33–09:03 | Amine | Demo 3 · Score an order |
| 09:03–10:10 | Amine | Slides 23–28, replay and calibration |
| 10:10–11:13 | Amal | Slides 29–32, scenario comparison |
| 11:13–12:43 | Amal | Demo 4 · Digital twin |
| 12:43–12:49 | Amal | Slide 33, handoff |
| 12:49–13:54 | Jalal | Slides 34–36, advisor, safeguards and costs |
| 13:54–15:00 | Amal | Slides 37–41, team and pilot proposal |

## Before the clock starts

### Option A — Full Docker Stack (Includes Live MinIO S3 + Apache Airflow)
```powershell
docker compose --profile orchestration up --build -d db minio backend airflow
```
Start the frontend dev server in a second terminal (faster hot reload and WebGL assets):
```powershell
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

### Option B — Lightweight Local Mode (No Docker Needed)
```powershell
# Terminal 1 — Backend
Set-Location backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Frontend
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Load the 1,500-order sample once. Use that same log in all four browser tabs. Open the four paths below at the Vite origin. Run the pipeline, load predictions and save one combined simulation before presenting. Keep the completed results available if a request takes more than five seconds. Use the slide show on the projector and confirm that switching windows displays the browser to the audience.

## Four live segments

After each marked slide, stay on that slide and switch to the prepared tab. Return to the slide show in the final ten seconds. Advance only at the scheduled end of the demo. Slides 15, 19, 23 and 33 start automatic flights.

### 1 · Yassir · After slide 14 · /pipeline

- **02:15–02:30** Switch to Pipeline. Point to the sample and select **Run pipeline**.
- **02:30–03:00** Trace Bronze to Silver. “Bronze keeps the original file. Silver aligns the timestamps and removes duplicates. That lets us check where the approval wait came from.”
- **03:00–03:35** Follow the three Gold branches to the summary. Show one output. “The same order ID connects the process map, the forecast and the simulation. The summary waits for all three.”
- **03:35–03:45** Return to slide 14. “Jalal, where did our orders get stuck?”

### 2 · Jalal · After slide 18 · /process-map

- **04:55–05:10** Switch to the process map and select **Manager Approval**.
- **05:10–05:40** Show the inspector. “Two managers share a queue with an average wait of about 45 hours.” Trace a red invoice return.
- **05:40–06:15** Expand **Compliance and supplier performance**. “Of 1,500 orders, 425 deviate from the reference route. Suppliers D and F also stand out. Could we identify a risky order before it finishes?”
- **06:15–06:25** Return to slide 18 and pass to Amine.

### 3 · Amine · After slide 22 · /predictions

- **07:33–07:48** Open **Score an order** with Supplier_D and 48 hours elapsed.
- **07:48–08:18** Select **Score purchase order**. Read the risk and remaining hours. Change only the supplier to Supplier_A and score again. “This shows how the model responds to a different supplier. A purchasing decision still needs evidence.”
- **08:18–08:53** Open **Model performance**. “We kept whole orders together. ROC-AUC was 0.9152 on held-out orders and 0.9477 on later orders. All of this is synthetic data.”
- **08:53–09:03** Return to slide 22. “We can flag an order. How do we test a new rule?”

### 4 · Amal · After slide 32 · /digital-twin

- **11:13–11:28** Choose **Combined changes**. Show three managers, a 5,000 MAD threshold and 60% less invoice rework.
- **11:28–11:58** Select **Run simulation**. Compare approval waits. “The simulated wait falls from about 43 to 16 hours. Supplier transit barely changes.”
- **11:58–12:33** Expand the variation details. “Across five runs of 400 orders each, the mean cycle is 165.38 hours. The estimated 95% interval for that mean runs from 162.19 to 168.58 hours. The financial estimate depends on how we value saved time.”
- **12:33–12:43** Return to slide 32. Advance to slide 33 for the handoff to Jalal.

## Questions after 15:00

- **Where did the data come from?** A synthetic purchasing log contains 12,520 events across 1,500 orders. CSV and XES import allow later tests with other logs.
- **What if the advisor is offline?** Local rules provide a structured recommendation. A manager reviews it.
- **Can a buyer split an order to avoid approval?** Yes. Require budget review and monitor related purchases before any pilot.
- **How reliable is the replay?** The unchanged mean is 203.96 hours versus 187.63 in the log. Agreement on one average leaves queue tails and real-world behavior unverified.
- **What happens with 60% higher demand?** With service speeds fixed, the unchanged policy averages 243.65 hours. See the [benchmark table](BENCHMARKS.md) for assumptions and uncertainty.
