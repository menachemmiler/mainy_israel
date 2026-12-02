import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

const ALLOWED = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const MAX_BYTES = 8 * 1024 * 1024;

export function invoiceDir() {
  return path.join(process.cwd(), "uploads", "invoices");
}

export function invoiceContentType(storedName: string) {
  if (storedName.endsWith(".pdf")) return "application/pdf";
  if (storedName.endsWith(".png")) return "image/png";
  if (storedName.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function saveInvoice(id: string, file: File) {
  const ext = ALLOWED.get(file.type);
  if (!ext) {
    throw new Error("אפשר לצרף PDF, JPG, PNG או WEBP");
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw new Error("הקובץ צריך להיות עד 8MB");
  }
  const stored = `${id}${ext}`;
  if (stored.includes("/") || stored.includes("\\") || stored.includes("..")) {
    throw new Error("שם הקובץ אינו תקין");
  }
  const dir = invoiceDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, stored), Buffer.from(await file.arrayBuffer()));
  return { invoiceFileName: file.name.slice(0, 180) || `invoice${ext}`, invoicePath: stored };
}

export async function readInvoice(storedName: string) {
  if (!storedName || storedName.includes("/") || storedName.includes("\\") || storedName.includes("..")) {
    return null;
  }
  try {
    return await readFile(path.join(invoiceDir(), storedName));
  } catch {
    return null;
  }
}
