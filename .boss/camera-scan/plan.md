# Step 24: camera scanning in Point of sale (short plan)

- **Reader:** `barcode-detector` (MIT; zxing-wasm inside), the same on Android Chrome, iPhone Safari and Windows Chrome
  (Windows Chrome and Safari have no built-in reader). Its wasm is served by the shop itself and loaded only when the
  camera opens. Code 128 only, the labels of step 23.
- **Scanning:** "Scan with camera" opens the back camera inside Point of sale. A read SKU is matched exactly (same lookup
  as typing), added with a beep, and the item and price shown; the camera stays open. The same label is not added again
  until it has been out of view for 1.5 s. Unknown SKU or no more stock: a low tone and a message, nothing added.
- **Timing:** the time from the frame to the item added is shown in small text, so it can be read on real phones.
- **Typing and USB scanners:** unchanged; the camera never takes the focus from the search box.
- **Checks:** Chrome with a fake camera playing a video of a printed label (measured time); the reader decoding a label
  image in WebKit (Safari's engine). Real Android and iPhone: the owner.
