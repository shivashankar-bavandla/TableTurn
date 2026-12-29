# Decision Log — TableTurn Release 1.0

| Date | Decision / Open Point | Status | Source |
| :--- | :--- | :--- | :--- |
| 27 Dec 2026 | Separate rate per sale unit (`KG`, `PIECE`, `BOX`) per item and outlet. | Confirmed | Moumita Ghosh |
| 27 Dec 2026 | Global average piece weights: Rosogolla 40g, Rajbhog 60g, Chomchom 50g, Langcha 45g, Jolbhora 70g. | Confirmed | Subrata Das |
| 27 Dec 2026 | Weight entered manually in grams; no scale hardware integration. | Confirmed | Moumita Ghosh |
| 27 Dec 2026 | Flat 5% GST for sweets, over-the-counter savouries, and boxes (12% and 18% corrected to 5%). | Confirmed | Moumita Ghosh |
| 27 Dec 2026 | Pre-orders editable until cut-off (2 PM the previous day for now); after cut-off only a Shop Manager can cancel with a reason. | Confirmed | Moumita Ghosh |
| 27 Dec 2026 | Collection slots are 2-hour windows (8 am – 10 pm) on festival days only; normal days have no slot. | Confirmed | Moumita Ghosh |
| 27 Dec 2026 | Box contents to be confirmed by Subrata Das before final load. | Open | Client |
| 27 Dec 2026 | Blank rate rows from Excel not imported until confirmed. | Open | Client |

## Client Decisions & Assumptions (Confirmed by Moumita Ghosh — 29 Dec 2026)

| # | Topic | Decision / Assumption | Status |
|---|---|---|---|
| 1 | Piece-to-Weight Conversion | Standard average weights for all 6 shops (set by Subrata Das): Rosogolla **40 g**, Rajbhog **60 g**, Chomchom **50 g**, Langcha **45 g**, Jolbhora **70 g**. | Confirmed |
| 2 | Blank Rates | Do **not** import rows with blank rates. Hold them until Moumita confirms the correct rate per item/outlet. | Confirmed |
| 3 | Item Codes | Every menu item must have a **unique item code** (no duplicates). | Confirmed |
| 4 | GST Rate | Flat **5% GST** for sweets, over-the-counter savouries, and boxes. Ignore erroneous 12% and 18% rates in the source file. | Confirmed |
| 5 | Box Contents | Use box contents from the BRD until Subrata Das confirms final quantities; track open items here. | Interim Assumption |
| 6 | Pre-Order Changes & Cancellation | Changes allowed until cut-off. After cut-off, **only a Manager** can cancel a pre-order. | Confirmed |
| 7 | Festival Collection Slots | **Two-hour slots from 8 AM to 10 PM** on festival days only. Normal days have no collection slot. | Confirmed |
| 8 | Pre-Order Cut-Off Time | Use **2:00 PM on the previous day** for all dates until a final cut-off is decided. | Interim Assumption |
| 9 | Scale Integration | **No scale integration.** Staff type weights in manually at all 6 shops. | Confirmed |
| 10 | Offline Billing | Bills are stored **locally** when offline and synced automatically when the connection returns. | Interim Assumption |
| 11 | Seasonal Items | Items switch on and off automatically based on their **start and end dates**. | Interim Assumption |
| 12 | Box Stock Deduction | Individual sweets are **deducted from tray stock** according to the box contents. | Interim Assumption |
| 13 | Piece-Sold Item Without Average Weight | Block piece-to-kg conversion and reject piece-based stock deduction for any item that lacks a confirmed `avgWeightGrams` value (keep it flagged until Subrata Das confirms the weight, or sell by manual weight entry only). | Interim Assumption |