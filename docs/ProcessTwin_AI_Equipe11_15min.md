# ProcessTwin AI | 15-minute rehearsal

The slides take **9 minutes**. Four live demonstrations take **6 minutes**, including every switch. Each speaker has **2:15 on slides and 1:30 in the app**. Keep one timer running. The [live demo guide](DEMO_GUIDE_EQUIPE11.md) uses the same clock.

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

## 1. 00:00 – 00:12  |  Yassir  |  Presenter advances

A four-thousand-dirham part waits two days for a signature. Should we hire another manager, or change the rule?

## 2. 00:12 – 00:19  |  Yassir  |  Presenter advances

Follow the red parcel from request to payment.

## 3. 00:19 – 00:25  |  Yassir  |  Automatic flight

Watch where the parcels stop.

## 4. 00:25 – 00:36  |  Yassir  |  Presenter advances

Two managers sign orders of every size. Average wait here is forty-five hours in our synthetic log.

## 5. 00:36 – 00:44  |  Yassir  |  Presenter advances

About one order in four misses the ten-day payment deadline.

## 6. 00:44 – 00:53  |  Yassir  |  Presenter advances

Which orders could safely skip the queue? We can test that before changing policy.

## 7. 00:53 – 01:02  |  Yassir  |  Presenter advances

One log lets us trace delays, predict risk and simulate a change.

## 8. 01:02 – 01:08  |  Yassir  |  Automatic flight

Here is our experiment.

## 9. 01:08 – 01:23  |  Yassir  |  Presenter advances

We generated fifteen hundred orders. We planted four problems to test detection. Approval queues, invoice rework, slow suppliers and skipped budget checks.

## 10. 01:23 – 01:29  |  Yassir  |  Automatic flight

Let's look underneath the town.

## 11. 01:29 – 01:36  |  Yassir  |  Presenter advances

I built the Medallion pipeline to trace each number back to its source.

## 12. 01:36 – 01:52  |  Yassir  |  Presenter advances

Bronze preserves the original log. Silver removes duplicates and aligns timestamps. Gold prepares the tables for process mining, prediction and simulation.

## 13. 01:52 – 02:06  |  Yassir  |  Presenter advances

The arrows show dependencies. Once Silver is ready, the three analytical branches can run independently. The summary waits for all three.

## 14. 02:06 – 02:15  |  Yassir  |  Presenter advances

One order identifier links every result. Let me show you the pipeline.

**LIVE DEMO  02:15 – 03:45  |  Pipeline · Show Bronze, Silver and Gold. Hand off to Jalal. Return with 10 seconds left. Advance to slide 15 at 03:45.**

## 15. 03:45 – 03:51  |  Jalal  |  Automatic flight

Follow the red bridge backwards from invoicing.

## 16. 03:51 – 04:15  |  Jalal  |  Presenter advances

Here we count which step follows each event for the same order. We found two hundred and fourteen returns from invoicing to purchase order issuance, and another hundred and eleven to budget review. About one order in five repeats a step.

## 17. 04:15 – 04:34  |  Jalal  |  Presenter advances

Goods receipt has the longest wait, nearly eighty hours. Much of that depends on suppliers. Look at the red bar. Those forty-five hours of internal waiting are within our control.

## 18. 04:34 – 04:55  |  Jalal  |  Presenter advances

Every order reaches two managers. Their queue accounts for over sixty-seven thousand order-hours. These waits overlap, so treating them as staff wages would overstate the cost. Let's inspect the evidence in the workspace.

**LIVE DEMO  04:55 – 06:25  |  Process map · Select Manager Approval, then expand compliance. Hand off to Amine. Return with 10 seconds left. Advance to slide 19 at 06:25.**

## 19. 06:25 – 06:31  |  Amine  |  Automatic flight

Here comes a delivery from a slow supplier.

## 20. 06:31 – 06:48  |  Amine  |  Presenter advances

We ask two questions while an order is open. How many hours remain until payment? How likely is it to miss day ten? We trained separate models for each.

## 21. 06:48 – 07:14  |  Amine  |  Presenter advances

We train on snapshots containing only what was known at each step. We hold out three hundred entire orders. The classifier ranks a late snapshot above an on-time one about ninety-two percent of the time. Remaining time estimates miss by about thirty-eight hours on average.

## 22. 07:14 – 07:33  |  Amine  |  Presenter advances

Suppliers F and D account for most model gain. We deliberately made them slow. The chart describes the model overall. Let's see how the warning changes for one order.

**LIVE DEMO  07:33 – 09:03  |  Predictions · Score Supplier_D, then Supplier_A. Show Model performance. Return with 10 seconds left. Advance to slide 23 at 09:03.**

## 23. 09:03 – 09:09  |  Amine  |  Automatic flight

Now let's test a policy.

## 24. 09:09 – 09:16  |  Amine  |  Presenter advances

The twin replays the workload under different rules.

## 25. 09:16 – 09:34  |  Amine  |  Presenter advances

The log averages about a hundred and eighty-eight hours. Our unchanged replay averages two hundred and four. That gap matters. We compare changes against the replay and treat the results as estimates.

## 26. 09:34 – 09:48  |  Amine  |  Presenter advances

We combine automatic approval below five thousand dirhams, a third manager and an assumed sixty percent reduction in invoice rework.

## 27. 09:48 – 09:58  |  Amine  |  Presenter advances

Watch approval. The replay puts it near forty-three hours, close to the observed forty-five.

## 28. 09:58 – 10:10  |  Amine  |  Presenter advances

Approval falls to sixteen hours. Supplier delays barely move. Amal, what does that mean for the purchasing team?

## 29. 10:10 – 10:16  |  Amal  |  Automatic flight

Let's see the change at street level.

## 30. 10:16 – 10:30  |  Amal  |  Presenter advances

Nine parcels become two in these snapshots. Our small order could pass after budget verification. Larger purchases still need a signature.

## 31. 10:30 – 10:49  |  Amal  |  Presenter advances

Relative to the unchanged simulation, the combined intervention cuts cycle time by about nineteen percent and improves on-time completion by fourteen and a half percentage points. What would that be worth?

## 32. 10:49 – 11:13  |  Amal  |  Presenter advances

Automatic approval alone gives more than twice the estimated value of another manager. Combining all three changes yields about four million dirhams in projected first-year net value. Finance must check order volumes and the value of time saved. Let's test the scenario.

**LIVE DEMO  11:13 – 12:43  |  Digital twin · Run Combined changes and expand variation details. Return with 10 seconds left. Advance to slide 33 at 12:43.**

## 33. 12:43 – 12:49  |  Amal  |  Automatic flight

Jalal, how could a manager use these results?

## 34. 12:49 – 13:13  |  Jalal  |  Presenter advances

The advisor turns the bottleneck, risk drivers and simulation results into a proposed action. The manager can send the suggested parameters back to the twin and inspect the result before deciding. Without an external service, local rules still provide recommendations.

## 35. 13:13 – 13:37  |  Jalal  |  Presenter advances

Suppose a buyer splits an eight-thousand-dirham purchase into two requests. Both could pass under our limit. Before any pilot, require budget verification, flag related purchases by buyer and supplier, record exceptions and let finance stop the trial.

## 36. 13:37 – 13:54  |  Jalal  |  Presenter advances

Our prototype runs on laptops without paid software licences. A deployment would still need integration, training and oversight. Amal, how did the four parts come together?

## 37. 13:54 – 14:07  |  Amal  |  Presenter advances

Yassir built the pipeline, Jalal mapped the process, Amine developed the forecasts and I worked on simulation and advice.

## 38. 14:07 – 14:13  |  Amal  |  Automatic flight

Back to the original town.

## 39. 14:13 – 14:26  |  Amal  |  Presenter advances

We can trace an order from a raw event to a recommendation. Our evidence so far comes from a synthetic log.

## 40. 14:26 – 14:37  |  Amal  |  Presenter advances

Next, we need a fresh company log, a review of policy exceptions and cost estimates from finance.

## 41. 14:37 – 15:00  |  Amal  |  Presenter advances

Would you hire another manager today? I'd first test the approval rule in shadow mode. Keep every signature and record which orders would qualify. Compare waiting times and missed deadlines alongside control failures. Which safeguard would you want to see first?
