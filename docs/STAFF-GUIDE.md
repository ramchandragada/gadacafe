# GADA Cafe shift guide

The screenshots show synthetic orders in an isolated rehearsal database. Use your individual login and keep customer details on shift devices.

## Manager · /admin

![Live orders, shift totals and order lanes on the manager desk](screens/manager.png)

At shift start, check the store status, printer, rider availability, connection indicator and **Enable sound**. Open a new order to check items, modifiers, delivery details and totals. Accept it to create station tickets, or reject with a reason. Assign an available rider before dispatch. For an incoming phone order, use **Enter order** and repeat the items and amount to the caller before saving.

A rider can report a UPI payment. Match the exact amount with the merchant transaction and use the verification action before closing. For mixed tender, enter the actual cash and UPI portions so they sum to the outstanding amount. Print the bill and inspect the invoice number. At shift end compare the sales and payments report with the cash drawer, rider handovers and merchant statement. Use **Reservations** for table requests and legacy takeaway bookings. Confirm the booking date in IST.

## Kitchen head · /kitchen

![Station tickets with order numbers, item quantities and preparation actions](screens/kitchen.png)

Choose your station, enable sound and look at the oldest open ticket. Read the full item notes, including allergy requests, before starting preparation. **Start** marks work in progress. Mark an item ready when it is ready to leave your station, or bump the whole ticket when every item on it is ready. The complete order becomes ready after all its active station tickets are ready.

Use the batch view when preparing the same item for several tickets. Keep each ticket’s modifiers and order number distinct at handoff. Use **Item availability** immediately when an item runs out, and restore availability when the station has stock. Tell the manager about an existing order that needs a substitution. Print a KOT for a paper station if required.

## Waiter · /waiter

![Phone layout for opening tables and seeing active tables for service](screens/waiter.png)

Sign in to your own shift, choose a free table and enter the guest count. Add items, variants, modifiers and notes, then send the round to the kitchen. Keep the displayed KOT number. Add a later round through the existing table; the new items get a new ticket. If the network drops, watch the queued status and confirm synchronization when service returns before promising the kitchen has received it.

Check **Ready to serve**, take the correct items to the table and mark them served. Request the bill when diners finish. The counter normally settles payment. Verify the table has been cleared before marking it free. Use **Switch waiter** whenever another person takes the phone.

## Rider · /rider

![Assigned delivery and shift actions on the rider's phone](screens/rider.png)

Go on duty at the start of your shift. Open your assigned delivery, match the order number to the parcel and review the address, landmark and amount to collect. Use the stored destination for navigation. Contact the cafe if the customer is unreachable or the location is ambiguous.

Mark the order out for delivery at dispatch and delivered at handoff. For cash, count the tender and return the displayed change. For UPI, show the QR for the exact amount, check the merchant name, and record the reported reference. Marking payment reported sends it for verification. Call the manager if the buyer shows a receipt with a different payee or amount. At shift end, open **My shift**, count the cash, record the handover and wait for the manager’s acknowledgement before leaving.
