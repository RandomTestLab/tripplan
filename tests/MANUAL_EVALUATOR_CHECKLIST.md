# Manual Evaluator Checklist (Live Deployed URL Verification)

Run every scenario below on the **deployed production URL** using a **fresh incognito desktop window** AND a **mobile phone (or 375px mobile viewport)** before submission.

---

## Part A: Pre-Filled Demo Trip (`GOA2026`) Spot-Check

1. Open `/` → tap **"Try Live Demo Trip (Goa)"**.
2. Confirm header shows **`Goa Coastal Roadtrip`**, status **`OPEN`**, and Evaluator Switcher bar (`Aarav (Admin)`, `Bhavna`, `Chirag (Left)`, `Diya (Joined Day 3)`).
3. Open **Balances** tab and verify **exact figures**:
   - **Aarav:** Paid `₹14,500.00` | Consumed `₹6,150.01` | Net **`+₹8,349.99`** (emerald)
   - **Diya:** Paid `₹3,200.00` | Consumed `₹4,866.66` | Net **`-₹1,666.66`** (rose)
   - **Bhavna:** Paid `₹3,900.00` | Consumed `₹6,650.00` | Net **`-₹2,750.00`** (rose)
   - **Chirag:** Paid `₹1,500.00` | Consumed `₹5,433.33` | Net **`-₹3,933.33`** (rose)
4. Open **Summary / Report** tab → click **"Close Trip"** (as Aarav Admin) and verify:
   - **Total Trip Cost:** **`₹23,100.00`** | **Per-Member Avg:** **`₹5,775.00`**
   - **Category Donut Chart** renders all non-zero slices (`Stay 51.95%`, `Transport 15.15%`, `Food 14.72%`, `Activities 11.69%`, `Shopping 6.49%`).
   - **Day-wise Bar Chart** renders `Dec 1 (₹13,000)`, `Dec 2 (₹4,500)`, `Dec 3 (₹4,400)`, `Dec 4 (₹1,200)` — toggling *"Include upfront bookings"* OFF changes `Dec 1` to `₹1,000`.
   - **Paid vs. Consumed Grouped Bar Chart** renders 4 paired bars matching step 3.
   - **Settlement Plan (3 transfers — circular ₹1,500 A→B→C→A cycle eliminated):**
     - `Bhavna → Aarav: ₹2,750.00`
     - `Chirag → Aarav: ₹3,933.33`
     - `Diya → Aarav: ₹1,666.66`
5. Confirm `+ Add Expense` and route edit buttons are **locked/disabled** while `CLOSED`. Click **"Reopen Trip"** to leave demo open (or run `npm run db:seed` after testing to restore pristine demo state).

---

## Part B: Fresh Trip End-to-End Scenarios (Every Section 5 Row)

### `manual.M01` — Create Trip & Join via Shareable Link (4.1.1, 4.1.2)
1. On `/`, click **"Create New Trip"**: Name `Coorg Weekend`, Origin `Bengaluru`, Destination `Madikeri`, Dates `2026-12-10` to `2026-12-13`, Currency `INR`, Your Name `Alice`.
2. Click **Invite** → copy link `/join/[CODE]`.
3. Open the copied link in a **second browser / phone**, enter name `Bob`, tap **Join Trip**.
4. Repeat in a **third tab (or incognito)** for `Cara` and `Dan`.
5. **Expected:** All 4 users see `Coorg Weekend`. In **Group** tab, `Alice` has `Admin` badge; `Bob`, `Cara`, `Dan` have `Member` badges.

### `manual.M02` — Mid-Trip Joiner & Admin Override (4.1.3, 4.3.3, S5.1)
1. As **Alice (Admin)** in **Group** tab:
   - Set `Alice`, `Bob`, `Cara` joined at `2026-12-10 09:00`.
   - Set `Dan` joined at **`2026-12-12 10:00`** (Day 3 joiner).
2. Tap `+ Add Expense`: Title `Day 1 Breakfast`, Amount `1000`, Category `Food`, Date `2026-12-10 10:00`, Paid By `Alice`, Split `Equal`.
3. **Expected:** `Alice`, `Bob`, `Cara` are auto-checked (`₹333.34`, `₹333.33`, `₹333.33`). `Dan` appears collapsed under *"Outside trip dates at this time (1)"* and is **NOT** checked. Save.
4. Check `Dan`'s balance → **`₹0.00`** (not charged for Day 1).
5. Tap `+ Add Expense` again as **Alice (Admin)**: Title `Day 2 Shared Jeep (Override)`, Amount `800`, Date `2026-12-11 15:00`, Paid By `Alice`. Expand *"Outside trip dates"* → toggle **Override & Include** on `Dan` → Save.
6. **Expected:** Expense saves with 4 equal shares (`₹200.00` each) and displays an amber **`Override`** badge on `Dan`.
7. Switch to **Bob (Member)** browser → try adding a Day 1 expense → verify `Dan`'s row under *"Outside trip dates"* is **disabled** (cannot override).

### `manual.M03` — Early Leaver (4.1.4, 4.3.3, S5.2)
1. As **Alice (Admin)** in **Group** tab → click **Mark Left** on `Cara` with exit time **`2026-12-11 18:00`**.
2. Tap `+ Add Expense`: Title `Day 3 Coffee Estate`, Amount `600`, Date `2026-12-12 14:00`, Paid By `Dan`, Split `Equal`.
3. **Expected:** `Alice`, `Bob`, `Dan` are auto-checked (`₹200.00` each). `Cara` is in *"Outside trip dates (Left Dec 11)"* and NOT charged.
4. Confirm `Cara`'s prior Day 1 balance (`-₹333.33`) is still preserved in **Balances**.

### `manual.M04` — Partial Split, Exact Split Validation & Upfront Booking (4.3.1, 4.3.2, 4.3.4, S5.3)
1. Tap `+ Add Expense`: Title `Homestay Advance`, toggle **Upfront / Fixed Booking** ON, Amount `4000`, Date `2026-12-10 09:00`, Paid By `Alice`, Split `Equal` across all 4 (including `Dan` who joins Day 3).
   - **Expected:** Saves cleanly with `₹1,000.00` each and **no** `Override` badge.
2. Tap `+ Add Expense`: Title `Zip Line`, Amount `1000`, Date `2026-12-12 16:00`, Paid By `Bob`, switch to **`Exact`**, enter `Bob: 400`, `Dan: 500`.
   - **Expected:** Sticky bar shows **`Remaining: ₹100.00`** in rose and **Save** button is disabled. Change `Dan` to `600` → bar turns green **`Remaining: ₹0.00`** → Save succeeds. Only `Bob` and `Dan` balances change (`Alice` and `Cara` unchanged).

### `manual.M05` — Payer-in-Own-Split & Non-Divisible Rounding (4.3.5, 4.4, S5.4, S5.5)
1. Inspect `Day 1 Breakfast` (`₹1,000.00` paid by `Alice`, split among `Alice`, `Bob`, `Cara`):
   - **Expected:** Per-person shares sum to **`₹1,000.00`** (`₹333.34 + ₹333.33 + ₹333.33`). `Alice`'s net contribution from this expense is `+₹666.66` (her own `₹333.34` share is never owed to herself).

### `manual.M06` & `manual.M07` — Multi-Stop Mid-Route Insert, Reorder & Travel Mode Change (4.2.1–4.2.5, S5.8, S5.9)
1. Open **Route** tab (`Bengaluru → Madikeri`).
2. Tap the leg mode pill between `Bengaluru` and `Madikeri` → select **`Bus`** → refresh page → confirm **`Bus`** persists.
3. Tap **`+ Add Stop`** directly on the leg between `Bengaluru` and `Madikeri` → enter Name `Mysuru`, Arrival `2026-12-10 11:00`, Departure `2026-12-10 14:00` (confirm duration auto-calculates `3h 0m`), Notes `Palace stop` → Save.
4. **Expected:** Route updates to `Bengaluru —[Bus]→ Mysuru —[Bus]→ Madikeri` for **all** connected browsers within 5 seconds (or immediately on Refresh).
5. Change `Mysuru → Madikeri` leg mode to **`Bike / Two-Wheeler`** and verify `Bob`'s browser shows `Bus` on leg 1 and `Bike` on leg 2.
6. Insert `Kushalnagar` between `Mysuru` and `Madikeri`, then click **Up** on `Kushalnagar` to swap order with `Mysuru` → confirm order persists after page reload.

### `manual.M08` — Concurrent Editing Protection (4.1.6, S5.7)
1. Open **Route** tab side-by-side in **Alice's** window and **Bob's** window.
2. Open the **Edit Stop** modal for `Mysuru` in **both** windows before either saves.
3. Save a note edit in Alice's window (`"Meet at Gate 2"`).
4. Within 2 seconds, click Save in Bob's window (`"Meet at Gate 5"`).
5. **Expected:** Bob receives a clean conflict toast (*"Updated by another member — showing latest version"*), form refreshes to `"Meet at Gate 2"`, and Alice's edit is **not** silently overwritten.

### `manual.M09` & `manual.M10` — Circular Debt Simplification & Close Trip (4.1.5, 4.5, S5.6)
1. Add 3 expenses on `2026-12-12`:
   - `Alice` pays `500` exact for `Bob` only.
   - `Bob` pays `500` exact for `Dan` only.
   - `Dan` pays `500` exact for `Alice` only.
2. **Expected:** Every member's net balance is completely unchanged by the 3 circular expenses!
3. As **Alice (Admin)**, open **Summary** tab → click **"Close Trip"**.
4. Confirm total cost, category chart, daily trend, paid vs. consumed chart, and minimized settlement plan render cleanly with zero console errors, and the sum of settlements settles every member to `₹0.00`.

### `manual.M11` — Mobile UX & States Check (4.6)
1. On a real phone (or 375px DevTools), verify:
   - No horizontal page overflow on any tab.
   - Bottom navigation bar stays fixed and tappable (`>=44px` targets).
   - Adding a default equal expense takes `<= 4` taps (FAB → Amount + Title → Save).
   - Every chart scales cleanly inside the mobile viewport.