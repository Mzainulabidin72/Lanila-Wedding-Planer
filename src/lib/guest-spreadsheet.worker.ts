import { parseGuestWorkbook } from "./guest-spreadsheet-reader";

self.addEventListener("message", (event: MessageEvent<ArrayBuffer>) => {
  try {
    const sheets = parseGuestWorkbook(event.data);
    self.postMessage({ ok: true, sheets });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : "File tidak dapat dibaca. Periksa format atau coba file lain.",
    });
  }
});
