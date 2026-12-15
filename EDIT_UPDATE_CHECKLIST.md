# Samriddhi Travels TMS — Edit/Update Implementation Checklist

## IMPLEMENTATION STATUS: COMPLETE

All Edit/Update functionality has been implemented across all modules, tested, and verified.

---

## BACKEND — UPDATE ENDPOINTS

| Module | Endpoint | Method | Roles | Status |
|--------|----------|--------|-------|--------|
| Settings | /api/settings | PUT | owner, admin | ✓ Existed |
| Website Config | /api/website-config | PUT | owner, admin | ✓ Existed |
| User status | /api/users/:id/status | PATCH | owner | ✓ Existed |
| Customers | /api/customers/:id | PUT | owner, admin, booking_manager | ✓ Existed + field-level audit |
| Vehicles | /api/vehicles/:id | PUT | owner, admin, fleet_manager | ✓ Existed + field-level audit |
| Drivers | /api/drivers/:id | PUT | owner, admin, fleet_manager | ✓ Existed + field-level audit |
| Bookings | /api/bookings/:id | PUT | owner, admin, booking_manager, fleet_manager | ✓ Existed + field-level audit + balance recalc |
| Trips | /api/trips/:id | PUT | owner, admin, fleet_manager | ✓ NEW (added) |
| Expenses | /api/expenses/:id | PUT | owner, admin, accountant | ✓ NEW (added) |
| Customer Payments | /api/payments/customer/:id | PUT | owner, admin, accountant, booking_manager | ✓ NEW (added) |
| Driver Payments | /api/payments/driver/:id | PUT | owner, admin, accountant | ✓ NEW (added) |
| Documents | /api/documents/:id | PUT | owner, admin, booking_manager, accountant | ✓ NEW (added) |
| Balance Sheet | /api/balance-sheet/:id | PUT | owner, admin, accountant | ✓ NEW (added) |
| Advance Bookings | /api/advance-bookings/:id | PUT | owner, admin, booking_manager | ✓ Expanded (was status-only PATCH) |

### Key backend behaviors implemented
- **Field-level audit logging**: `writeFieldAudit()` captures previous vs new values per field, stored in `audit_logs.details` as JSON
- **Archived record rejection**: All update endpoints check `is_archived = 1` and return 400
- **Booking balance recalculation**: When total_amount/advance changes, remaining_balance recomputed
- **Customer payment ledger**: paid_amount/remaining_balance recomputed from immutable payment ledger on payment update
- **Expense trip aggregates**: Fuel/Toll/Parking/Driver Allowance reversed from old trip and applied to new trip on expense update
- **Advance booking financial consistency**: balance_amount = estimated_fare - advance_amount recalculated on update
- **Balance sheet running balance**: All subsequent entries recomputed when an entry is updated
- **Trip-linked sync**: Booking vehicle/driver changes sync to linked trip

### Role-based authorization
- Owner: Full access to all modules
- Admin: Full access to all modules
- booking_manager: bookings, advance_bookings, customers, customer payments
- fleet_manager: vehicles, drivers, trips
- accountant: expenses, customer payments, driver payments, documents, balance sheet
- driver: only own trips via operate (cannot edit bookings/customers/vehicles)
- Enforced via `requireRoles()` middleware on backend (not just frontend)

---

## FRONTEND — EDIT FUNCTIONALITY

| Module | File | Edit Button | Edit Modal | Pre-populated | Status |
|--------|------|-------------|------------|---------------|--------|
| Bookings | BookingsView.tsx | ✓ | ✓ | ✓ | ✓ Already existed |
| Advance Bookings | AdvanceBookingsView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Customers | CustomersView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Vehicles | VehiclesView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Drivers | DriversView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Trips | TripsRoutesView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Expenses | ExpensesView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Customer Payments | AccountsView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Driver Payments | AccountsView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |
| Balance Sheet | BalanceSheetView.tsx | ✓ Added | ✓ Added | ✓ Added | ✓ IMPLEMENTED |

### Frontend behaviors implemented
- Edit button on every record row (mobile cards + desktop tables)
- Edit modal pre-populated with actual record data (NOT empty Add form)
- Required field validation with error display
- Success notification after save
- List refresh on save
- Record ID / creation date preserved
- Archived records cannot be edited (button disabled + backend rejects)
- Edit buttons hidden/disabled based on role (canArchive pattern)

---

## API CLIENT — NEW METHODS (apiClient.ts)

- `updateExpense(id, payload)` ✓
- `updateCustomerPayment(id, payload)` ✓
- `updateDriverPayment(id, payload)` ✓
- `updateDocument(id, payload)` ✓
- `updateBalanceSheetEntry(id, payload)` ✓
- `updateAdvanceBooking(id, payload)` ✓ (full fields)
- `updateTrip(id, payload)` ✓

---

## TESTING RESULTS (all passed)

1. ✓ Edit works for Booking Info List — total/balance recalculated correctly
2. ✓ Edit works for Advance Bookings List — balance recalculated (6000 → 8000)
3. ✓ Edit works for Customer List
4. ✓ Edit works for Vehicle List
5. ✓ Edit works for Driver List
6. ✓ Edit works for Trips, Expenses, Payments, Documents, Balance Sheet
7. ✓ Existing information loads correctly into edit forms
8. ✓ Updated information persists (verified via GET after update)
9. ✓ Booking IDs and historical relationships unchanged
10. ✓ Payment and financial calculations correct
11. ✓ Unauthorized users get 403 (driver/accountant cannot edit bookings)
12. ✓ Archived records cannot be modified (400 from backend)
13. ✓ Audit history captures every successful update with field-level previous/new values

---

## BUILD & TYPECHECK

- `tsc --noEmit`: ✓ Clean (no errors)
- `vite build`: ✓ Success
- Existing test suite: ✓ 32 pass, 1 skip, 1 pre-existing Windows path failure (unrelated)

---

## FILES MODIFIED

**Backend:** `server.ts`
- Added `writeFieldAudit()` helper
- Added PUT /api/expenses/:id
- Added PUT /api/payments/customer/:id
- Added PUT /api/payments/driver/:id
- Added PUT /api/documents/:id
- Added PUT /api/balance-sheet/:id
- Expanded PUT /api/advance-bookings/:id (full field update)
- Added PUT /api/trips/:id
- Enhanced existing PUT endpoints (customers, vehicles, drivers, bookings) with field-level audit logging

**Frontend:**
- `src/utils/apiClient.ts` — added 7 new update methods
- `src/components/bookings/AdvanceBookingsView.tsx` — Edit modal + buttons
- `src/components/customers/CustomersView.tsx` — Edit modal + buttons
- `src/components/fleet/VehiclesView.tsx` — Edit modal + buttons
- `src/components/fleet/DriversView.tsx` — Edit modal + buttons
- `src/components/trips/TripsRoutesView.tsx` — Edit modal + buttons
- `src/components/expenses/ExpensesView.tsx` — Edit modal + buttons
- `src/components/accounts/AccountsView.tsx` — Edit modals + buttons (customer + driver payments)
- `src/components/accounts/BalanceSheetView.tsx` — Edit modal + buttons

**Documentation:** `EDIT_UPDATE_CHECKLIST.md`
