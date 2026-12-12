# Counter and kitchen printing

At the counter, install the operating system’s driver for the thermal printer. In printer preferences select the actual roll width, choose the receipt printer as the default, and print its test page. In Admin → Settings set bill paper width to the same value. A 58 mm roll and an 80 mm roll have different printable widths.

Open the order detail and use **Print bill**. Match the order number, item amounts and payment status before handing over the bill. An unpaid UPI bill needs the correct payee and exact amount. Completed bills should never prompt for another payment. Use the browser’s Save as PDF destination to archive a bill or to print it on A4 from the system dialog.

In Kitchen select the ticket and use **Print KOT**. Check the station, order/table number, quantity, modifiers and notes. KOTs go to kitchen staff; customer bills go to the counter. Sending a reprint does not add items to the kitchen queue.

In the browser’s print dialog select the receipt printer, set scaling to 100%, use narrow margins, and turn off browser headers and footers. Print one calibration ticket and one bill on the real counter before service. Compare the printed total and scan any unpaid UPI QR against the merchant details.

For a dedicated, supervised counter PC, configure an operating-system shortcut that starts a dedicated Chrome/Chromium profile with the documented Chrome option `--kiosk-printing`. The kiosk option immediately uses that profile’s default printer. Test with the desk staffed before enabling it for a shift. On a shared laptop use the ordinary print dialog. Actual USB printer output and kiosk behavior need verification on the restaurant’s hardware.
